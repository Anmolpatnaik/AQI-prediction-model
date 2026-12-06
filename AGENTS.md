# AirPulse India — Engineering Rules

Always read `SPEC.md` before creating, modifying, or running any code.

## Hard Constraints
1. **No Data Leakage:** Always split time-series data chronologically per city (80% train / 20% test) **before** fitting preprocessing transformations. Use strictly causal forward-fill (`limit=7` calendar days), train-only imputation medians, and train-only outlier caps. Compute AQI lags strictly by calendar day (`freq="D"`), and never pass same-day pollutant concentrations into `forecaster_xgb.joblib`.
2. **City-Agnostic Generalization:** Keep `estimator_lgbm.joblib` and `forecaster_xgb.joblib` strictly city-agnostic (no city ID or one-hot city columns) so both models generalize zero-shot to any small district, town, or rural coordinate in India via `/api/overview/location`.
3. **Default Location & Geographic Transparency:** Initialize the app with **Bhubaneswar, Odisha (20.2961, 85.8245)** selected by default across `IndiaOverview` and `WhatIfSimulator`. Explicitly distinguish the 26 historically monitored Kaggle CPCB training hubs (2015–Jul 2020) from Bhubaneswar (`is_historical_hub: false`) and unseen rural/district coordinates.
4. **Unit Alignment:** Open-Meteo returns `carbon_monoxide` in `µg/m³`, while the Kaggle India CPCB dataset stores `CO` in `mg/m³`. Always divide Open-Meteo `carbon_monoxide` by `1000.0` before passing it into ML models.
5. **Fast In-Memory Inference:** Load `.joblib` models, `shap.TreeExplainer`, and static `.json` artifacts once during FastAPI `lifespan` startup. Never run Pandas EDA aggregations or re-initialize SHAP inside request handlers.
6. **External API & Provenance Discipline:**
   - Fetch the 27 map locations (26 historical training hubs + Bhubaneswar reference) in batched comma-separated Open-Meteo calls with a 30-minute in-memory TTL cache and offline historical fallback.
   - For all India Air Quality requests, always pass `domains=cams_global` and `cell_selection=land`.
   - Cache custom coordinate lookups in an in-memory LRU/TTL cache (max 200 entries, 30-minute TTL) keyed by `(round(lat, 2), round(lon, 2))`.
   - Separate completed past calendar days (`date < today_str`) from future forecast days (`date > today_str`, `Asia/Kolkata`), estimating today separately.
   - Always label `data_source` (`cams_atmospheric_estimate` vs `historical_fallback`) explicitly; never label fallback data as live or CAMS estimates as physical ground-station sensors.
7. **Frontend Responsiveness:** Debounce What-If Simulator slider calls by `150 ms` with `AbortController`, and debounce locality/PIN search autocomplete by `300 ms`. Keep `IndiaOverview` lightweight (`CircleMarker` pins, OpenStreetMap tiles).
8. **Attribution & Verification:** Keep Open-Meteo, Copernicus CAMS (CC BY 4.0), and OpenStreetMap contributors attributions visible. After changes, run smoke tests (Python verification, `/api/health` 200 OK, `npm run build` 0 errors) before proceeding.
