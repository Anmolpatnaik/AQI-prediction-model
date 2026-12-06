# AirPulse India — Engineering Rules

Always read `SPEC.md` before creating, modifying, or running any code.

## Hard Constraints
1. **No Data Leakage:** Always split time-series data chronologically per city (80% train / 20% test). Never shuffle time-series rows, and never pass same-day pollutant concentrations into `forecaster_xgb.joblib`.
2. **City-Agnostic Generalization:** Keep `estimator_lgbm.joblib` and `forecaster_xgb.joblib` strictly city-agnostic (no city ID or one-hot city columns) so both models generalize zero-shot to any small district, town, or rural coordinate in India via `/api/overview/location`.
3. **Default Location:** Initialize the app with **Bhubaneswar, Odisha (20.2961, 85.8245)** selected by default across `IndiaOverview` and `WhatIfSimulator`.
4. **Unit Alignment:** Open-Meteo returns `carbon_monoxide` in `µg/m³`, while the Kaggle India CPCB dataset stores `CO` in `mg/m³`. Always divide Open-Meteo `carbon_monoxide` by `1000.0` before passing it into ML models.
5. **Fast In-Memory Inference:** Load `.joblib` models, `shap.TreeExplainer`, and static `.json` artifacts once during FastAPI `lifespan` startup. Never run Pandas EDA aggregations or re-initialize SHAP inside request handlers.
6. **External API Discipline:**
   - Fetch the 26 core CPCB hub cities in batched comma-separated Open-Meteo calls with a 30-minute in-memory TTL cache and offline historical fallback.
   - For all India Air Quality requests (hubs and custom rural/district pins), always pass `domains=cams_global` and `cell_selection=land`.
   - Cache custom coordinate lookups in an in-memory LRU/TTL cache (max 200 entries, 30-minute TTL) keyed by `(round(lat, 2), round(lon, 2))`.
7. **Frontend Responsiveness:** Debounce What-If Simulator slider calls by `150 ms` with `AbortController`, and debounce locality search autocomplete by `300 ms`. Keep `IndiaOverview` lightweight (`CircleMarker` pins, no heavy timeline animation engines).
8. **Attribution & Verification:** Keep Open-Meteo & Copernicus CAMS (CC BY 4.0) attribution visible in the app footer. After each phase, run smoke tests (Python script exit 0, `uvicorn` `/api/health` 200 OK, `npm run build` 0 errors) before proceeding.
