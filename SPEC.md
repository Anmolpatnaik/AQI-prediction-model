# AirPulse India — Master Implementation Specification

## 1. Product Overview & Architecture

**AirPulse India** is a full-stack Air Quality Intelligence, What-If Policy Simulator, and ML Diagnostics platform covering every city, small district, and rural locality across India.

- **Default Active Location:** **Bhubaneswar, Odisha** (`lat: 20.2961, lon: 85.8245`), pre-selected on initial load in both `India Overview` and `What-If Simulator`.
- **ML Pipeline (`/ml`):** Python 3.11+, `pandas`, `numpy`, `scikit-learn`, `xgboost`, `lightgbm`, `shap`, `joblib`, `requests`. Trains offline and exports lightweight `.joblib` models and precomputed `.json` analytics.
- **Backend API (`/backend`):** FastAPI, Uvicorn, Pydantic v2, `httpx`, `joblib`, `shap`, `pandas`. Serves sub-20ms in-memory inference, SHAP values, CSV batch evaluation, universal Indian locality geocoding, and cached Open-Meteo live/forecast feeds.
- **Frontend (`/frontend`):** React 18+, Vite, Tailwind CSS, Recharts, React-Leaflet, Lucide Icons.
- **Visual Theme:** Dark scientific command-center (`#0B1120` canvas, `#111827` cards, `#1F2937` borders) with strict **Indian CPCB AQI severity colors**:
  - `0–50`: Good (`#22C55E`)
  - `51–100`: Satisfactory (`#84CC16`)
  - `101–200`: Moderate (`#EAB308`)
  - `201–300`: Poor (`#F97316`)
  - `301–400`: Very Poor (`#EF4444`)
  - `401–500+`: Severe (`#991B1B`)
- **Attribution:** Persistent footer crediting **Open-Meteo** and **Copernicus CAMS** (CC BY 4.0).
- **Deployment Target:** Frontend on **Vercel**; Backend on **Railway** or **Render**.

---

## 2. Repository Structure

```text
airpulse-india/
├── AGENTS.md                         # Auto-loaded engineering rules
├── SPEC.md                           # This master specification
├── ml/
│   ├── data/
│   │   ├── raw/city_day.csv          # Kaggle India Air Quality (2015–2024 or 2015–2020)
│   │   └── processed/enriched_city_day.csv
│   ├── artifacts/                    # Auto-generated; consumed by FastAPI
│   │   ├── estimator_lgbm.joblib     # City-agnostic Pollutants + Weather + Calendar -> AQI
│   │   ├── forecaster_xgb.joblib     # City-agnostic Lags + Weather + Calendar -> Next-day AQI
│   │   ├── model_metrics.json        # 4-model MAE/MSE/RMSE/R², residuals, feature importances
│   │   ├── eda_hygiene.json          # Raw vs. Cleaned stats, correlations, lockdown drop, city seasonal profiles
│   │   ├── presets.json              # 26+ CPCB hub coords + 4 simulator presets (Bhubaneswar default)
│   │   └── sample_test.csv           # 50 held-out test rows (15 features + City, Date, AQI)
│   ├── enrich_weather.py             # Fetches historical ERA5 weather from Open-Meteo
│   ├── train_pipeline.py             # Cleaning, dual-model training, SHAP & JSON artifact export
│   ├── eda_notebook.ipynb            # Clean academic notebook mirroring train_pipeline.py
│   └── requirements.txt
├── backend/
│   ├── app/
│   │   ├── main.py                   # FastAPI app, CORS, startup artifact lifespan
│   │   ├── schemas.py                # Pydantic v2 request/response contracts
│   │   ├── services/
│   │   │   ├── ml_service.py         # In-memory models, TreeExplainer, recursive forecast, CSV batch scorer
│   │   │   ├── weather_service.py    # Batched & single-coord Open-Meteo + Geocoding + TTL caches
│   │   │   ├── spatial_service.py    # Haversine distance & 3-nearest-hub IDW seasonal fallback
│   │   │   └── cpcb.py               # CPCB AQI band mapper, dominant pollutant, health advisories
│   │   └── routers/
│   │       ├── locations.py          # Universal India geocoding search
│   │       ├── overview.py           # Tab 1: Live hub markers + Universal any-coordinate predictor
│   │       ├── simulate.py           # Tab 2: Real-time What-If + SHAP endpoint
│   │       └── lab.py                # Tab 3: Hygiene, Model Arena, Presets, Sample CSV, Batch Predict
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── api/client.ts             # Typed API client (VITE_API_BASE_URL)
    │   ├── components/
    │   │   ├── Navbar.tsx            # 3-workspace navigation + backend health indicator
    │   │   ├── AqiBadge.tsx          # CPCB color pill & category helper
    │   │   └── Footer.tsx            # Open-Meteo / CAMS CC BY 4.0 credit
    │   ├── pages/
    │   │   ├── IndiaOverview.tsx     # Tab 1: Light Map + Any-Locality Search + Pin-Drop + Drawer
    │   │   ├── WhatIfSimulator.tsx   # Tab 2: Sliders + Baseline Delta + Live SHAP Waterfall
    │   │   └── MlHygieneLab.tsx      # Tab 3: Hygiene Toggle + Model Arena + CSV Batch Tester
    │   └── App.tsx
    ├── package.json
    └── .env.example
```

