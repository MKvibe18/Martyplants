# Plant Care App (PWA)

A simple, mobile-friendly **Progressive Web App** to track when you water your plants.

## Features

- Add plants (name + watering interval in days)
- See **last watered** and **next watering date**
- Tap **“Watered today”** to update the last watered date
- Saves everything locally using **`localStorage`**
- Works offline by caching the app files with a **service worker**

## Project files

- `index.html`: The UI (HTML) + PWA meta tags
- `style.css`: Mobile-first styling
- `app.js`: App logic + `localStorage` + service worker registration
- `manifest.json`: PWA install metadata
- `service-worker.js`: Offline caching logic
- `icon.svg`: App icon (SVG)
- `assets/plants/*.svg`: Simple plant illustrations used in the plant list
- `tools/icon-exporter.html`: Optional helper to export PNG icons for iPhone

## Run locally (recommended)

Service workers only work on **HTTPS**, or on **http://localhost** for development.

From the project folder, run:

```bash
python3 -m http.server 5173
```

Then open:

- `http://localhost:5173`

## Install on iPhone (Add to Home Screen)

1. Open the app URL in **Safari**
2. Tap the **Share** button
3. Tap **Add to Home Screen**

## Offline usage (how to test)

1. Open the app once while online (so it can cache files)
2. Turn on airplane mode / go offline
3. Reload the page — it should still load

## Notes

- The plant list is stored in your browser’s **`localStorage`** under the key:
  - `plantCare.plants`
- If you change the cached files and want the service worker to update, bump:
  - `CACHE_VERSION` in `service-worker.js`

## App icon (recommended for iPhone)

iPhone home screen icons work best with **PNG**.

1. Run the local server:

```bash
python3 -m http.server 5173
```

2. Open the exporter:

- `http://localhost:5173/tools/icon-exporter.html`

3. Click **Download PNG icons**

Then you can:
- Put the downloaded PNGs into your project (for example `icons/icon-192.png` and `icons/icon-512.png`)
- Update `manifest.json` to reference them
- Update `index.html` to use `<link rel="apple-touch-icon" ...>` pointing to the PNG

