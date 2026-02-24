document.addEventListener('DOMContentLoaded', () => {
    const app = new WeatherApp();
    app.init();
});

class WeatherApp {
    constructor() {
        this.storage = new StorageService();
        this.api = new WeatherAPI();
        this.processor = new DataProcessor();
        this.map = null;
        this.radarLayer = null;
        this.currentRadarTimestamp = null;

        // UI Elements
        this.els = {
            currentWeather: document.getElementById('current-weather'),
            forecastList: document.getElementById('forecast-list'),
            map: document.getElementById('map'),
            mapOverlay: document.getElementById('map-overlay'),
            refreshBtn: document.getElementById('refresh-btn'),
            settingsBtn: document.getElementById('settings-btn'),
            settingsModal: document.getElementById('settings-modal'),
            saveSettingsBtn: document.getElementById('save-settings'),
            cancelSettingsBtn: document.getElementById('cancel-settings'),
            zipInput: document.getElementById('zip-input'),
            unitsInput: document.getElementById('units-input')
        };

        // Bind events
        this.els.refreshBtn.addEventListener('click', () => this.refreshData());
        this.els.settingsBtn.addEventListener('click', () => this.openSettings());
        this.els.saveSettingsBtn.addEventListener('click', () => this.saveSettings());
        this.els.cancelSettingsBtn.addEventListener('click', () => this.closeSettings());
    }

    async init() {
        try {
            const settings = await this.storage.getSettings();
            await this.loadWeather(settings);
        } catch (err) {
            console.error('Init Error:', err);
            this.els.currentWeather.innerHTML = `<div class="error">Error loading: ${err.message}</div>`;
        }
    }

    /**
     * Load weather from cache - NO API calls on popup open
     * Background worker handles periodic updates at 15-minute intervals
     */
    async loadWeather(settings) {
        const { zipCode, units } = settings;

        // Always try cache first - mandatory for popup performance
        const cached = await this.storage.getCachedWeather();

        if (cached && cached.zip === zipCode && cached.units === units && cached.data) {
            console.log('Using cached data (no API call)');
            this.render(cached.data, units);
        } else {
            // Only fetch if no valid cache exists (first run or settings changed)
            console.log('No valid cache found, fetching initial data');
            await this.refreshData(settings);
        }
    }

    /**
     * Manually refresh weather data
     * Only called by refresh button or after settings change
     */
    async refreshData(settingsOverride = null) {
        this.setLoading(true);
        try {
            const settings = settingsOverride || await this.storage.getSettings();

            const rawData = await this.api.fetchAllData(settings.zipCode, settings.units);
            const processed = this.processor.process(rawData);

            await this.storage.cacheWeather(processed, settings.zipCode, settings.units);
            this.render(processed, settings.units);

            // Notify background to update badge from the fresh cache
            try {
                chrome.runtime.sendMessage({ action: 'updateBadgeFromCache' });
            } catch (msgErr) {
                // Background may not be listening yet; non-critical
                console.warn('Could not notify background for badge update:', msgErr);
            }

        } catch (err) {
            console.error('Refresh Error:', err);
            this.els.currentWeather.innerHTML = `<div class="error">Failed to fetch data. Check Zip Code.</div>`;
        } finally {
            this.setLoading(false);
        }
    }

    render(data, units) {
        this.renderCurrent(data.current, units);
        this.renderForecast(data.forecast, units);
        this.renderMap(data.current);
    }

    renderCurrent(current, units) {
        const unitSymbol = units === 'imperial' ? '°F' : '°C';
        const locationDisplay = current.state 
            ? `${current.city}, ${current.state}` 
            : current.city;
        
        this.els.currentWeather.innerHTML = `
            <div class="location-row">${locationDisplay}</div>
            <div class="hero-row">
                <img class="current-icon" src="${current.icon}" alt="${current.description}">
                <span class="temp-main">${current.temp}${unitSymbol}</span>
            </div>
            <div class="details-row">
                <span class="desc">${current.description}</span>
                <span class="separator">•</span>
                <span class="high-low">H: ${current.high}° L: ${current.low}°</span>
            </div>
        `;
    }

    renderForecast(forecast, units) {
        const unitSymbol = units === 'imperial' ? '°F' : '°C';
        this.els.forecastList.innerHTML = '';

        forecast.forEach(day => {
            const row = document.createElement('div');
            row.className = 'forecast-row';
            row.innerHTML = `
                <span class="day">${day.dayName}</span>
                <span class="icon">
                    <img src="${day.icon}" alt="${day.weatherCode}">
                </span>
                <div class="temps">
                    <span class="high">${day.max}${unitSymbol}</span>
                    <span class="low">${day.min}${unitSymbol}</span>
                </div>
            `;
            this.els.forecastList.appendChild(row);
        });
    }