---

## 3. Data & ML Pipeline Specification (`/ml`)

### 3.1 Historical Weather Enrichment (`enrich_weather.py`)
- Read `ml/data/raw/city_day.csv`; normalize `City` and `Date` (`YYYY-MM-DD`).
- Map all CPCB cities (explicitly including **Bhubaneswar** at `20.2961, 85.8245`) to `(lat, lon)`.
- For each city's `[min_date, max_date]` range, query Open-Meteo Historical Weather API (`https://archive-api.open-meteo.com/v1/archive`) for hourly `temperature_2m`, `relative_humidity_2m`, `wind_speed_10m`, `surface_pressure`, and `precipitation` (`timezone=Asia/Kolkata`).
- Aggregate hourly readings to daily means (`temp_c`, `humidity_pct`, `wind_speed_kmh`, `pressure_hpa`) and daily sum (`precip_mm`), inner-join on `(City, Date)`, and export `ml/data/processed/enriched_city_day.csv`.

### 3.2 Data Hygiene & Feature Engineering (`train_pipeline.py`)
1. **Raw Baseline Snapshot:** Record total rows, duplicate `(City, Date)` rows, per-column missing percentages, and outlier counts ($> Q3 + 3 \times IQR$ or negative readings) into `eda_hygiene.json["raw"]`.
2. **Cleaning Pipeline:**
   - Drop exact duplicate `(City, Date)` rows and rows with missing target `AQI`.
   - Sort chronologically per city; apply time-indexed linear interpolation (`limit=7`) per city for missing pollutants, then impute residual gaps with city-month medians (fallback: global median).
   - Cap physically impossible sensor spikes (`PM2.5 <= 1000`, `PM10 <= 1500`, `NO2 <= 500`, `SO2 <= 500`, `CO <= 100`, `O3 <= 500`, `AQI <= 1000`; floor all pollutants and AQI at `0`).
   - Record post-cleaning metrics into `eda_hygiene.json["cleaned"]`.
3. **Calendar Features:** `month` (`1–12`), `day_of_week` (`0–6`), `is_weekend` (`0/1`), `season` (`0=Winter [Dec–Feb]`, `1=Summer [Mar–May]`, `2=Monsoon [Jun–Sep]`, `3=Post-Monsoon [Oct–Nov]`).
4. **Chronological Split:** Split strictly by time per city—first 80% of dates for training, final 20% for testing.

