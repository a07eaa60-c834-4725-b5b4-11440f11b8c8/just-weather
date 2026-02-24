try {
    importScripts('config.js', 'storage.js', 'weather-api.js', 'data-processor.js');
} catch (e) {
    console.error(e);
}

// Background service worker
const ALARM_NAME = 'weatherRefresh';
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 10000; // 10 seconds between retries
const STARTUP_DELAY_MS = 5000; // 5 seconds before first fetch on startup

chrome.runtime.onInstalled.addListener(() => {
    console.log('Just Weather Extension installed');
    initializeDefaults();
    setupAlarm();
    updateWeatherAndRadar(); // Initial update (browser already running, network likely ready)
});

chrome.runtime.onStartup.addListener(() => {
    setupAlarm();
    // Immediately restore badge from last cached data (instant, no network needed)
    updateBadgeFromCache();
    // Delay fresh fetch to allow network stack to settle on browser launch
    console.log(`Startup: delaying fresh fetch by ${STARTUP_DELAY_MS / 1000}s`);
    setTimeout(() => updateWeatherAndRadar(), STARTUP_DELAY_MS);
});

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) {
        updateWeatherAndRadar();
    }
});

// Listen for badge update requests from popup refresh button
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'updateBadgeFromCache') {
        updateBadgeFromCache()
            .then((restored) => sendResponse({ success: restored }))
            .catch(() => sendResponse({ success: false }));
        return true; // keep channel open for async response
    }
});

function initializeDefaults() {
    chrome.storage.local.get(['zipCode', 'units'], (result) => {
        if (!result.zipCode) {
            chrome.storage.local.set({ zipCode: '10001' });
        }
        if (!result.units) {
            chrome.storage.local.set({ units: 'imperial' });
        }
    });
}

function setupAlarm() {
    chrome.alarms.get(ALARM_NAME, (alarm) => {
        if (!alarm) {
            // Calculate delay to next 15-minute mark
            const now = new Date();
            const minutes = now.getMinutes();
            const minutesToNextQuarter = 15 - (minutes % 15);

            console.log(`Setting alarm for ${minutesToNextQuarter} minutes from now.`);

            chrome.alarms.create(ALARM_NAME, {
                delayInMinutes: minutesToNextQuarter,
                periodInMinutes: 15
            });
        }
    });
}

/**
 * Update weather data, badge, and radar timestamp
 * Called at 15-minute intervals by the alarm
 */
async function updateWeatherAndRadar() {
    console.log('Updating weather and radar timestamp...');

    // Update the radar timestamp for the current 15-minute window
    // This is used by popup.js for cache-busting consistency
    const radarTimestamp = getRadarTimestamp();
    await chrome.storage.local.set({ lastRadarUpdate: radarTimestamp });
    console.log('Radar timestamp updated:', new Date(radarTimestamp).toLocaleTimeString());

    // Update weather data and badge
    await updateBadge();
}

/**
 * Calculate timestamp floored to the nearest 15-minute mark
 * Matches the logic in popup.js for consistency
 */
function getRadarTimestamp() {
    const now = new Date();
    const minutes = now.getMinutes();
    const flooredMinutes = Math.floor(minutes / 15) * 15;
    now.setMinutes(flooredMinutes, 0, 0);
    return now.getTime();
}


// Helper to set icon robustly
async function setExtensionIcon(path) {
    if (!path) return;

    // Ensure path is relative to root for setIcon, but remove leading slash for getURL
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    const rootPath = '/' + cleanPath;

    try {
        // Try direct path first (most efficient)
        // Must start with '/' to be root-relative in all contexts
        await chrome.action.setIcon({ path: rootPath });
        console.log('Icon set via path:', rootPath);
    } catch (e) {
        console.warn(`setIcon('${rootPath}') failed, falling back to ImageData. Error:`, e);
        try {
            const imageData = await getImageData(cleanPath);
            await chrome.action.setIcon({ imageData: imageData });
            console.log('Icon set via ImageData fallback');
        } catch (e2) {
            console.error('Failed to set icon via ImageData:', e2);
        }
    }
}

