# AirPulse India

Full-stack Air Quality Intelligence, What-If Policy Simulator, and ML Diagnostics platform covering Indian cities, districts, 6-digit PIN codes, and rural coordinates.

- **Default Location:** Bhubaneswar, Odisha (`20.2961, 85.8245`)
- **Historical Training Dataset:** Kaggle India Air Quality (`city_day.csv`, `2015-01-01` to `2020-07-01`, `26` CPCB cities, `29,531` raw rows) enriched with Open-Meteo ERA5 daily weather.
- **Live Atmospheric & Forecast Data:** Copernicus CAMS global atmospheric grid & Open-Meteo Weather (`Asia/Kolkata`, CC BY 4.0) with OpenStreetMap Leaflet tiles (`© OpenStreetMap contributors`).

---

## Architecture

1. **`/ml` (Offline Pipeline):**
   - `enrich_weather.py`: Joins `city_day.csv` with Open-Meteo ERA5 daily weather (`temp_c`, `humidity_pct`, `wind_speed_kmh`, `pressure_hpa`, `precip_mm`).
   - `train_pipeline.py`: Performs chronological 80/20 splitting per city **before** fitting preprocessing: causal calendar forward-fill (`limit=7` days), train-only imputation medians, and train-only `q99.9` outlier caps. Exports city-agnostic `estimator_lgbm.joblib` (15 features) and calendar-lag `forecaster_xgb.joblib` (14 features, zero same-day pollutant leakage).
2. **`/backend` (FastAPI + Uvicorn):**
   - Preloads `.joblib` models, `shap.TreeExplainer`, and JSON artifacts in `lifespan`.
   - Converts Open-Meteo `carbon_monoxide` (`µg/m³` → `mg/m³` via `/ 1000.0`).
   - Separates completed past days (`< today_str`), today's current-hour estimate, and the next 5 calendar days (`> today_str`) in `Asia/Kolkata`.
   - Supports 6-digit Indian PIN code search via India Post (`api.postalpincode.in`) + Open-Meteo/Nominatim geocoding.
   - Exposes explicit provenance (`cams_atmospheric_estimate` vs `historical_fallback`, `is_historical_training_hub`, `is_historical_station: false`).
3. **`/frontend` (React 18 + TypeScript + Vite + Tailwind):**
   - **India Overview:** Interactive OpenStreetMap view, universal place/PIN search, click-anywhere rural/district evaluation, data provenance pills, 5-day recursive forecast chart, and 12-month seasonal profile.
   - **What-If Simulator:** 4 curated presets, `150 ms` debounced inference (`AbortController`), baseline delta card, and live SHAP factor breakdown.
   - **ML & Data Hygiene Lab:** Raw vs. Cleaned pipeline toggle, 4-Model Arena + Day 1–5 horizon vs persistence comparison + 26-city LOCO validation summary, and vectorized CSV Batch Tester.

---

## Leakage-Free Evaluation Summary (Phase 2)

- **Model Selection Disclosure:** The four model families (`Linear Regression`, `Random Forest`, `XGBoost`, `LightGBM`) were compared using the 20% chronological held-out test split; future hyperparameter tuning and model family selection should use an inner chronological validation split within the training set so the final test set remains strictly single-use.
- **4-Model Estimator Arena (4,979 chronological test rows):**
  - `LightGBM` (`estimator_lgbm.joblib`, Best & Production): RMSE `29.465`, MAE `17.259`, R² `0.9242` (`2.57 ms` single predict, `4.83 ms` SHAP, `0.91 MB`)
  - `Random Forest`: RMSE `30.652`, MAE `17.470`, R² `0.9179` (`55.72 ms` single predict, `374.55 ms` SHAP, `129.33 MB`)
  - `XGBoost`: RMSE `32.997`, MAE `17.874`, R² `0.9049`
  - `Linear Regression`: RMSE `35.294`, MAE `23.881`, R² `0.8912`
- **Calendar-Lag Forecaster vs. Persistence Baseline:**
  - Single-step Day+1 (`4,773` test rows): XGB RMSE `43.114` (`R² 0.8337`) vs. Persistence RMSE `46.495` (`R² 0.8065`).
  - Independent Recursive Horizons (`4,528` 5-day windows): beats persistence across all 5 days (Day 1: `41.135` vs `46.081`; Day 5: `60.088` vs `76.971`).
- **26-City Leave-One-City-Out (LOCO) Unseen-City Validation:**
  - Median unseen-city RMSE `29.418`, Mean City RMSE `36.335`, Pooled RMSE `60.868` (`R² 0.7402`; pulled upward by Ahmedabad `RMSE 213.993` calibration anomalies).

---

## Local Setup & Run

```powershell
# 1. Backend (from repo root)
cd backend
..\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev
```

To retrain the ML pipeline offline:

```powershell
cd ml
..\.venv\Scripts\python.exe train_pipeline.py
```