### 3.3 City-Agnostic Dual-Model Architecture & 4-Model Arena
1. **AQI Estimator (`estimator_lgbm.joblib`) & 4-Model Benchmark:**
   - **15 Features (Strict Order, No City Column):** `PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, `O3`, `temp_c`, `humidity_pct`, `wind_speed_kmh`, `pressure_hpa`, `precip_mm`, `month`, `day_of_week`, `is_weekend`, `season`.
   - Benchmark `LinearRegression`, `RandomForestRegressor`, `XGBRegressor`, and `LGBMRegressor` on the 20% chronological test split. Compute `MAE`, `MSE`, `RMSE`, and `R²` for each.
   - Also compute a naive raw-data (`dropna` only) `LGBMRegressor` RMSE/$R^2$ score to quantify the exact Data Hygiene accuracy gain in `eda_hygiene.json`.
   - Export `model_metrics.json` containing all 4 model scores, 300 sampled `(actual, predicted, residual, city, date)` test points per model, residual histogram bins, and normalized global feature importances.
   - Persist `LGBMRegressor` as `ml/artifacts/estimator_lgbm.joblib`.
2. **True Next-Day Forecaster (`forecaster_xgb.joblib`):**
   - **14 Features (Zero Same-Day Pollutant Leakage, No City Column):** `aqi_lag_1`, `aqi_lag_2`, `aqi_lag_3`, `aqi_lag_7`, `aqi_roll_7_mean`, `aqi_roll_7_std`, `temp_c`, `humidity_pct`, `wind_speed_kmh`, `pressure_hpa`, `precip_mm`, `month`, `day_of_week`, `season`.
   - Train `XGBRegressor` on the chronological 80% split, export test `MAE`/`MSE`/`RMSE`/`R²` into `model_metrics.json["forecaster"]`, and persist `ml/artifacts/forecaster_xgb.joblib`.
3. **Supporting JSON & Demo Artifacts:**
   - `eda_hygiene.json`: Raw vs. cleaned KPIs, per-column missing %, correlation matrix (pollutants + weather + AQI), 2019 vs. 2020 COVID lockdown (Mar–May) AQI comparison, and per-city 12-month historical average AQI profiles (used for both monitored hubs and rural IDW fallback).
   - `presets.json`: All historical hub coordinates + 4 simulator presets with **Bhubaneswar (Humid Summer / Typical Day)** first as default, followed by *Delhi (Peak Winter Smog)*, *Mumbai (Coastal Monsoon)*, and *Patna (Post-Diwali Spike)*.
   - `sample_test.csv`: 50 diverse held-out test rows containing all 15 estimator features + `City`, `Date`, and ground-truth `AQI`.

---

## 4. FastAPI Backend Specification (`/backend`)

### 4.1 Startup Lifespan & Services
- **`ml_service.py`:** Loaded once in FastAPI `lifespan`: `estimator_lgbm.joblib`, `forecaster_xgb.joblib`, `shap.TreeExplainer(estimator_lgbm)`, and static JSONs. Provides:
  - `predict_with_shap(payload)` -> single-row AQI + exact SHAP contributions.
  - `build_5day_forecast(past_7d_daily_df, forecast_5d_weather_df)` -> estimates past 7 daily AQI values via `estimator_lgbm` from Open-Meteo's past 7 days of pollutants+weather, computes initial lags/rolling stats, then runs 5-day recursive forecasting via `forecaster_xgb` (feeding each predicted day's AQI back into the rolling window for the next day).
  - `batch_predict_csv(df)` -> validates required columns, runs vectorized inference, computes live `MAE/MSE/RMSE/R²` if an `AQI` column is present.
- **`spatial_service.py`:**
  - `haversine_km(lat1, lon1, lat2, lon2)` against all historical CPCB hubs in `presets.json`.
  - If nearest hub `distance_km <= 25`: `coverage_mode = "monitored_hub"` using that hub's exact 12-month historical seasonal profile.
  - If `distance_km > 25`: `coverage_mode = "rural_grid"` computing an **Inverse Distance Weighting (IDW)** 12-month seasonal profile from the 3 nearest historical hubs ($w_i = 1 / d_i^2$).
- **`weather_service.py`:**
  - Batched Open-Meteo Air Quality (`domains=cams_global`, `cell_selection=land`) + Weather call for all 26 core hubs with 30-min TTL cache and offline fallback.
  - Single-coordinate Open-Meteo fetch (`past_days=7`, `forecast_days=5`, `domains=cams_global`, `cell_selection=land`, `timezone=Asia/Kolkata`) cached in an in-memory LRU/TTL cache (200 entries, 30 min) keyed by `(round(lat, 2), round(lon, 2))`.
  - Always converts Open-Meteo `carbon_monoxide` from `µg/m³` to `mg/m³` (`value / 1000.0`).
- **`cpcb.py`:** Maps numeric AQI to Indian CPCB category, hex color, dominant pollutant, and concise health advisory.

### 4.2 REST API Contract

| Endpoint | Method | Purpose & Response Shape |
| :--- | :--- | :--- |
| `/api/health` | `GET` | `{"status": "ok", "models_loaded": true, "default_city": "Bhubaneswar", "hub_count": 26}` |
| `/api/locations/search?q={query}` | `GET` | Proxies Open-Meteo Geocoding (`https://geocoding-api.open-meteo.com/v1/search?name={q}&countryCode=IN&count=8`). Supports cities, small districts, blocks, villages, and Indian PIN codes. Returns `[{name, district, state, lat, lon, elevation, postcode}]`. |
| `/api/overview/live` | `GET` | Cached array of 26 CPCB hub summaries (`Bhubaneswar` flagged `is_default: true`): `{city, lat, lon, is_default, current_aqi, cpcb_category, color, dominant_pollutant, pollutants, weather, updated_at}`. |
| `/api/overview/location?lat={lat}&lon={lon}&name={opt}&district={opt}&state={opt}` | `GET` | **Universal Any-Coordinate Predictor** for Bhubaneswar, any district, or any rural pin-drop. Returns `{location: {name, district, state, lat, lon}, coverage_mode: "monitored_hub" \| "rural_grid", nearest_cpcb_city, distance_km, current: {aqi, cpcb_category, color, advisory, dominant_pollutant, pollutants, weather}, forecast_5d: [{date, predicted_aqi, cpcb_category, color, temp_c, humidity_pct, wind_speed_kmh, precip_mm}], monthly_seasonal_profile: [{month, avg_aqi}]}`. |
| `/api/simulate` | `POST` | **Body:** `{pm25, pm10, no2, so2, co, o3, temp_c, humidity_pct, wind_speed_kmh, pressure_hpa, precip_mm, month, day_of_week}`. **Returns:** `{predicted_aqi, cpcb_category, color, advisory, dominant_driver, shap_base_value, shap_contributions: [{feature, label, value, shap_value}]}` sorted by `abs(shap_value)` desc. |
| `/api/lab/presets` | `GET` | Returns 4 curated simulator presets (`Bhubaneswar` first as default). |
| `/api/lab/hygiene` | `GET` | Returns `eda_hygiene.json`. |
| `/api/lab/models` | `GET` | Returns `model_metrics.json`. |
| `/api/lab/sample-csv` | `GET` | Streams `sample_test.csv` (`Content-Disposition: attachment`). |
| `/api/lab/batch-predict` | `POST` | Multipart CSV upload (max 5 MB / 10,000 rows). Validates required columns, runs vectorized `estimator_lgbm.predict()`, appends `predicted_aqi` and `cpcb_category`. Returns `{row_count, latency_ms, evaluation_metrics: {mae, mse, rmse, r2} \| null, preview_rows: [...first 50], csv_base64}`. |

