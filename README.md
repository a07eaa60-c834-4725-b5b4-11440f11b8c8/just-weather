# Just Weather

A lightweight, dark-mode focused weather extension for Chrome.

## Features
*   **High-Density Dashboard:** Two-column layout with a 700x450 footprint, optimized for a single-view experience without scrollbars.
*   **Browser Badge:** Real-time temperature and condition icon displayed directly on the extension toolbar icon.
*   **Current Weather:** Instant access to temperature, high/low, and conditions.
*   **5-Day Forecast:** Condensed daily summary with high/low and precipitation data.
*   **Advanced Radar:** Full-bleed Rain Viewer radar with Esri Dark Gray "Sandwich" layering.
*   **Day/Night Icons:** Context-aware weather icons that change based on time of day.
*   **Dynamic Badge Colors:** The browser badge background color changes dynamically based on current temperature for instant visual status.
*   **15-Minute Refresh:** All data (weather, radar, and badge) updates on synchronized 15-minute intervals.
*   **Privacy Focused:** No tracking, local storage for settings only.
*   **Zero API Calls on Popup Open:** Uses cached data for instant loading.

## Technical Highlights

### Open-Meteo Migration
*   Replaced OpenWeatherMap with Open-Meteo for more reliable data
*   Single API call structure combining current conditions and 7-day forecast
*   Pre-calculated daily max/min temperatures (no manual aggregation needed)

### Radar Implementation
*   **Rain Viewer API** precipitation radar with past and forecast frames
*   **Esri Dark Gray "Sandwich"** layering:
  *   Bottom: Neutral gray land/water base
  *   Middle: Rain Viewer radar overlay
  *   Top: City names and borders (remain readable during storms)
*   **API-Driven Refresh:** Radar metadata cached for 10 minutes, tiles update with latest available frames

### Icon System
*   **WMO Code Support:** Full mapping of WMO weather codes
*   **Day/Night Variants:** Codes 0, 1, 2, 80, 81, 82, 85, 86 have separate day/night icons
*   **Automatic Selection:** Current weather uses time-based icon selection

### Performance & Sync Strategy
*   **Background Worker:** Chrome alarms trigger updates every 15 minutes, refreshing weather data and the browser badge.
*   **Badge Integration:** Displays current temperature in °F/°C and a small condition icon for at-a-glance status.
*   **No Popup API Calls:** Extension loads instantly from cache.
*   **Consistent Timing:** All data (weather + radar + badge) updates simultaneously on 15-minute boundaries.

## Installation (Development)
1.  Clone or download this repository.
2.  Open Chrome and navigate to `chrome://extensions`.
3.  Enable "Developer mode" in the top right.
4.  Click "Load unpacked".
5.  Select the `just_weather` folder from this repository.

## Directory Structure
*   `just_weather/` - The actual extension source code (manifest, html, js, assets).
*   `docs/` - Documentation and API references.
