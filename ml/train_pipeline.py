"""AirPulse India ML Training, Data Hygiene, Benchmarking, and Artifact Export."""

from __future__ import annotations

import json
import math
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from xgboost import XGBRegressor

from enrich_weather import CITY_COORDS

BASE_DIR = Path(__file__).resolve().parent
RAW_CSV_PATH = BASE_DIR / "data" / "raw" / "city_day.csv"
ENRICHED_CSV_PATH = BASE_DIR / "data" / "processed" / "enriched_city_day.csv"
ARTIFACTS_DIR = BASE_DIR / "artifacts"

POLLUTANT_COLS = ["PM2.5", "PM10", "NO2", "SO2", "CO", "O3"]
WEATHER_COLS = ["temp_c", "humidity_pct", "wind_speed_kmh", "pressure_hpa", "precip_mm"]
CALENDAR_COLS = ["month", "day_of_week", "is_weekend", "season"]
ESTIMATOR_FEATURES = POLLUTANT_COLS + WEATHER_COLS + CALENDAR_COLS

FORECASTER_FEATURES = [
    "aqi_lag_1",
    "aqi_lag_2",
    "aqi_lag_3",
    "aqi_lag_7",
    "aqi_roll_7_mean",
    "aqi_roll_7_std",
    "temp_c",
    "humidity_pct",
    "wind_speed_kmh",
    "pressure_hpa",
    "precip_mm",
    "month",
    "day_of_week",
    "season",
]

FEATURE_LABELS = {
    "PM2.5": "PM2.5 (ug/m3)",
    "PM10": "PM10 (ug/m3)",
    "NO2": "NO2 (ug/m3)",
    "SO2": "SO2 (ug/m3)",
    "CO": "CO (mg/m3)",
    "O3": "O3 (ug/m3)",
    "temp_c": "Temperature (C)",
    "humidity_pct": "Humidity (%)",
    "wind_speed_kmh": "Wind Speed (km/h)",
    "pressure_hpa": "Pressure (hPa)",
    "precip_mm": "Rainfall (mm)",
    "month": "Month",
    "day_of_week": "Day of Week",
    "is_weekend": "Weekend Flag",
    "season": "Season",
}

SPIKE_CAPS = {
    "PM2.5": 1000.0,
    "PM10": 1500.0,
    "NO2": 500.0,
    "SO2": 500.0,
    "CO": 100.0,
    "O3": 500.0,
    "AQI": 1000.0,
}

HYGIENE_TRACKED_COLS = POLLUTANT_COLS + ["AQI"] + WEATHER_COLS


def compute_season(month: int) -> int:
    if month in (12, 1, 2):
        return 0  # Winter
    if month in (3, 4, 5):
        return 1  # Summer
    if month in (6, 7, 8, 9):
        return 2  # Monsoon
    return 3  # Post-Monsoon


