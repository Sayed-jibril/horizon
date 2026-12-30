# HORIZON — Global Climate, Drought & Livestock Intelligence

[![Live App](https://img.shields.io/badge/Live%20Web%20App-horizonproject--phi.vercel.app-0284c7?style=for-the-badge&logo=vercel)](https://horizonproject-phi.vercel.app/)
[![GitHub](https://img.shields.io/badge/GitHub-Sayed--jibril%2Fhorizon-181717?style=for-the-badge&logo=github)](https://github.com/Sayed-jibril/horizon)

**Live Website:** [https://horizonproject-phi.vercel.app/](https://horizonproject-phi.vercel.app/)

HORIZON is a real-time geospatial climate, drought early-warning, pasture monitoring, surface water, and livestock intelligence platform covering **235 countries** and **Admin-1 states/regions**. Built for pastoralists, humanitarian organizations, environmental researchers, and public institutions, it combines live meteorological telemetry, satellite-derived indicators, and a telemetry-grounded AI Copilot into a unified interactive decision workspace.

---

## Visual Preview

### Interactive 3D Living Earth Landing Experience
![HORIZON 3D Living Earth Landing Page](docs/images/horizon-landing.png)

### Global Drought, Pasture, Water & Livestock Explorer
![HORIZON Global Climate & Drought Intelligence Dashboard](docs/images/horizon-dashboard.png)

---

## Key Capabilities & Intelligence Pillars

| Pillar | Primary Indicator | What It Monitors |
| :--- | :--- | :--- |
| **Drought** | **CDI** *(Combined Drought Index)* | Fuses 90-day precipitation deficits (`SPI-3`), soil moisture anomalies (`SMA`), and vegetation health (`VCI`) across all 235 countries |
| **Pasture** | **VCI %** *(Vegetation Condition Index)* | Rangeland and grazing biomass condition for pastoralist livelihood planning |
| **Water** | **MNDWI** *(Surface Water Index)* | Surface water availability, seasonal trends, and live OpenStreetMap Overpass waterpoint infrastructure |
| **Livestock** | **Livestock Risk, THI & RVF** | Thermal Heat Index (`THI`), Rift Valley Fever (`RVF`) environmental risk, and livestock market Terms of Trade (`ToT`) |
| **Rainfall** | **SPI-3 & 90-Day Outlook** | 92-day observed + 14-day forecast precipitation with a 90-day probabilistic forecast cone (`p10`–`p90`) and CSV export |

### Additional Platform Features
- **Country & Admin-1 State Drill-Down:** Click any country or search any country/state to inspect state-level conditions, forecast charts, waterpoints, livestock markets, and CAP-style early warning alerts.
- **Telemetry-Grounded AI Copilot:** Answers questions using live Open-Meteo telemetry, HDX humanitarian datasets, and FAO/WMO/CGIAR guidance with text-to-speech (`Listen`) support.
- **Automatic Non-WebGL 2D Fallback (`FallbackMap2D`):** Automatically renders an interactive 2D SVG world choropleth map with pan, wheel-zoom, country click-selection, and waterpoint/market markers when WebGL is disabled in a browser.
- **Responsive Multi-Viewport UI:** Adapts cleanly across Desktop, Laptop, Tablet, and Mobile viewports, with Light/Dark themes, basemap switching (`English Map`, `Satellite`, `Terrain / Topo`, `Dark Slate`), Split-Screen Swipe, Grid Compare, Seasonal Calendar, Distance Measurement, and PNG/URL sharing.

---

## Architecture & Live Data Sources

- **Frontend:** React 19, TypeScript, Vite, MapLibre GL JS (+ custom SVG `FallbackMap2D`), Lucide Icons, `world-atlas` + `topojson-client`
- **Backend:** Python, FastAPI, `httpx`, `numpy`, Pydantic (deployed via Vercel Python Serverless `api/index.py`)
- **Real-Time Telemetry & Geospatial Sources:**
  - **Open-Meteo API:** Live 92-day historical + 14-day forecast precipitation, temperature, and humidity
  - **OpenStreetMap Overpass API:** Live regional waterpoint enrichment
  - **HDX CKAN API:** Live humanitarian drought & crisis dataset feeds
- **Server-Side Security:**
  - API keys are never shipped to or exposed in the browser; they are stored via server-side environment variables or encrypted at rest in an authenticated server-side vault (`HMAC-SHA256` + `SHA256` keystream).
  - Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` on `/api/assistant/*`).

---

## Project Structure

```text
horizon/
├── api/
│   └── index.py                  # Vercel Python Serverless entrypoint
├── backend/
│   ├── app/
│   │   ├── data/                 # Global regions, waterpoints, markets & world centroids
│   │   ├── services/
│   │   │   ├── climate_engine.py # Live Open-Meteo, Overpass & HDX telemetry + CDI/THI/RVF
│   │   │   ├── llm_router.py     # Server-side multi-provider AI router & encrypted key vault
│   │   │   └── rag_assistant.py  # Telemetry-grounded RAG explainer & CAP alert generator
│   │   └── main.py               # FastAPI routes & security middleware
│   └── requirements.txt
├── docs/
│   └── images/                   # README screenshots
├── frontend/
│   ├── public/                   # Favicon, GeoJSON data & MapLibre worker assets
│   ├── src/
│   │   ├── components/
│   │   │   ├── AssistantDrawer.tsx
│   │   │   ├── CustomSelect.tsx
│   │   │   ├── FallbackMap2D.tsx # Interactive 2D SVG fallback map (no WebGL required)
│   │   │   ├── LandingPage.tsx   # Interactive 3D Living Earth & Biosphere hero
│   │   │   ├── Modals.tsx
│   │   │   └── TimeSeriesChart.tsx
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── types.ts
│   └── package.json
├── requirements.txt              # Root Python dependencies for Vercel Serverless
└── vercel.json                   # Vercel build, no-cache headers & /api/* rewrite config
```

---

## Local Development

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8010 --reload
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Open **http://127.0.0.1:5173/** in your browser.

### Optional AI Environment Variables (Server-Side Only)
Configure any of the following in your server environment or Vercel Project Settings (**Environment Variables**):
- `OPENROUTER_API_KEY`
- `NVIDIA_API_KEY`
- `MISTRAL_API_KEY`

---

## Vercel Deployment

The repository is pre-configured for one-click deployment on **Vercel** via `vercel.json`:
1. Import `Sayed-jibril/horizon` in Vercel with Root Directory `./`.
2. Add your optional server-side AI keys (`OPENROUTER_API_KEY`, `NVIDIA_API_KEY`, `MISTRAL_API_KEY`) under **Project Settings → Environment Variables**.
3. Deploy — Vercel builds `frontend/dist` and routes `/api/*` to `api/index.py`.

---

## Live Links
- **Web App:** [https://horizonproject-phi.vercel.app/](https://horizonproject-phi.vercel.app/)
- **API Health:** [https://horizonproject-phi.vercel.app/api/health](https://horizonproject-phi.vercel.app/api/health)
- **Repository:** [https://github.com/Sayed-jibril/horizon](https://github.com/Sayed-jibril/horizon)