async function getImageData(path) {
    const url = chrome.runtime.getURL(path);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch icon: ${response.statusText}`);

    const blob = await response.blob();
    const bitmap = await createImageBitmap(blob);

    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);

    return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * Restore badge display from the most recent cached weather data.
 * Reads weatherData directly from storage, bypassing slot expiry check.
 * Stale data on the badge is always preferable to "ERR".
 * @returns {Promise<boolean>} true if cache was found and badge updated
 */
async function updateBadgeFromCache() {
    try {
        const result = await chrome.storage.local.get(['weatherData', 'cacheUnits', 'units']);
        if (result.weatherData && result.weatherData.current) {
            const processed = result.weatherData;
            const units = result.cacheUnits || result.units || 'imperial';

            setBadgeText(processed.current.temp, units);

            if (processed.current.iconSmall) {
                await setExtensionIcon(processed.current.iconSmall);
            } else if (processed.current.icon) {
                await setExtensionIcon(processed.current.icon);
            }

            console.log('Badge restored from cache');
            return true;
        }
    } catch (err) {
        console.error('Badge cache restore error:', err);
    }
    return false;
}

async function updateBadge(retryCount = 0) {
    console.log('Updating Badge...');
    const storage = new StorageService();
    const api = new WeatherAPI();
    const processor = new DataProcessor();

    try {
        const settings = await storage.getSettings();
        const { zipCode, units } = settings;

        console.log('Badge: Fetching Fresh Data');
        const rawData = await api.fetchAllData(zipCode, units);
        const processed = processor.process(rawData);
        await storage.cacheWeather(processed, zipCode, units);

        // Update Badge Text (Temperature)
        setBadgeText(processed.current.temp, units);

        // Update Badge Icon (Current Weather)
        if (processed.current.iconSmall) {
            await setExtensionIcon(processed.current.iconSmall);
        } else if (processed.current.icon) {
            // Fallback to normal icon if small not processed (shouldn't happen)
            await setExtensionIcon(processed.current.icon);
        }

    } catch (err) {
        console.error('Badge Update Error:', err);

        // Fallback: restore badge from last successful cache
        const cacheRestored = await updateBadgeFromCache();

        if (!cacheRestored) {
            // No cache at all (e.g., first install with no network) — show error
            chrome.action.setBadgeText({ text: 'ERR' });
            chrome.action.setBadgeBackgroundColor({ color: '#FF0000' });
            setExtensionIcon('assets/icon.png');
        }

        // Retry on transient errors (timeouts, 5xx, network down)
        if (retryCount < MAX_RETRIES) {
            const attempt = retryCount + 1;
            console.log(`Scheduling retry ${attempt}/${MAX_RETRIES} in ${RETRY_DELAY_MS / 1000}s`);
            setTimeout(() => updateBadge(attempt), RETRY_DELAY_MS);
        }
    }
}

function setBadgeText(temp, units) {
    const text = `${Math.round(temp)}°`;
    const color = getBadgeColor(temp, units);
    
    chrome.action.setBadgeText({ text: text });
    chrome.action.setBadgeBackgroundColor({ color: color });
    chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
}

function getBadgeColor(temp, units) {
    if (units === 'imperial') {
        if (temp < 15) return '#2E2B44'; // Deep Void
        if (temp <= 32) return '#2A4B7C'; // Frozen Navy
        if (temp <= 50) return '#0F606B'; // Teal Slate
        if (temp <= 65) return '#207046'; // Pine Green
        if (temp <= 75) return '#556B2F'; // Olive Drab
        if (temp <= 85) return '#A06800'; // Burnt Bronze
        if (temp <= 95) return '#B83E1A'; // Spiced Rust
        if (temp <= 105) return '#961818'; // Brick Red
        return '#5E0B0B'; // Scorch Maroon
    } else {
        // Metric
        if (temp < -9) return '#2E2B44'; // Deep Void
        if (temp <= 0) return '#2A4B7C'; // Frozen Navy
        if (temp <= 10) return '#0F606B'; // Teal Slate
        if (temp <= 18) return '#207046'; // Pine Green
        if (temp <= 24) return '#556B2F'; // Olive Drab
        if (temp <= 29) return '#A06800'; // Burnt Bronze
        if (temp <= 35) return '#B83E1A'; // Spiced Rust
        if (temp <= 40) return '#961818'; // Brick Red
        return '#5E0B0B'; // Scorch Maroon
    }
}