def add_calendar_features(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    dt = pd.to_datetime(out["Date"])
    out["month"] = dt.dt.month.astype(int)
    out["day_of_week"] = dt.dt.day_of_week.astype(int)
    out["is_weekend"] = (out["day_of_week"] >= 5).astype(int)
    out["season"] = out["month"].map(compute_season).astype(int)
    return out


def chronological_city_split(
    df: pd.DataFrame, train_frac: float = 0.8
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Split each city's chronologically sorted rows into 80% train / 20% test."""
    train_parts: list[pd.DataFrame] = []
    test_parts: list[pd.DataFrame] = []
    for _, group in df.groupby("City", sort=True):
        g = group.sort_values("Date").reset_index(drop=True)
        split_idx = max(1, int(len(g) * train_frac))
        if split_idx >= len(g):
            split_idx = len(g) - 1
        train_parts.append(g.iloc[:split_idx])
        test_parts.append(g.iloc[split_idx:])
    return pd.concat(train_parts, ignore_index=True), pd.concat(test_parts, ignore_index=True)


def compute_regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    mae = float(mean_absolute_error(y_true, y_pred))
    mse = float(mean_squared_error(y_true, y_pred))
    rmse = float(math.sqrt(mse))
    r2 = float(r2_score(y_true, y_pred))
    return {
        "mae": round(mae, 3),
        "mse": round(mse, 3),
        "rmse": round(rmse, 3),
        "r2": round(r2, 4),
    }


def count_outliers(df: pd.DataFrame, cols: list[str]) -> int:
    total = 0
    for col in cols:
        s = df[col].dropna()
        if s.empty:
            continue
        q1 = s.quantile(0.25)
        q3 = s.quantile(0.75)
        iqr = q3 - q1
        upper = q3 + 3.0 * iqr
        total += int(((s > upper) | (s < 0)).sum())
    return total


def build_hygiene_snapshot(df: pd.DataFrame, duplicate_count: int) -> dict:
    total_rows = int(len(df))
    missing_pct = {
        col: round(float(df[col].isna().mean() * 100.0), 2)
        for col in HYGIENE_TRACKED_COLS
    }
    overall_missing_pct = round(
        float(df[HYGIENE_TRACKED_COLS].isna().mean().mean() * 100.0), 2
    )
    outlier_count = count_outliers(df, POLLUTANT_COLS + ["AQI"])
    return {
        "total_rows": total_rows,
        "duplicate_rows": int(duplicate_count),
        "overall_missing_pct": overall_missing_pct,
        "missing_pct_by_col": missing_pct,
        "outlier_count": int(outlier_count),
    }


def clean_dataset(raw_df: pd.DataFrame) -> tuple[pd.DataFrame, int]:
    """Clean pollutants/AQI strictly per city chronologically and cap sensor spikes."""
    df = raw_df.copy()
    df["City"] = df["City"].astype(str).str.strip()
    df["Date"] = pd.to_datetime(df["Date"])
    df = df.sort_values(["City", "Date"]).reset_index(drop=True)

    # 1. Drop exact duplicate (City, Date) rows and missing target AQI
    df = df.drop_duplicates(subset=["City", "Date"], keep="first")
    df = df.dropna(subset=["AQI"]).copy()
    df["month"] = df["Date"].dt.month.astype(int)

    # 2. Time-indexed linear interpolation (limit=7) per city for pollutants
    interpolated_parts: list[pd.DataFrame] = []
    for _, group in df.groupby("City", sort=False):
        g = group.sort_values("Date").set_index("Date")
        g[POLLUTANT_COLS] = g[POLLUTANT_COLS].interpolate(
            method="time", limit=7, limit_direction="both"
        )
        interpolated_parts.append(g.reset_index())
    df = pd.concat(interpolated_parts, ignore_index=True)

    # 3. Impute residual gaps with city-month median, fallback to global median
    for col in POLLUTANT_COLS + WEATHER_COLS:
        city_month_med = df.groupby(["City", "month"])[col].transform("median")
        df[col] = df[col].fillna(city_month_med)
        city_med = df.groupby("City")[col].transform("median")
        df[col] = df[col].fillna(city_med)
        df[col] = df[col].fillna(float(df[col].median()))

    # 4. Cap physically impossible sensor spikes and floor at 0
    spikes_capped = 0
    for col, cap in SPIKE_CAPS.items():
        below_zero = df[col] < 0
        above_cap = df[col] > cap
        spikes_capped += int((below_zero | above_cap).sum())
        df[col] = df[col].clip(lower=0.0, upper=cap)

    df = df.sort_values(["City", "Date"]).reset_index(drop=True)
    return df, spikes_capped


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(math.sqrt(a))


def compute_idw_profile(
    lat: float,
    lon: float,
    city_profiles: dict[str, list[dict]],
    historical_cities: list[str],
    k: int = 3,
) -> list[dict]:
    dists = []
    for city in historical_cities:
        clat, clon = CITY_COORDS[city]
        d = max(haversine_km(lat, lon, clat, clon), 1.0)
        dists.append((d, city))
    dists.sort(key=lambda x: x[0])
    nearest = dists[:k]
    weights = [1.0 / (d ** 2) for d, _ in nearest]
    w_sum = sum(weights)

    profile: list[dict] = []
    for month_idx in range(12):
        avg_aqi = sum(
            weights[i] * city_profiles[nearest[i][1]][month_idx]["avg_aqi"]
            for i in range(len(nearest))
        ) / w_sum
        profile.append({"month": month_idx + 1, "avg_aqi": round(avg_aqi, 1)})
    return profile


def build_residual_histogram(residuals: np.ndarray, bins: int = 20) -> list[dict]:
    low = float(np.percentile(residuals, 1))
    high = float(np.percentile(residuals, 99))
    if high <= low:
        low, high = float(residuals.min()), float(residuals.max() + 1.0)
    counts, edges = np.histogram(residuals, bins=bins, range=(low, high))
    hist = []
    for i in range(len(counts)):
        start = round(float(edges[i]), 1)
        end = round(float(edges[i + 1]), 1)
        hist.append(
            {
                "bin_label": f"{start:.0f}..{end:.0f}",
                "bin_start": start,
                "bin_end": end,
                "count": int(counts[i]),
            }
        )
    return hist


def extract_feature_importances(model, feature_names: list[str]) -> list[dict]:
    if hasattr(model, "feature_importances_"):
        raw = np.asarray(model.feature_importances_, dtype=float)
    elif hasattr(model, "coef_"):
        raw = np.abs(np.asarray(model.coef_, dtype=float))
    else:
        raw = np.ones(len(feature_names), dtype=float)
    total = float(raw.sum()) or 1.0
    norm = raw / total
    items = [
        {
            "feature": feat,
            "label": FEATURE_LABELS.get(feat, feat),
            "importance": round(float(val), 4),
        }
        for feat, val in zip(feature_names, norm)
    ]
    items.sort(key=lambda x: x["importance"], reverse=True)
    return items


def sample_scatter_points(
    test_df: pd.DataFrame, y_true: np.ndarray, y_pred: np.ndarray, n: int = 300
) -> list[dict]:
    total = len(test_df)
    if total <= n:
        indices = np.arange(total)
    else:
        indices = np.linspace(0, total - 1, n, dtype=int)
    points = []
    for idx in indices:
        actual = float(y_true[idx])
        pred = float(max(0.0, y_pred[idx]))
        points.append(
            {
                "actual": round(actual, 2),
                "predicted": round(pred, 2),
                "residual": round(actual - pred, 2),
                "city": str(test_df.iloc[idx]["City"]),
                "date": pd.Timestamp(test_df.iloc[idx]["Date"]).strftime("%Y-%m-%d"),
            }
        )
    return points


def main() -> None:
    if not ENRICHED_CSV_PATH.exists():
        raise FileNotFoundError(
            f"Enriched dataset not found at {ENRICHED_CSV_PATH}. Run enrich_weather.py first."
        )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    raw_enriched = pd.read_csv(ENRICHED_CSV_PATH)
    raw_enriched["City"] = raw_enriched["City"].astype(str).str.strip()
    raw_enriched["Date"] = pd.to_datetime(raw_enriched["Date"])

    raw_dups = int(raw_enriched.duplicated(subset=["City", "Date"]).sum())
    raw_snapshot = build_hygiene_snapshot(raw_enriched, raw_dups)

    # Full Hygiene Cleaning Pipeline
    cleaned_df, spikes_capped = clean_dataset(raw_enriched)
    cleaned_df = add_calendar_features(cleaned_df)
    cleaned_snapshot = build_hygiene_snapshot(cleaned_df, duplicate_count=0)
    cleaned_snapshot["spikes_capped"] = int(spikes_capped)

    # Chronological 80/20 split per city (No leakage!)
    train_df, test_df = chronological_city_split(cleaned_df, train_frac=0.8)
    X_train = train_df[ESTIMATOR_FEATURES]
    y_train = train_df["AQI"].to_numpy()
    X_test = test_df[ESTIMATOR_FEATURES]
    y_test = test_df["AQI"].to_numpy()

    # Naive raw-data baseline (dropna only, no interpolation/spike-capping)
    # Use the EXACT same per-city train cutoff date as train_df to prevent temporal leakage.
    city_cutoffs = train_df.groupby("City")["Date"].max().to_dict()
    raw_with_cal = add_calendar_features(raw_enriched)
    raw_train_mask = raw_with_cal.apply(
        lambda r: r["Date"] <= city_cutoffs.get(r["City"], pd.Timestamp.min), axis=1
    )
    raw_train = raw_with_cal[raw_train_mask].dropna(
        subset=ESTIMATOR_FEATURES + ["AQI"]
    ).copy()
    raw_lgbm = LGBMRegressor(
        n_estimators=350,
        num_leaves=31,
        min_child_samples=25,
        learning_rate=0.05,
        subsample_freq=1,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=-1,
        verbose=-1,
    )
    raw_lgbm.fit(raw_train[ESTIMATOR_FEATURES], raw_train["AQI"])
    raw_pred = np.clip(raw_lgbm.predict(X_test), 0, None)
    raw_metrics = compute_regression_metrics(y_test, raw_pred)

    # 4-Model Estimator Arena
    candidates = [
        ("linear_regression", "Linear Regression", LinearRegression()),
        (
            "random_forest",
            "Random Forest",
            RandomForestRegressor(
                n_estimators=200, max_depth=18, random_state=42, n_jobs=-1
            ),
        ),
        (
            "xgboost",
            "XGBoost",
            XGBRegressor(
                n_estimators=350,
                max_depth=6,
                learning_rate=0.05,
                subsample=0.85,
                colsample_bytree=0.85,
                random_state=42,
                n_jobs=-1,
            ),
        ),
        (
            "lightgbm",
            "LightGBM",
            LGBMRegressor(
                n_estimators=350,
                num_leaves=31,
                min_child_samples=25,
                learning_rate=0.05,
                subsample_freq=1,
                subsample=0.85,
                colsample_bytree=0.85,
                random_state=42,
                n_jobs=-1,
                verbose=-1,
            ),
        ),
    ]

    model_results: list[dict] = []
    trained_models: dict[str, object] = {}
    for key, name, model in candidates:
        print(f"Training {name} on {len(X_train)} rows...")
        model.fit(X_train, y_train)
        preds = np.clip(model.predict(X_test), 0, None)
        metrics = compute_regression_metrics(y_test, preds)
        residuals = y_test - preds
        model_results.append(
            {
                "key": key,
                "name": name,
                **metrics,
                "is_best": False,
                "scatter_points": sample_scatter_points(test_df, y_test, preds, n=300),
                "residual_histogram": build_residual_histogram(residuals, bins=20),
                "feature_importances": extract_feature_importances(
                    model, ESTIMATOR_FEATURES
                ),
            }
        )
        trained_models[key] = model
        print(f"  {name}: RMSE={metrics['rmse']} MAE={metrics['mae']} R2={metrics['r2']}")

    best_entry = min(model_results, key=lambda m: m["rmse"])
    best_entry["is_best"] = True
    best_model_key = best_entry["key"]

    lgbm_model = trained_models["lightgbm"]
    lgbm_metrics = next(m for m in model_results if m["key"] == "lightgbm")
    joblib.dump(lgbm_model, ARTIFACTS_DIR / "estimator_lgbm.joblib")

    # True Next-Day Forecaster (Zero Same-Day Pollutant Leakage!)
    lag_df = cleaned_df.sort_values(["City", "Date"]).copy()
    grouped_aqi = lag_df.groupby("City")["AQI"]
    lag_df["aqi_lag_1"] = grouped_aqi.shift(1)
    lag_df["aqi_lag_2"] = grouped_aqi.shift(2)
    lag_df["aqi_lag_3"] = grouped_aqi.shift(3)
    lag_df["aqi_lag_7"] = grouped_aqi.shift(7)
    lag_df["aqi_roll_7_mean"] = grouped_aqi.transform(
        lambda s: s.shift(1).rolling(7, min_periods=3).mean()
    )
    lag_df["aqi_roll_7_std"] = grouped_aqi.transform(
        lambda s: s.shift(1).rolling(7, min_periods=3).std().fillna(0.0)
    )
    lag_df = lag_df.dropna(subset=FORECASTER_FEATURES + ["AQI"]).copy()

    f_train, f_test = chronological_city_split(lag_df, train_frac=0.8)
    forecaster = XGBRegressor(
        n_estimators=400,
        max_depth=6,
        learning_rate=0.05,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=-1,
    )
    print(f"Training Next-Day Forecaster (XGBoost) on {len(f_train)} rows...")
    forecaster.fit(f_train[FORECASTER_FEATURES], f_train["AQI"])
    f_preds = np.clip(forecaster.predict(f_test[FORECASTER_FEATURES]), 0, None)
    f_metrics = compute_regression_metrics(f_test["AQI"].to_numpy(), f_preds)
    print(
        f"  Next-Day Forecaster: RMSE={f_metrics['rmse']} MAE={f_metrics['mae']} R2={f_metrics['r2']}"
    )
    joblib.dump(forecaster, ARTIFACTS_DIR / "forecaster_xgb.joblib")

    # Save model_metrics.json
    model_metrics_payload = {
        "best_model": best_model_key,
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "features": ESTIMATOR_FEATURES,
        "models": model_results,
        "forecaster": {
            "name": "XGBoost Next-Day Forecaster",
            "features": FORECASTER_FEATURES,
            "train_rows": int(len(f_train)),
            "test_rows": int(len(f_test)),
            **f_metrics,
        },
    }
    (ARTIFACTS_DIR / "model_metrics.json").write_text(
        json.dumps(model_metrics_payload, indent=2), encoding="utf-8"
    )

    # Build eda_hygiene.json
    corr_cols = POLLUTANT_COLS + ["AQI"] + WEATHER_COLS
    corr_df = cleaned_df[corr_cols].corr().round(3)

    # 2019 vs 2020 COVID Lockdown (Mar-May) AQI comparison
    lockdown_df = cleaned_df[
        cleaned_df["Date"].dt.month.isin([3, 4, 5])
        & cleaned_df["Date"].dt.year.isin([2019, 2020])
    ].copy()
    lockdown_df["year"] = lockdown_df["Date"].dt.year
    city_lockdown = (
        lockdown_df.groupby(["City", "year"])["AQI"]
        .mean()
        .unstack()
        .dropna()
        .round(1)
    )
    city_lockdown["drop_pct"] = (
        (city_lockdown[2019] - city_lockdown[2020]) / city_lockdown[2019] * 100.0
    ).round(1)
    top_lockdown_cities = (
        city_lockdown.sort_values(2019, ascending=False).head(10).reset_index()
    )
    lockdown_comparison = {
        "overall_2019_avg": round(
            float(lockdown_df[lockdown_df["year"] == 2019]["AQI"].mean()), 1
        ),
        "overall_2020_avg": round(
            float(lockdown_df[lockdown_df["year"] == 2020]["AQI"].mean()), 1
        ),
        "by_city": [
            {
                "city": row["City"],
                "aqi_2019": float(row[2019]),
                "aqi_2020": float(row[2020]),
                "drop_pct": float(row["drop_pct"]),
            }
            for _, row in top_lockdown_cities.iterrows()
        ],
    }

    # Per-city 12-month historical average AQI profiles
    historical_cities = sorted(cleaned_df["City"].unique())
    city_seasonal_profiles: dict[str, list[dict]] = {}
    for city in historical_cities:
        c_df = cleaned_df[cleaned_df["City"] == city]
        global_city_avg = float(c_df["AQI"].mean())
        monthly = c_df.groupby("month")["AQI"].mean().to_dict()
        city_seasonal_profiles[city] = [
            {"month": m, "avg_aqi": round(float(monthly.get(m, global_city_avg)), 1)}
            for m in range(1, 13)
        ]

    # Add Bhubaneswar seasonal profile via 3-nearest historical hub IDW
    bhub_lat, bhub_lon = CITY_COORDS["Bhubaneswar"]
    city_seasonal_profiles["Bhubaneswar"] = compute_idw_profile(
        bhub_lat, bhub_lon, city_seasonal_profiles, historical_cities, k=3
    )

    rmse_gain = round(raw_metrics["rmse"] - lgbm_metrics["rmse"], 3)
    rmse_gain_pct = round(
        (rmse_gain / raw_metrics["rmse"] * 100.0) if raw_metrics["rmse"] else 0.0, 2
    )

    eda_hygiene_payload = {
        "columns": HYGIENE_TRACKED_COLS,
        "raw": raw_snapshot,
        "cleaned": cleaned_snapshot,
        "hygiene_impact": {
            "raw_rmse": raw_metrics["rmse"],
            "cleaned_rmse": lgbm_metrics["rmse"],
            "rmse_gain": rmse_gain,
            "rmse_gain_pct": rmse_gain_pct,
            "raw_r2": raw_metrics["r2"],
            "cleaned_r2": lgbm_metrics["r2"],
        },
        "correlations": {
            "features": corr_cols,
            "matrix": corr_df.values.tolist(),
        },
        "lockdown_comparison": lockdown_comparison,
        "city_seasonal_profiles": city_seasonal_profiles,
    }
    (ARTIFACTS_DIR / "eda_hygiene.json").write_text(
        json.dumps(eda_hygiene_payload, indent=2), encoding="utf-8"
    )

    # Build presets.json (Bhubaneswar default + 26 historical CPCB hubs + 4 simulator presets)
    hubs = [
        {
            "city": "Bhubaneswar",
            "state": "Odisha",
            "lat": CITY_COORDS["Bhubaneswar"][0],
            "lon": CITY_COORDS["Bhubaneswar"][1],
            "is_default": True,
            "is_historical_hub": False,
        }
    ]
    for city in historical_cities:
        lat, lon = CITY_COORDS[city]
        hubs.append(
            {
                "city": city,
                "lat": lat,
                "lon": lon,
                "is_default": False,
                "is_historical_hub": True,
            }
        )

    simulator_presets = [
        {
            "id": "bhubaneswar_default",
            "label": "Bhubaneswar (Typical Humid Day)",
            "city": "Bhubaneswar",
            "is_default": True,
            "payload": {
                "pm25": 42.0,
                "pm10": 88.0,
                "no2": 26.0,
                "so2": 11.0,
                "co": 0.78,
                "o3": 36.0,
                "temp_c": 31.5,
                "humidity_pct": 72.0,
                "wind_speed_kmh": 11.5,
                "pressure_hpa": 1008.0,
                "precip_mm": 0.0,
                "month": 5,
                "day_of_week": 2,
            },
        },
        {
            "id": "delhi_winter_smog",
            "label": "Delhi (Peak Winter Smog)",
            "city": "Delhi",
            "is_default": False,
            "payload": {
                "pm25": 245.0,
                "pm10": 385.0,
                "no2": 78.0,
                "so2": 24.0,
                "co": 2.45,
                "o3": 42.0,
                "temp_c": 14.0,
                "humidity_pct": 78.0,
                "wind_speed_kmh": 4.2,
                "pressure_hpa": 1018.0,
                "precip_mm": 0.0,
                "month": 12,
                "day_of_week": 1,
            },
        },
        {
            "id": "mumbai_coastal_monsoon",
            "label": "Mumbai (Coastal Monsoon)",
            "city": "Mumbai",
            "is_default": False,
            "payload": {
                "pm25": 24.0,
                "pm10": 52.0,
                "no2": 19.0,
                "so2": 9.0,
                "co": 0.55,
                "o3": 22.0,
                "temp_c": 27.5,
                "humidity_pct": 88.0,
                "wind_speed_kmh": 21.0,
                "pressure_hpa": 1004.0,
                "precip_mm": 24.5,
                "month": 7,
                "day_of_week": 3,
            },
        },
        {
            "id": "patna_post_diwali",
            "label": "Patna (Post-Diwali Spike)",
            "city": "Patna",
            "is_default": False,
            "payload": {
                "pm25": 182.0,
                "pm10": 295.0,
                "no2": 58.0,
                "so2": 18.0,
                "co": 1.85,
                "o3": 46.0,
                "temp_c": 21.0,
                "humidity_pct": 66.0,
                "wind_speed_kmh": 5.5,
                "pressure_hpa": 1014.0,
                "precip_mm": 0.0,
                "month": 11,
                "day_of_week": 5,
            },
        },
    ]

    presets_payload = {
        "default_city": "Bhubaneswar",
        "hubs": hubs,
        "simulator_presets": simulator_presets,
    }
    (ARTIFACTS_DIR / "presets.json").write_text(
        json.dumps(presets_payload, indent=2), encoding="utf-8"
    )

    # Export 50 diverse held-out test rows as sample_test.csv
    sample_idx = np.linspace(0, len(test_df) - 1, 50, dtype=int)
    sample_cols = ["City", "Date"] + ESTIMATOR_FEATURES + ["AQI"]
    sample_df = test_df.iloc[sample_idx][sample_cols].copy()
    sample_df["Date"] = pd.to_datetime(sample_df["Date"]).dt.strftime("%Y-%m-%d")
    for col in POLLUTANT_COLS + WEATHER_COLS + ["AQI"]:
        sample_df[col] = sample_df[col].round(2)
    sample_df.to_csv(ARTIFACTS_DIR / "sample_test.csv", index=False)

    print("All ML artifacts successfully exported to", ARTIFACTS_DIR)


if __name__ == "__main__":
    main()