---

## 5. React Frontend Specification (`/frontend`)

Shared top `Navbar` switches between 3 workspaces and passes handoff state cleanly from Tab 1 into Tab 2.

### Workspace 1: `India Overview` (Lightweight Option A + Universal Rural/District Engine)
- **Top Control Bar:**
  - **Universal Locality Search Input** (debounced `300 ms` -> `/api/locations/search`) with placeholder: *"Search any Indian city, district, village, or PIN code (e.g., Bhubaneswar, Jajpur, Puri, 751001)..."*.
  - **"Use My Location"** browser geolocation button + **"Reset to Bhubaneswar"** quick pill.
- **Layout:** 65% interactive **React-Leaflet** dark map (CartoDB DarkMatter tiles, lightweight CPCB-colored `CircleMarker` pins for the 26 hubs + glowing custom pin for searched/clicked localities) and 35% **Locality Intelligence Drawer**.
- **Click-Anywhere Pin Drop:** Clicking any point on the map drops a custom pin and calls `/api/overview/location?lat=...&lon=...` to instantly evaluate that rural or district coordinate.
- **Initial State:** Loads with **Bhubaneswar** selected in the drawer.
- **Drawer Contents:**
  1. Location title + **Coverage Transparency Pill**: emerald `Monitored Hub • Bhubaneswar` or cyan `Rural / District Grid • {X} km from {NearestHub}` (with hover tooltip explaining CAMS satellite-atmospheric grid + city-agnostic ML inference).
  2. Current AQI hero card, CPCB health advisory, and 6-pollutant + live weather mini grid.
  3. **5-Day ML Forecast Chart** (Recharts area/line chart with CPCB threshold lines).
  4. **12-Month Seasonal Pattern Sparkline** (labeled *Historical Hub Profile* or *IDW Regional Seasonal Estimate*).
  5. **"Open in What-If Simulator →"** button that preloads that exact locality's live pollutants & weather directly into Tab 2.

