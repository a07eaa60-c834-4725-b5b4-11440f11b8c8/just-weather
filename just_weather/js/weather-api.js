class WeatherAPI {
    constructor() {
        this.geocodingUrl = CONFIG.GEOCODING_URL;
        this.weatherUrl = CONFIG.WEATHER_URL;
    }

    /**
     * Geocode a US ZIP code to coordinates
     * Uses Open-Meteo geocoding with US country code filtering
     * @param {string} zip - 5-digit US ZIP code
     * @returns {Promise<{lat: number, lon: number, city: string, state: string}>}
     */
    async geocodeZip(zip) {
        // Check cache first
        const cacheKey = `geo_${zip}`;
        const cached = await this.getFromCache(cacheKey);
        if (cached) {
            console.log('Using cached geocode data for', zip);
            return cached;
        }

        // Open-Meteo geocoding search
        const url = `${this.geocodingUrl}?name=${zip}&count=10&format=json&language=en`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`Geocoding API Error: ${response.statusText}`);
        }
        
        const data = await response.json();
        
        if (!data.results || data.results.length === 0) {
            throw new Error(`No location found for ZIP: ${zip}`);
        }
        
        // Filter for US results only
        const usResult = data.results.find(r => r.country_code === 'US');
        
        if (!usResult) {
            throw new Error(`No US location found for ZIP: ${zip}`);
        }
        
        const geoData = {
            lat: usResult.latitude,
            lon: usResult.longitude,
            city: usResult.name,
            state: usResult.admin1 || ''
        };
        
        // Cache the geocode result permanently (ZIP codes don't move)
        await this.saveToCache(cacheKey, geoData);
        
        return geoData;
    }

    /**
     * Fetch current weather and daily forecast in a single request
     * @param {number} lat - Latitude
     * @param {number} lon - Longitude
     * @param {string} units - 'imperial' or 'metric'
     * @returns {Promise<Object>} - Open-Meteo API response
     */
    async getWeatherData(lat, lon, units = 'imperial') {
        const tempUnit = units === 'imperial' ? 'fahrenheit' : 'celsius';
        
        const params = new URLSearchParams({
            latitude: lat,
            longitude: lon,
            current: 'temperature_2m,weather_code,is_day,precipitation,rain,showers,snowfall',
            daily: 'temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum',
            hourly: 'weather_code',
            temperature_unit: tempUnit,
            timezone: 'auto'
        });
        
        const url = `${this.weatherUrl}?${params.toString()}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`Weather API Error: ${response.statusText}`);
        }
        
        return await response.json();
    }

    /**
     * Fetch all weather data for a ZIP code
     * Single entry point combining geocoding and weather fetch
     * @param {string} zip - 5-digit US ZIP code
     * @param {string} units - 'imperial' or 'metric'
     * @returns {Promise<{geo: Object, weather: Object}>}
     */
    async fetchAllData(zip, units) {
        const geo = await this.geocodeZip(zip);
        const weather = await this.getWeatherData(geo.lat, geo.lon, units);
        
        return { geo, weather };
    }

    /**
     * Get data from chrome.storage.local cache
     */
    async getFromCache(key) {
        return new Promise(resolve => {
            chrome.storage.local.get(key, result => {
                resolve(result[key] || null);
            });
        });
    }

    /**
     * Save data to chrome.storage.local cache
     */
    async saveToCache(key, data) {
        return new Promise(resolve => {
            chrome.storage.local.set({ [key]: data }, resolve);
        });
    }
}