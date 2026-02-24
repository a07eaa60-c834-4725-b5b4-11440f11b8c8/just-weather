class StorageService {
    constructor() {
        this.SLOT_DURATION = 15 * 60 * 1000; // 15 minutes for Weather
        this.RADAR_TTL = 10 * 60 * 1000;     // 10 minutes for Radar Metadata
    }

    async getSettings() {
        const result = await chrome.storage.local.get(['zipCode', 'units']);
        return {
            zipCode: result.zipCode || '10001',
            units: result.units || 'imperial'
        };
    }

    async saveSettings(zipCode, units) {
        await chrome.storage.local.set({ zipCode, units });
    }

    getCurrentSlot() {
        return Math.floor(Date.now() / this.SLOT_DURATION);
    }

    async getCachedWeather() {
        const result = await chrome.storage.local.get(['weatherData', 'cacheSlot', 'cacheZip', 'cacheUnits']);
        const currentSlot = this.getCurrentSlot();

        if (
            result.weatherData &&
            result.cacheSlot === currentSlot
        ) {
            return {
                data: result.weatherData,
                zip: result.cacheZip,
                units: result.cacheUnits
            };
        }
        return null;
    }

    async cacheWeather(data, zip, units) {
        await chrome.storage.local.set({
            weatherData: data,
            cacheSlot: this.getCurrentSlot(),
            cacheZip: zip,
            cacheUnits: units
        });
    }

    /**
     * NEW: Get cached Rain Viewer configuration
     * Returns null if cache is expired (> 10 mins) or missing
     */
    async getRadarCache() {
        const result = await chrome.storage.local.get(['radarData', 'radarTimestamp']);
        const now = Date.now();

        if (
            result.radarData &&
            result.radarTimestamp &&
            (now - result.radarTimestamp < this.RADAR_TTL)
        ) {
            return result.radarData;
        }
        return null;
    }

    /**
     * NEW: Save Rain Viewer configuration
     */
    async cacheRadar(data) {
        await chrome.storage.local.set({
            radarData: data,
            radarTimestamp: Date.now()
        });
    }

    async clearCache() {
        await chrome.storage.local.remove(['cacheSlot', 'radarData', 'radarTimestamp']);
    }
}