### Workspace 2: `What-If Simulator` (Hero Option B — High-Speed Intervention Tool)
- **Top Bar:** 4 one-click preset pills (**Bhubaneswar** active by default, *Delhi Winter Smog*, *Mumbai Monsoon*, *Patna Post-Diwali*) + **"Lock as Baseline"** and **"Reset"** buttons.
- **Left Column (Controls):** Two clean slider groups (range slider + numeric input):
  - **Pollutant Levers:** PM2.5 (`0–600`), PM10 (`0–800`), NO₂ (`0–300`), SO₂ (`0–150`), CO (`0–20 mg/m³`), O₃ (`0–250`).
  - **Weather & Calendar Levers:** Temperature (`5–48 °C`), Humidity (`10–100%`), Wind Speed (`0–50 km/h`), Rainfall (`0–100 mm`), Pressure (`980–1030 hPa`), Month (`Jan–Dec`), Day Type (`Weekday / Weekend`).
  - **Speed Guard:** `150 ms` debounce + `AbortController` to cancel stale in-flight `/api/simulate` requests.
- **Right Column (Live Output):**
  - **Baseline vs. Simulated AQI Comparison Card** with live delta badge (e.g., `168 Moderate → 92 Satisfactory (-76 pts ↓)`) and CPCB health advisory banner.
  - **Live SHAP Factor Breakdown:** Recharts horizontal diverging bar chart displaying top 8 features pushing AQI **up** (crimson) or **down** (emerald) from `shap_base_value`.

### Workspace 3: `ML & Data Hygiene Lab` (Hero Option C — Technical Proof & Grading Powerhouse)
Organized into 3 clean sub-tabs:
1. **Data Hygiene Lab:**
   - Prominent segmented toggle: `[ Raw Kaggle Data ]` vs. `[ Cleaned & Weather-Enriched ]`.
   - KPI strip: Total Rows, Duplicates Removed, Overall Missing %, Outlier Spikes Capped, and **Model RMSE Gain** from cleaning.
   - Grouped bar chart of per-column missing percentages, Pollutant-Weather Correlation Heatmap, and 2019 vs. 2020 COVID Lockdown Impact chart.
2. **Model Arena & Diagnostics:**
   - 4 interactive metric cards (**Linear Regression**, **Random Forest**, **XGBoost**, **LightGBM**) displaying `MAE`, `MSE`, `RMSE`, and `R²` with a `Best Model` badge, plus a dedicated summary card for the zero-leakage **Next-Day Forecaster (`XGBoost`)**.
   - Clicking any of the 4 model cards updates 3 synchronized charts: **Actual vs. Predicted Plot** (with $y=x$ reference line), **Error Residual Distribution Histogram**, and **Global Feature Importance Bar Chart**.
3. **CSV Batch Tester:**
   - Drag-and-drop CSV upload zone + **"Download Sample Test CSV"** button.
   - Displays batch row count & inference latency (`ms`), auto-computed live `MAE / MSE / RMSE / R²` cards (when uploaded CSV includes `AQI`), a 50-row preview table with CPCB badges, and a **"Download Predicted CSV"** button.