    /**
     * Render map with Rain Viewer API integration
     */
    renderMap(current) {
        const { lat, lon } = current;

        // DEFINED ZOOM LEVEL HERE (Change this number)
        const INITIAL_ZOOM = 6; 

        // Initialize map if it doesn't exist
        if (!this.map) {
			this.map = L.map('map', {
				zoomControl: false,
				attributionControl: false,
				scrollWheelZoom: 'center',
				
				// --- ADD THESE LINES ---
				wheelPxPerZoomLevel: 120, // Increases threshold. 60 is default. 120 usually forces 1 step.
				zoomSnap: 1,              // Forces the map to snap to integer levels (e.g. 6, 7, 8), not decimals (6.4).
				zoomDelta: 1,             // Ensures the calculation logic aims for 1 level increments.
				// -----------------------

				// Disable animations (keep these as you had them)
				fadeAnimation: false,
				markerZoomAnimation: false,
				zoomAnimation: false
			}).setView([lat, lon], INITIAL_ZOOM);

            // 1. BOTTOM LAYER: Esri Dark Gray Base
            L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
                maxZoom: 16
            }).addTo(this.map);

            // 2. MIDDLE LAYER: Rain Viewer Radar (loaded asynchronously)
            this.loadRainViewerRadar();

            // 3. TOP LAYER: Esri Dark Gray Reference
            L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
                maxZoom: 16,
                zIndex: 1000 // Force labels to stay on top
            }).addTo(this.map);

            // Add attribution
            L.control.attribution({ prefix: false })
                .addAttribution('Esri, RainViewer')
                .addTo(this.map);

        } else {
            // Map already exists, update view
            this.map.setView([lat, lon], INITIAL_ZOOM);

            // Check for radar updates
            this.loadRainViewerRadar();
        }
    }

    /**
     * Fetch Rain Viewer configuration and update radar layer
     * Uses RadarColorShift tile layer to transform Universal Blue → green rain
     */
    async loadRainViewerRadar() {
        try {
            // 1. Try to get metadata from cache first
            let data = await this.storage.getRadarCache();

            // 2. If no cache, fetch from API
            if (!data) {
                console.log('Fetching fresh Radar metadata');
                const response = await fetch('https://api.rainviewer.com/public/weather-maps.json');
                if (!response.ok) throw new Error('RainViewer API failed');

                data = await response.json();

                // 3. Save to cache
                await this.storage.cacheRadar(data);
            } else {
                console.log('Using cached Radar metadata');
            }

            // Get the most recent "past" frame (last item in array is newest)
            const latestFrame = data.radar.past[data.radar.past.length - 1];

            if (!latestFrame) return;

            const timestamp = latestFrame.time; // Unix timestamp in seconds

            // Deduplicate: Don't reload if timestamp matches current
            if (this.currentRadarTimestamp === timestamp && this.radarLayer) {
                return;
            }

            // Construct Tile URL
            // Color scheme 2 = Universal Blue (only remaining scheme as of Jan 2026)
            // Color shift from blue→green is handled client-side by RadarColorShift
            const tileUrl = `${data.host}${latestFrame.path}/512/{z}/{x}/{y}/2/1_1.png`;

            // Remove old layer if exists
            if (this.radarLayer) {
                this.map.removeLayer(this.radarLayer);
            }

            // Create new color-shifted radar layer
            // RadarColorShift extends L.TileLayer with canvas-based G↔B channel swap
            this.radarLayer = new L.TileLayer.RadarColorShift(tileUrl, {
                tileSize: 512,
                zoomOffset: -1,
                maxNativeZoom: 13,
                maxZoom: 19,
                opacity: 0.75,
                zIndex: 500,
                tms: false
                // errorTileUrl not needed — RadarColorShift returns empty canvas on error
            });

            this.radarLayer.addTo(this.map);

            this.currentRadarTimestamp = timestamp;

            // Update overlay with formatted time (seconds * 1000 = ms)
            this.els.mapOverlay.textContent = `Radar: ${this.formatRadarTime(timestamp * 1000)}`;

        } catch (err) {
            console.error('Radar setup failed:', err);
            this.els.mapOverlay.textContent = 'Radar: Unavailable';
        }
    }


    /**
     * Format radar timestamp for display in overlay
     * @param {number} timestamp - Timestamp in milliseconds
     * @returns {string} Formatted time string (e.g., "1:30 PM")
     */
    formatRadarTime(timestamp) {
        const date = new Date(timestamp);
        return date.toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
        });
    }

    setLoading(isLoading) {
        if (isLoading) {
            this.els.currentWeather.innerHTML = '<div class="loading">Updating...</div>';
            this.els.refreshBtn.classList.add('rotating');
        } else {
            this.els.refreshBtn.classList.remove('rotating');
        }
    }

    async openSettings() {
        const { zipCode, units } = await this.storage.getSettings();
        this.els.zipInput.value = zipCode;
        this.els.unitsInput.value = units;
        this.els.settingsModal.classList.remove('hidden');
    }

    closeSettings() {
        this.els.settingsModal.classList.add('hidden');
    }

    async saveSettings() {
        const zip = this.els.zipInput.value.trim();
        const units = this.els.unitsInput.value;

        if (!zip.match(/^\d{5}$/)) {
            alert('Please enter a valid 5-digit US Zip Code');
            return;
        }

        await this.storage.saveSettings(zip, units);
        this.closeSettings();
        // Refresh with new settings
        this.refreshData({ zipCode: zip, units: units });
    }
}