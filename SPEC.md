# AirPulse India — Master Implementation Specification

## 1. Product Overview & Architecture

**AirPulse India** is a full-stack Air Quality Intelligence, What-If Policy Simulator, and ML Diagnostics platform covering Indian cities, districts, PIN codes, and rural coordinates.

- **Default Active Location:** **Bhubaneswar, Odisha** (`lat: 20.2961, lon: 85.8245`), pre-selected on initial load in both `India Overview` and `What-If Simulator`. Note: Bhubaneswar is an additional reference city (`is_historical_hub: false`) and was **not** part of the 26-city 2015–July 2020 Kaggle CPCB training dataset.
- **ML Pipeline (`/ml`):** Python 3.11+ (`3.14` verified), `pandas`, `numpy`, `scikit-learn`, `xgboost`, `lightgbm`, `shap`, `joblib`, `requests`. Trains offline with leakage-free chronological splitting and exports `.joblib` models and precomputed `.json` analytics.
- **Backend API (`/backend`):** FastAPI, Uvicorn, Pydantic v2, `httpx`, `joblib`, `shap`, `pandas`. Serves in-memory inference, SHAP values, CSV batch evaluation, universal Indian place & 6-digit PIN geocoding, and cached Open-Meteo live/forecast feeds with explicit data provenance.
- **Frontend (`/frontend`):** React 18+, TypeScript, Vite, Tailwind CSS, Recharts, React-Leaflet (OpenStreetMap key-free tiles), Lucide Icons.
- **Visual Theme:** Clean light/white scientific interface (`#F8FAFC` canvas, `#FFFFFF` cards, `#E2E8F0` slate borders) with strict **Indian CPCB AQI severity colors**:
  - `0–50`: Good (`#22C55E`)
  - `51–100`: Satisfactory (`#84CC16`)
  - `101–200`: Moderate (`#EAB308`)
  - `201–300`: Poor (`#F97316`)
  - `301–400`: Very Poor (`#EF4444`)
  - `401–500+`: Severe (`#991B1B`)
- **Attribution:** Persistent footer crediting **Open-Meteo** and **Copernicus CAMS** (CC BY 4.0), and Leaflet attribution crediting **OpenStreetMap contributors**.

---

## 2. Repository Structure

