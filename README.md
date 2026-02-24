# Just Weather

A lightweight, privacy-focused Chrome extension for weather. Dark mode only, no tracking, no API keys required.

## Features

*   **High-Density Dashboard:** Two-column layout with a 700x450 footprint, optimized for a single-view experience without scrollbars.
*   **Browser Badge:** Real-time temperature and weather icon displayed directly on the extension toolbar icon.
*   **Current Weather:** Instant access to temperature, high/low, and conditions.
*   **5-Day Forecast:** Condensed daily summary with high/low temperatures.
*   **Interactive Radar:** Full-bleed radar map with RainViewer tiles and Esri Dark Gray layering.
*   **Day/Night Icons:** Context-aware weather icons that change based on time of day.
*   **Dynamic Badge Colors:** The browser badge background color changes based on current temperature for instant visual status.
*   **15-Minute Refresh:** Weather data and badge update automatically every 15 minutes.
*   **Privacy Focused:** No tracking, no analytics, local storage for settings only.
*   **Instant Loading:** Uses cached data for popup open - no waiting for API calls.

## APIs Used

This extension uses free, public APIs that require **no API keys**:

*   **[Open-Meteo](https://open-meteo.com/)** - Weather data and geocoding
*   **[RainViewer](https://www.rainviewer.com/)** - Radar imagery
*   **[Esri](https://www.esri.com/)** - Dark Gray map tiles

## Installation

1.  Download or clone this repository.
2.  Open Chrome and navigate to `chrome://extensions`.
3.  Enable **Developer mode** in the top right.
4.  Click **Load unpacked**.
5.  Select the `just_weather` folder from this repository.

## Configuration

*   **Default Location:** ZIP code 10001 (New York City)
*   **Units:** Fahrenheit (default) or Celsius

Click the gear icon in the extension popup to change your ZIP code and temperature units.

## Technical Highlights

### Radar Implementation
*   **RainViewer API** radar tiles with automatic refresh
*   **Esri Dark Gray "Sandwich" layering:**
    *   Bottom: Neutral gray land/water base
    *   Middle: RainViewer radar overlay
    *   Top: City names and borders (remain readable during storms)
*   **Client-side color shift:** Transforms RainViewer's blue radar to green for better visibility

### Icon System
*   **WMO Code Support:** Full mapping of WMO weather codes
*   **Day/Night Variants:** Codes 0, 1, 2, 80, 81, 82, 85, 86 have separate day/night icons
*   **Automatic Selection:** Current weather uses `is_day` flag for icon selection

### Performance
*   **Background Worker:** Chrome alarms trigger updates every 15 minutes
*   **Smart Caching:** Weather cached for 15 minutes, radar metadata for 10 minutes
*   **Retry Logic:** Automatic retry on network failures
*   **No Popup API Calls:** Extension loads instantly from cache

### Badge Color Palette

Temperature-based background colors for the browser badge:

| Temperature (°F) | Color | Name |
|------------------|-------|------|
| < 15° | `#2E2B44` | Deep Void |
| 15° – 32° | `#2A4B7C` | Frozen Navy |
| 33° – 50° | `#0F606B` | Teal Slate |
| 51° – 65° | `#207046` | Pine Green |
| 66° – 75° | `#556B2F` | Olive Drab |
| 76° – 85° | `#A06800` | Burnt Bronze |
| 86° – 95° | `#B83E1A` | Spiced Rust |
| 96° – 105° | `#961818` | Brick Red |
| > 105° | `#5E0B0B` | Scorch Maroon |

## Directory Structure

```
just_weather/
├── manifest.json      # Chrome extension manifest (MV3)
├── popup.html         # Main popup HTML
├── popup.css          # Styles (dark mode theme)
├── js/
│   ├── popup.js       # Main app entry point
│   ├── background.js  # Service worker for badge updates
│   ├── weather-api.js # Open-Meteo API client
│   ├── data-processor.js # Weather data processing
│   ├── storage.js     # Chrome storage wrapper
│   ├── config.js      # Configuration and WMO codes
│   └── radar-colorshift.js # Radar tile color transformation
└── assets/
    ├── icon.png       # Extension icon
    ├── leaflet/       # Leaflet.js library
    ├── weather_icons/ # Weather condition icons (UI)
    └── weather_icons_small/ # Weather icons (badge)
```

## License

MIT License - feel free to use, modify, and distribute.
