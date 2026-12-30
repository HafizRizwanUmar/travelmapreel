<p align="center">
  <img src="./public/og-thumbnail.png" alt="travelmapreel — Open Source Satellite Travel Timeline Video Studio" width="100%" />
</p>

<h1 align="center">travelmapreel</h1>

<p align="center">
  <strong>Turn your trips into a viral 9:16 satellite travel timeline reel — 100% free, open source, and right in your browser.</strong>
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#deploy-for-free">Deploy</a> •
  <a href="#license">License</a>
</p>

---

## Why travelmapreel? (Privacy First)

**Uploading your Google Maps Timeline JSON to AI is scary.** That file contains your home address, daily routine, private visits, and exact timestamps for every day of your life.

**Don't upload your location history—try `travelmapreel` instead.** You only pick the cities and trips you actually want to share, and the entire 9:16 satellite video renders **100% locally in your browser** with zero servers, zero accounts, and zero tracking.

---

## Features

- **Visual Trip Builder (Zero JSON)** — Add trips with live worldwide city autocomplete (`From → To`), automatic destination chaining, one-click **Round Trip (`↔`)**, **Repeat (`1×–10×`)**, and **Explore City** local loops.
- **Plain-Text Quick Paste** — Paste comma-separated trips (e.g., `jhang to lahore, lahore to jhang 5 times, lahore to dubai, dubai to thailand, explore bangkok`) and instantly convert them into editable trip cards.
- **Real Satellite Terrain & Smart Routing** — Uses real satellite map tiles, real overland highway routing via [OSRM](https://project-osrm.org/), and smooth curved great-circle flight arcs for long-distance flights.
- **Editorial 9:16 Reel HUD** — Live cumulative kilometer odometer, vibrant neon polylines with directional arrowheads, `TRIP 01`–`TRIP XX` badges, segmented progress bar, and animated intro/outro cards.
- **1-Click Browser Video Export (\$0 Server Cost)** — Exports full `1080×1920` 30fps reels directly in the user's browser with optional custom MP3/WAV background music.

---

## Quick Start

```bash
git clone https://github.com/HafizRizwanUmar/travelmapreel.git
cd travelmapreel
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Deploy for Free

`travelmapreel` is a 100% static frontend app (Vite + React + TypeScript + Tailwind CSS) — no backend or paid video rendering servers required.

1. Push this repo to GitHub.
2. Import into **Vercel**, **Netlify**, or **Cloudflare Pages**.
3. Set Build Command: `npm run build` and Output Directory: `dist`.
4. *(Optional)* Add `VITE_APTABASE_APP_KEY` in your hosting environment variables to track privacy-first opens & exports with [Aptabase](https://aptabase.com).

---

## Tech Stack

- **React 19 + TypeScript + Vite 6 + Tailwind CSS v4**
- **HTML5 Canvas 2D + MediaRecorder API** (`1080×1920` 9:16 real-time renderer & exporter)
- **OpenStreetMap Photon** (worldwide city autocomplete) + **OSRM** (real highway geometry)
- **ESRI World Imagery** satellite tiles (swappable for Mapbox/MapTiler in production)

---

## License

MIT © [travelmapreel](./LICENSE)