```text
airpulse-india/
├── AGENTS.md                         # Engineering & leakage/provenance rules
├── SPEC.md                           # Master implementation specification
├── README.md                         # Setup, methodology & verification documentation
├── ml/
│   ├── data/
│   │   ├── raw/city_day.csv          # Kaggle India Air Quality (2015-01-01 to 2020-07-01, 26 cities)
│   │   └── processed/enriched_city_day.csv
│   ├── artifacts/                    # Auto-generated; consumed by FastAPI
│   │   ├── estimator_lgbm.joblib     # City-agnostic Pollutants + Weather + Calendar -> AQI
│   │   ├── forecaster_xgb.joblib     # City-agnostic Calendar-Day Lags + Weather + Calendar -> Next-day AQI
│   │   ├── model_metrics.json        # 4-model MAE/MSE/RMSE/R², latency cmp, Day 1-5 horizon eval, LOCO eval
│   │   ├── eda_hygiene.json          # Raw vs. Cleaned stats, correlations, lockdown drop, seasonal profiles
│   │   ├── presets.json              # 26 training hubs + Bhubaneswar reference + 4 simulator presets
│   │   └── sample_test.csv           # 50 held-out test rows (15 features + City, Date, AQI)
│   ├── enrich_weather.py             # Fetches historical ERA5 weather from Open-Meteo
│   ├── train_pipeline.py             # Leakage-free preprocessing, dual-model training, LOCO & horizon eval
│   ├── eda_notebook.ipynb            # Academic notebook mirroring train_pipeline.py
│   └── requirements.txt
├── backend/
│   ├── app/
│   │   ├── main.py                   # FastAPI app, CORS, startup artifact lifespan
│   │   ├── schemas.py                # Pydantic v2 request/response contracts + provenance metadata
│   │   ├── services/
│   │   │   ├── ml_service.py         # In-memory models, TreeExplainer, recursive forecast, CSV batch scorer
│   │   │   ├── weather_service.py    # Batched & single-coord Open-Meteo + India PIN/Geocoding + TTL caches
│   │   │   ├── spatial_service.py    # Haversine distance & 3-nearest-training-hub IDW seasonal fallback
│   │   │   └── cpcb.py               # CPCB AQI band mapper, dominant pollutant, health advisories
│   │   └── routers/
│   │       ├── locations.py          # Universal India geocoding & 6-digit PIN lookup
│   │       ├── overview.py           # Tab 1: Live hub markers + Universal any-coordinate predictor
│   │       ├── simulate.py           # Tab 2: Real-time What-If + SHAP endpoint
│   │       └── lab.py                # Tab 3: Hygiene, Model Arena, Presets, Sample CSV, Batch Predict
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── api/client.ts             # Typed API client (VITE_API_BASE_URL)
    │   ├── components/
    │   │   ├── Navbar.tsx            # 3-workspace navigation + backend health indicator
    │   │   ├── AqiBadge.tsx          # CPCB color pill & high-contrast light badge helper
    │   │   └── Footer.tsx            # Open-Meteo / CAMS CC BY 4.0 credit & CPCB legend
    │   ├── pages/
    │   │   ├── IndiaOverview.tsx     # Tab 1: OpenStreetMap + PIN/Place Search + Pin-Drop + Provenance Drawer
    │   │   ├── WhatIfSimulator.tsx   # Tab 2: Sliders + Baseline Delta + Live SHAP Waterfall
    │   │   └── MlHygieneLab.tsx      # Tab 3: Hygiene Toggle + Model Arena + Horizon/LOCO + CSV Batch Tester
    │   └── App.tsx
    ├── package.json
    └── .env.example
```

---

## 3. Data & ML Pipeline Specification (`/ml`)

### 3.1 Historical Weather Enrichment (`enrich_weather.py`)
- Reads `ml/data/raw/city_day.csv` (`29,531` rows across `26` CPCB cities, `2015-01-01` to `2020-07-01`).
- Queries Open-Meteo Historical Weather API (`https://archive-api.open-meteo.com/v1/archive`) for hourly ERA5 `temperature_2m`, `relative_humidity_2m`, `wind_speed_10m`, `surface_pressure`, and `precipitation` (`timezone=Asia/Kolkata`), aggregates to daily means/sum, and exports `ml/data/processed/enriched_city_day.csv`.

### 3.2 Leakage-Free Preprocessing & Feature Engineering (`train_pipeline.py`)
1. **Raw Baseline Snapshot:** Records row count, duplicate `(City, Date)` count, per-column missing %, and IQR/negative outlier count into `eda_hygiene.json["raw"]`.
2. **Split Before Preprocessing:** Deduplicates `(City, Date)`, drops missing target `AQI` (`24,850` rows), sorts chronologically per city, and splits **80% train / 20% test per city first**.
3. **Causal Train-Only Cleaning:**
   - Reindexes per city to daily calendar dates (`freq="D"`) and applies strictly causal forward-fill (`ffill(limit=7)`).
   - Fits `(City, month)`, `City`, and global imputation medians **exclusively on `train_df`** and applies them to `train_df` and `test_df`.
   - Fits upper outlier caps `min(physical_ceiling, train_q999)` **exclusively on `train_df`** (`0.0` floor) and applies them to both splits.
