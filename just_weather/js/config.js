const CONFIG = {
    GEOCODING_URL: 'https://geocoding-api.open-meteo.com/v1/search',
    WEATHER_URL: 'https://api.open-meteo.com/v1/forecast',
    DEFAULT_COORDS: { lat: 40.7128, lon: -74.0060 }, // NYC fallback
    
    // WMO Weather Codes mapping
    // Codes with day/night variants: 0, 1, 2, 80, 81, 82, 85, 86
    WMO_ICONS: {
        0:  { hasVariant: true,  description: 'Clear sky' },
        1:  { hasVariant: true,  description: 'Mainly clear' },
        2:  { hasVariant: true,  description: 'Partly cloudy' },
        3:  { hasVariant: false, description: 'Overcast' },
        45: { hasVariant: false, description: 'Fog' },
        48: { hasVariant: false, description: 'Depositing rime fog' },
        51: { hasVariant: false, description: 'Light drizzle' },
        53: { hasVariant: false, description: 'Moderate drizzle' },
        55: { hasVariant: false, description: 'Dense drizzle' },
        56: { hasVariant: false, description: 'Light freezing drizzle' },
        57: { hasVariant: false, description: 'Dense freezing drizzle' },
        61: { hasVariant: false, description: 'Slight rain' },
        63: { hasVariant: false, description: 'Moderate rain' },
        65: { hasVariant: false, description: 'Heavy rain' },
        66: { hasVariant: false, description: 'Light freezing rain' },
        67: { hasVariant: false, description: 'Heavy freezing rain' },
        71: { hasVariant: false, description: 'Slight snow' },
        73: { hasVariant: false, description: 'Moderate snow' },
        75: { hasVariant: false, description: 'Heavy snow' },
        77: { hasVariant: false, description: 'Snow grains' },
        80: { hasVariant: true,  description: 'Slight rain showers' },
        81: { hasVariant: true,  description: 'Moderate rain showers' },
        82: { hasVariant: true,  description: 'Violent rain showers' },
        85: { hasVariant: true,  description: 'Slight snow showers' },
        86: { hasVariant: true,  description: 'Heavy snow showers' },
        95: { hasVariant: false, description: 'Thunderstorm' },
        96: { hasVariant: false, description: 'Thunderstorm with slight hail' },
        99: { hasVariant: false, description: 'Thunderstorm with heavy hail' }
    }
};