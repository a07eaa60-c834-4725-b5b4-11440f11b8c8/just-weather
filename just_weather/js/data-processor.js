class DataProcessor {
    /**
     * Process raw API data into structured format for UI
     * @param {Object} apiData - Contains geo and weather from API
     * @returns {Object} - Processed current and forecast data
     */
    process(apiData) {
        const { geo, weather } = apiData;
        const current = this.processCurrent(weather, geo);
        const forecast = this.processForecast(weather);
        return { current, forecast };
    }

    /**
     * Process current weather conditions
     * Uses today's daily data for high/low (fixes missing high/low issue)
     */
    processCurrent(weather, geo) {
        let weatherCode = weather.current.weather_code;
        const isDay = weather.current.is_day === 1;

        // --- DEBUG LOGGING (You can remove this later) ---
        console.log("Current Code (Snapshot):", weatherCode);
        // ------------------------------------------------

        // 1. PRECIPITATION CHECK
        // If the snapshot has precipitation, force a rain code
        const precip = weather.current.precipitation;
        if (precip > 0 && weatherCode <= 3) {
            weatherCode = weather.current.snowfall > 0 ? 71 : 61;
            console.log("Fix Applied: Precip > 0 override");
        }

        // 2. HOURLY CONTEXT CHECK (The "Scenario B" Fix)
        // If snapshot says Overcast (3), check the surrounding hours.
        // If the model thinks it will rain in the current hour block or the next one,
        // we should display rain now to match user perception.
        if (weatherCode <= 3 && weather.hourly && weather.hourly.time) {
            try {
                // Normalize time string to find the top of the hour (e.g., "2026-01-08T12:00")
                // weather.current.time might be "12:00" or "12:15", so we slice to the hour
                const currentHourStr = weather.current.time.slice(0, 13) + ':00';
                const hourIndex = weather.hourly.time.indexOf(currentHourStr);

                if (hourIndex !== -1) {
                    const thisHourCode = weather.hourly.weather_code[hourIndex];
                    const nextHourCode = weather.hourly.weather_code[hourIndex + 1]; // Might be undefined if end of list

                    // Define "Bad Weather" as anything > 3 (Fog, Drizzle, Rain, Snow, Thunder)
                    // We prioritize the worst condition of the two hours
                    if (thisHourCode > 3) {
                        weatherCode = thisHourCode;
                        console.log(`Fix Applied: Using Current Hour forecast (${thisHourCode}) instead of snapshot`);
                    } else if (nextHourCode > 3) {
                        weatherCode = nextHourCode;
                        console.log(`Fix Applied: Using Next Hour forecast (${nextHourCode}) - Anticipating rain`);
                    }
                }
            } catch (e) {
                console.warn("Error in hourly lookahead fix:", e);
            }
        }

        return {
            temp: Math.round(weather.current.temperature_2m),
            high: Math.round(weather.daily.temperature_2m_max[0]),
            low: Math.round(weather.daily.temperature_2m_min[0]),
            weatherCode: weatherCode, // Uses the updated code
            isDay: isDay,
            icon: this.getIconPath(weatherCode, isDay),
            iconSmall: this.getSmallIconPath(weatherCode, isDay),
            description: this.getWeatherDescription(weatherCode),
            lat: geo.lat,
            lon: geo.lon,
            city: geo.city,
            state: geo.state,
            timezone: weather.timezone
        };
    }

    /**
     * Process daily forecast data
     * Calculates dominant weather condition from hourly data to avoid
     * "Worst Case" bias (e.g., showing Overcast for a mostly sunny day).
     */
    processForecast(weather) {
        const forecast = [];
        const daily = weather.daily;
        const hourly = weather.hourly;

        // Indices 1-5 represent the next 5 days (skip today at index 0)
        const endIndex = Math.min(6, daily.time.length);

        for (let i = 1; i < endIndex; i++) {
            const dateStr = daily.time[i];
            
            // Default to daily code (fallback)
            let weatherCode = daily.weather_code[i];

            // Calculate dominant code from daytime hours (08:00 - 20:00)
            if (hourly && hourly.weather_code) {
                const dayStartHour = i * 24;
                // Target daytime: 8 AM to 8 PM
                const startHour = dayStartHour + 8;
                const endHour = dayStartHour + 20;
                
                if (startHour < hourly.weather_code.length) {
                    const dayCodes = hourly.weather_code.slice(startHour, Math.min(endHour + 1, hourly.weather_code.length));
                    weatherCode = this.getDominantWeatherCode(dayCodes);
                }
            }

            forecast.push({
                dayName: this.getDayName(dateStr),
                date: dateStr,
                max: Math.round(daily.temperature_2m_max[i]),
                min: Math.round(daily.temperature_2m_min[i]),
                weatherCode: weatherCode,
                // Future forecast always uses day icons (isDay = true)
                icon: this.getIconPath(weatherCode, true),
                precipitation: daily.precipitation_sum[i]
            });
        }

        return forecast;
    }

    /**
     * Calculate dominant weather code from an array of hourly codes.
     * Strategy:
     * 1. If precipitation/severe weather occurs for >= 3 hours, prioritize it.
     * 2. Otherwise, use the Mode (most frequent) weather code.
     */
    getDominantWeatherCode(codes) {
        if (!codes || codes.length === 0) return 3;

        const counts = {};
        let maxCount = 0;
        let mode = codes[0];
        
        // Track severe weather (Rain, Snow, Thunder, Showers)
        // Codes >= 51 are generally precipitation or severe variants
        const severeCodes = [];

        for (const code of codes) {
            counts[code] = (counts[code] || 0) + 1;
            
            // Standard Mode Calculation
            if (counts[code] > maxCount) {
                maxCount = counts[code];
                mode = code;
            }

            // Collect severe codes (excluding Fog 45/48 to treat it as neutral cloud cover)
            if (code >= 51) {
                severeCodes.push(code);
            }
        }

        // HEURISTIC: Prioritize rain/snow if it happens for >= 3 hours
        // Users prefer "Rain" icon if they need an umbrella, even if 70% of day is dry.
        if (severeCodes.length >= 3) {
            // Find the most frequent severe code
            const severeCounts = {};
            let severeMax = 0;
            let severeMode = severeCodes[0];
            
            for (const code of severeCodes) {
                severeCounts[code] = (severeCounts[code] || 0) + 1;
                if (severeCounts[code] > severeMax) {
                    severeMax = severeCounts[code];
                    severeMode = code;
                }
            }
            return severeMode;
        }

        return mode;
    }

    /**
     * Get the icon file path for a WMO weather code
     * Handles day/night variants for codes: 0, 1, 2, 80, 81, 82, 85, 86
     * @param {number} code - WMO weather code
     * @param {boolean} isDay - Whether it's daytime (only used for current weather)
     * @returns {string} - Path to the icon file
     */
    getIconPath(code, isDay = true) {
        const iconInfo = CONFIG.WMO_ICONS[code];

        if (!iconInfo) {
            // Fallback for unknown codes
            console.warn(`Unknown weather code: ${code}, using default`);
            return 'assets/weather_icons/3.png';
        }

        if (iconInfo.hasVariant) {
            const variant = isDay ? 'day' : 'night';
            return `assets/weather_icons/${code}_${variant}.png`;
        }

        return `assets/weather_icons/${code}.png`;
    }

    /**
     * Get the small icon file path for badge
     * @param {number} code 
     * @param {boolean} isDay 
     * @returns {string}
     */
    getSmallIconPath(code, isDay = true) {
        const iconInfo = CONFIG.WMO_ICONS[code];

        if (!iconInfo) {
            return 'assets/weather_icons_small/3.png';
        }

        if (iconInfo.hasVariant) {
            const variant = isDay ? 'day' : 'night';
            return `assets/weather_icons_small/${code}_${variant}.png`;
        }

        return `assets/weather_icons_small/${code}.png`;
    }

    /**
     * Get human-readable description for a WMO weather code
     * @param {number} code - WMO weather code
     * @returns {string}
     */
    getWeatherDescription(code) {
        const iconInfo = CONFIG.WMO_ICONS[code];
        return iconInfo ? iconInfo.description : 'Unknown';
    }

    /**
     * Parse YYYY-MM-DD string and return abbreviated day name
     * @param {string} dateStr - Date in YYYY-MM-DD format
     * @returns {string} - Day name (Mon, Tue, etc.)
     */
    getDayName(dateStr) {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        // Parse as local date to avoid timezone shift issues
        const date = new Date(dateStr + 'T12:00:00');
        return days[date.getDay()];
    }
}