4. **Calendar & Lag Features:**
   - Estimator (15 features, no City): `PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, `O3`, `temp_c`, `humidity_pct`, `wind_speed_kmh`, `pressure_hpa`, `precip_mm`, `month`, `day_of_week`, `is_weekend`, `season`.
   - Forecaster (14 features, no City, zero same-day pollutants): exact calendar-day lags `aqi_lag_1`, `aqi_lag_2`, `aqi_lag_3`, `aqi_lag_7`, rolling `aqi_roll_7_mean`, `aqi_roll_7_std` computed on `freq="D"` grids via `shift(1..7)`, plus weather & calendar features.
5. **Validation Benchmarks & Model Selection Caveat:**
   - 4-Model Estimator Arena + latency/SHAP benchmark (`Random Forest` vs `LightGBM`). Note: The four model families were compared directly on the 20% held-out chronological test set; future model selection/tuning should use an inner chronological validation split inside `X_train` to keep the final test set strictly single-use.
   - Persistence baseline (`tomorrow = aqi_lag_1`) and independent **Day 1–5 recursive horizon evaluation** (noting offline use of historical observed ERA5 weather as forecast proxy).
   - 26-city **Leave-One-City-Out (LOCO)** unseen-city validation.

---

## 4. FastAPI Backend Specification (`/backend`)

- **`ml_service.py`:** Preloads `estimator_lgbm.joblib`, `forecaster_xgb.joblib`, `shap.TreeExplainer`, and JSON artifacts in `lifespan`. `build_5day_forecast()` separates the instantaneous current-hour estimate (`current.aqi`) from the 24-hour daily lag sequence: completed past days (`< today_str`) use CAMS past daily means, today (`== today_str`) uses a forecast-assisted 24-hour full-day modeled estimate (`today_daily_estimate_aqi`, available at prediction time), and the next 5 calendar days (`today + 1` to `today + 5`) are forecast recursively.
- **`weather_service.py`:**
  - Batched Open-Meteo CAMS + Weather feed (`30`-min TTL cache) with `historical_fallback` provenance flag on outage.
  - Single-coord `past_days=7` + `forecast_days=6` fetch (`30`-min / `200`-entry LRU cache) filtering `date < today_str` for completed history, `date == today_str` for today's forecast-assisted 24h daily mean, and `date > today_str` for the next 5 forecast days (`Asia/Kolkata`).
  - Converts Open-Meteo `carbon_monoxide` from `µg/m³` to `mg/m³` (`/ 1000.0`).
  - Universal India search: Open-Meteo Geocoding (`countryCode=IN`) + India Post API (`api.postalpincode.in/pincode/{pin}`) + Nominatim fallback for 6-digit Indian PIN codes.
- **`spatial_service.py`:** Haversine distance computed strictly against the 26 historical CPCB training hubs (`is_historical_hub: true`); locations `> 25 km` from any historical training hub (including Bhubaneswar, `96.4 km` from Talcher) receive `"Atmospheric Grid Estimate — Unseen Training Location"` (`is_historical_training_hub: false`) with 3-nearest-training-hub IDW seasonal baselines. Absence from the historical training dataset does not prove absence of physical monitoring stations.

---

## 5. React Frontend Specification (`/frontend`)

1. **`India Overview`:** OpenStreetMap Leaflet map (`CircleMarker` pins), universal place + 6-digit PIN search (`300 ms` debounce), click-anywhere pin drop, provenance badges (`CAMS Atmospheric Estimate` vs `Historical Seasonal Fallback`), training-hub vs unseen/rural coverage badges, tight-domain 5-day forecast chart (`tomorrow`..`+5`) with 5-day severity strip, 12-month seasonal sparkline, and simulator handoff.
2. **`What-If Simulator`:** 4 presets (`Bhubaneswar` default), Lock/Reset baseline, 11 sliders + calendar selectors (`150 ms` debounce + `AbortController`), baseline delta card, and top-8 SHAP diverging bar chart.
3. **`ML & Data Hygiene Lab`:** Raw vs. Cleaned Hygiene Lab, 4-Model Arena with `Best`/`Prod` badges + Day 1–5 horizon vs persistence table + LOCO unseen-city summary, and vectorized CSV Batch Tester.
