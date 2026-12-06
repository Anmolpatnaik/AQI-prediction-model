"""AirPulse India ML Training (Leakage-Free), Forecast Horizon Eval, LOCO Validation, and Artifact Export."""

from __future__ import annotations

import json
import math
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap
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

PHYSICAL_CEILINGS = {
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


def causal_calendar_ffill(df: pd.DataFrame, cols: list[str], limit: int = 7) -> pd.DataFrame:
    """Apply strictly causal forward-fill up to `limit` calendar days per city."""
    parts: list[pd.DataFrame] = []
    for _, group in df.groupby("City", sort=False):
        g = group.sort_values("Date").copy()
        observed_dates = pd.DatetimeIndex(g["Date"])
        g_idx = g.set_index("Date")
        full_calendar = pd.date_range(observed_dates.min(), observed_dates.max(), freq="D")
        reindexed = g_idx.reindex(full_calendar)
        reindexed[cols] = reindexed[cols].ffill(limit=limit)
        restored = reindexed.loc[observed_dates].copy()
        restored.index.name = "Date"
        parts.append(restored.reset_index())
    return pd.concat(parts, ignore_index=True).sort_values(["City", "Date"]).reset_index(drop=True)


def fit_and_apply_train_preprocessing(
    train_raw: pd.DataFrame, test_raw: pd.DataFrame
) -> tuple[pd.DataFrame, pd.DataFrame, dict[str, float], int]:
    """
    Leakage-free preprocessing:
    1. Causal calendar forward-fill (limit=7 days) along chronological timeline.
       (For test rows, only past values <= prediction timestamp t are used.)
    2. Fit city-month, city, and global imputation medians ONLY on train_raw.
    3. Fit data-derived outlier upper caps (min(physical_ceiling, train q99.9)) ONLY on train_raw.
    """
    combined_for_causal = pd.concat(
        [train_raw.assign(_split="train"), test_raw.assign(_split="test")],
        ignore_index=True,
    )
    combined_ffill = causal_calendar_ffill(
        combined_for_causal, POLLUTANT_COLS + WEATHER_COLS, limit=7
    )
    train_df = combined_ffill[combined_ffill["_split"] == "train"].drop(columns=["_split"]).copy()
    test_df = combined_ffill[combined_ffill["_split"] == "test"].drop(columns=["_split"]).copy()

    train_df["month"] = pd.to_datetime(train_df["Date"]).dt.month.astype(int)
    test_df["month"] = pd.to_datetime(test_df["Date"]).dt.month.astype(int)

    # Fit imputation medians strictly on training split
    for col in POLLUTANT_COLS + WEATHER_COLS:
        cm_map = train_df.groupby(["City", "month"])[col].median().to_dict()
        c_map = train_df.groupby("City")[col].median().to_dict()
        g_med = float(train_df[col].median())

        for target_df in (train_df, test_df):
            cm_fill = pd.Series(
                [cm_map.get((c, m), np.nan) for c, m in zip(target_df["City"], target_df["month"])],
                index=target_df.index,
            )
            c_fill = target_df["City"].map(c_map)
            target_df[col] = (
                target_df[col]
                .fillna(cm_fill)
                .fillna(c_fill)
                .fillna(g_med)
            )

    # Fit data-derived outlier thresholds strictly on training split
    fitted_caps: dict[str, float] = {}
    spikes_capped = 0
    for col, physical_max in PHYSICAL_CEILINGS.items():
        q999 = float(train_df[col].quantile(0.999))
        cap_val = round(min(physical_max, q999), 3)
        fitted_caps[col] = cap_val
        for target_df in (train_df, test_df):
            below = target_df[col] < 0.0
            above = target_df[col] > cap_val
            spikes_capped += int((below | above).sum())
            target_df[col] = target_df[col].clip(lower=0.0, upper=cap_val)

    train_df = add_calendar_features(train_df).sort_values(["City", "Date"]).reset_index(drop=True)
    test_df = add_calendar_features(test_df).sort_values(["City", "Date"]).reset_index(drop=True)
    return train_df, test_df, fitted_caps, spikes_capped


def build_calendar_lag_dataset(
    cleaned_full: pd.DataFrame, city_cutoffs: dict[str, pd.Timestamp]
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """
    Construct exact calendar-day AQI lags by reindexing each city onto a continuous
    daily DatetimeIndex (`freq='D'`), ensuring lag_k == AQI(Date - k calendar days).
    """
    lag_parts: list[pd.DataFrame] = []
    calendar_grids: list[pd.DataFrame] = []
    for city, group in cleaned_full.groupby("City", sort=True):
        g = group.sort_values("Date").set_index("Date")
        full_idx = pd.date_range(g.index.min(), g.index.max(), freq="D")
        re = g.reindex(full_idx)
        re["City"] = city
        re.index.name = "Date"

        aqi = re["AQI"]
        re["aqi_lag_1"] = aqi.shift(1)
        re["aqi_lag_2"] = aqi.shift(2)
        re["aqi_lag_3"] = aqi.shift(3)
        re["aqi_lag_7"] = aqi.shift(7)
        re["aqi_roll_7_mean"] = aqi.shift(1).rolling(7, min_periods=3).mean()
        re["aqi_roll_7_std"] = aqi.shift(1).rolling(7, min_periods=3).std().fillna(0.0)

        calendar_grids.append(re.reset_index())
        valid = re.dropna(subset=FORECASTER_FEATURES + ["AQI"]).reset_index()
        lag_parts.append(valid)

    lag_df = pd.concat(lag_parts, ignore_index=True)
    calendar_df = pd.concat(calendar_grids, ignore_index=True)

    train_mask = lag_df.apply(
        lambda r: r["Date"] <= city_cutoffs.get(r["City"], pd.Timestamp.min), axis=1
    )
    f_train = lag_df[train_mask].copy().reset_index(drop=True)
    f_test = lag_df[~train_mask].copy().reset_index(drop=True)
    return f_train, f_test, calendar_df


def evaluate_5day_horizons(
    forecaster: XGBRegressor,
    calendar_df: pd.DataFrame,
    city_cutoffs: dict[str, pd.Timestamp],
) -> dict:
    """
    Evaluate recursive forecasting independently for Day 1 through Day 5 on f_test,
    comparing against a persistence baseline (tomorrow..day5 = latest observed AQI).
    Uses historical observed weather as proxy for weather forecasts.
    """
    horizon_true: dict[int, list[float]] = {h: [] for h in range(1, 6)}
    horizon_pred: dict[int, list[float]] = {h: [] for h in range(1, 6)}
    horizon_persist: dict[int, list[float]] = {h: [] for h in range(1, 6)}

    for city, g in calendar_df.groupby("City", sort=True):
        g = g.sort_values("Date").reset_index(drop=True)
        cutoff = city_cutoffs[city]
        dates = g["Date"].to_list()
        aqis = g["AQI"].to_numpy(dtype=float)

        for start_idx in range(7, len(g) - 4):
            if dates[start_idx] <= cutoff:
                continue
            # Require actual observed AQI for all 5 target days AND valid 7-day history
            target_slice = aqis[start_idx : start_idx + 5]
            hist_slice = aqis[start_idx - 7 : start_idx]
            if np.isnan(target_slice).any():
                continue
            if np.isnan(hist_slice[-1]) or np.isnan(hist_slice[-2]) or np.isnan(hist_slice[-3]) or np.isnan(hist_slice[0]):
                continue
            if np.isnan(g.loc[start_idx : start_idx + 4, WEATHER_COLS].to_numpy()).any():
                continue

            history = [float(x) for x in hist_slice]
            persistence_val = float(hist_slice[-1])

            for h in range(5):
                row_idx = start_idx + h
                dt = pd.Timestamp(dates[row_idx])
                month = int(dt.month)
                dow = int(dt.day_of_week)
                season = compute_season(month)

                window_7 = [x for x in history[-7:] if not math.isnan(x)]
                roll_mean = float(np.mean(window_7))
                roll_std = float(np.std(window_7, ddof=1)) if len(window_7) > 1 else 0.0

                f_row = {
                    "aqi_lag_1": history[-1],
                    "aqi_lag_2": history[-2],
                    "aqi_lag_3": history[-3],
                    "aqi_lag_7": history[-7],
                    "aqi_roll_7_mean": roll_mean,
                    "aqi_roll_7_std": roll_std,
                    "temp_c": float(g.at[row_idx, "temp_c"]),
                    "humidity_pct": float(g.at[row_idx, "humidity_pct"]),
                    "wind_speed_kmh": float(g.at[row_idx, "wind_speed_kmh"]),
                    "pressure_hpa": float(g.at[row_idx, "pressure_hpa"]),
                    "precip_mm": float(g.at[row_idx, "precip_mm"]),
                    "month": month,
                    "day_of_week": dow,
                    "season": season,
                }
                pred_aqi = float(max(0.0, forecaster.predict(pd.DataFrame([f_row])[FORECASTER_FEATURES])[0]))
                history.append(pred_aqi)

                horizon_true[h + 1].append(float(target_slice[h]))
                horizon_pred[h + 1].append(pred_aqi)
                horizon_persist[h + 1].append(persistence_val)

    horizons_out = []
    for h in range(1, 6):
        yt = np.asarray(horizon_true[h], dtype=float)
        yp = np.asarray(horizon_pred[h], dtype=float)
        yper = np.asarray(horizon_persist[h], dtype=float)
        m_fc = compute_regression_metrics(yt, yp)
        m_per = compute_regression_metrics(yt, yper)
        horizons_out.append(
            {
                "horizon_day": h,
                "samples": int(len(yt)),
                "forecaster": m_fc,
                "persistence": m_per,
                "rmse_improvement_vs_persistence": round(m_per["rmse"] - m_fc["rmse"], 3),
            }
        )
    return {
        "note": "Offline Day 1-5 recursive evaluation uses historical observed ERA5 weather as a proxy for forecasted weather.",
        "horizons": horizons_out,
    }


def run_leave_one_city_out(raw_clean_base: pd.DataFrame) -> dict:
    """
    Leave-One-City-Out (LOCO) validation across all 26 CPCB cities to measure
    unseen-city geographical generalization without any city identifiers.
    """
    cities = sorted(raw_clean_base["City"].unique())
    per_city: list[dict] = []
    all_true: list[np.ndarray] = []
    all_pred: list[np.ndarray] = []

    for held_city in cities:
        train_raw = raw_clean_base[raw_clean_base["City"] != held_city].copy()
        test_raw = raw_clean_base[raw_clean_base["City"] == held_city].copy()
        tr_clean, te_clean, _, _ = fit_and_apply_train_preprocessing(train_raw, test_raw)

        model = LGBMRegressor(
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
        model.fit(tr_clean[ESTIMATOR_FEATURES], tr_clean["AQI"])
        preds = np.clip(model.predict(te_clean[ESTIMATOR_FEATURES]), 0.0, None)
        yt = te_clean["AQI"].to_numpy(dtype=float)
        m = compute_regression_metrics(yt, preds)
        per_city.append({"city": held_city, "rows": int(len(te_clean)), **m})
        all_true.append(yt)
        all_pred.append(preds)

    overall = compute_regression_metrics(np.concatenate(all_true), np.concatenate(all_pred))
    per_city_sorted = sorted(per_city, key=lambda x: x["rmse"])
    return {
        "model": "LightGBM",
        "city_count": len(cities),
        "overall_pooled": overall,
        "mean_city_rmse": round(float(np.mean([c["rmse"] for c in per_city])), 3),
        "median_city_rmse": round(float(np.median([c["rmse"] for c in per_city])), 3),
        "mean_city_r2": round(float(np.mean([c["r2"] for c in per_city])), 4),
        "per_city": per_city_sorted,
    }


def benchmark_inference_latency(
    rf_model: RandomForestRegressor,
    lgbm_model: LGBMRegressor,
    X_sample: pd.DataFrame,
) -> dict:
    """Measure single-row prediction, SHAP TreeExplainer, batch inference, and disk size."""
    row_df = X_sample.iloc[[0]]
    batch_df = X_sample.iloc[: min(1000, len(X_sample))]

    results: dict[str, dict] = {}
    for key, model in [("random_forest", rf_model), ("lightgbm", lgbm_model)]:
        # Warm-up
        model.predict(row_df)

        t0 = time.perf_counter()
        for _ in range(200):
            model.predict(row_df)
        single_ms = (time.perf_counter() - t0) * 1000.0 / 200.0

        t0 = time.perf_counter()
        for _ in range(20):
            model.predict(batch_df)
        batch_ms = (time.perf_counter() - t0) * 1000.0 / 20.0

        explainer = shap.TreeExplainer(model)
        explainer.shap_values(row_df)
        t0 = time.perf_counter()
        iters = 10 if key == "random_forest" else 50
        for _ in range(iters):
            explainer.shap_values(row_df)
        shap_ms = (time.perf_counter() - t0) * 1000.0 / iters

        tmp_path = ARTIFACTS_DIR / f"_tmp_{key}.joblib"
        joblib.dump(model, tmp_path)
        size_mb = round(tmp_path.stat().st_size / (1024 * 1024), 2)
        tmp_path.unlink(missing_ok=True)

        results[key] = {
            "single_predict_ms": round(single_ms, 3),
            "batch_1000_predict_ms": round(batch_ms, 3),
            "single_shap_ms": round(shap_ms, 3),
            "artifact_size_mb": size_mb,
        }
    return results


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
    raw_enriched = raw_enriched.sort_values(["City", "Date"]).reset_index(drop=True)

    raw_dups = int(raw_enriched.duplicated(subset=["City", "Date"]).sum())
    raw_snapshot = build_hygiene_snapshot(raw_enriched, raw_dups)

    # 1. Deduplicate and drop missing target AQI ONLY, BEFORE any feature fitting
    base_df = (
        raw_enriched.drop_duplicates(subset=["City", "Date"], keep="first")
        .dropna(subset=["AQI"])
        .sort_values(["City", "Date"])
        .reset_index(drop=True)
    )

    # 2. Chronological 80/20 split per city FIRST (Zero train/test leakage!)
    train_raw, test_raw = chronological_city_split(base_df, train_frac=0.8)
    city_cutoffs = train_raw.groupby("City")["Date"].max().to_dict()

    # 3. Leakage-free preprocessing fitted exclusively on train_raw
    train_df, test_df, fitted_caps, spikes_capped = fit_and_apply_train_preprocessing(
        train_raw, test_raw
    )
    cleaned_full = pd.concat([train_df, test_df], ignore_index=True).sort_values(["City", "Date"]).reset_index(drop=True)

    cleaned_snapshot = build_hygiene_snapshot(cleaned_full, duplicate_count=0)
    cleaned_snapshot["spikes_capped"] = int(spikes_capped)
    cleaned_snapshot["train_fitted_caps"] = fitted_caps

    X_train = train_df[ESTIMATOR_FEATURES]
    y_train = train_df["AQI"].to_numpy()
    X_test = test_df[ESTIMATOR_FEATURES]
    y_test = test_df["AQI"].to_numpy()

    # Naive raw-data baseline (dropna only, strictly <= city_cutoffs, evaluated on SAME X_test)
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
        print(f"Training {name} on {len(X_train)} leakage-free rows...")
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
                "is_production": key == "lightgbm",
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

    # Measure Random Forest vs LightGBM latency & SHAP trade-off
    latency_cmp = benchmark_inference_latency(
        trained_models["random_forest"], trained_models["lightgbm"], X_test
    )
    print("Latency comparison (RF vs LightGBM):", latency_cmp)

    lgbm_model = trained_models["lightgbm"]
    lgbm_metrics = next(m for m in model_results if m["key"] == "lightgbm")
    joblib.dump(lgbm_model, ARTIFACTS_DIR / "estimator_lgbm.joblib")

    # 4. True Calendar-Day Next-Day Forecaster (Zero Same-Day Pollutant Leakage)
    f_train, f_test, calendar_df = build_calendar_lag_dataset(cleaned_full, city_cutoffs)
    forecaster = XGBRegressor(
        n_estimators=400,
        max_depth=6,
        learning_rate=0.05,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=-1,
    )
    print(f"Training Calendar-Lag Forecaster (XGBoost) on {len(f_train)} rows (test={len(f_test)})...")
    forecaster.fit(f_train[FORECASTER_FEATURES], f_train["AQI"])
    f_preds = np.clip(forecaster.predict(f_test[FORECASTER_FEATURES]), 0, None)
    f_metrics = compute_regression_metrics(f_test["AQI"].to_numpy(), f_preds)
    persistence_metrics = compute_regression_metrics(
        f_test["AQI"].to_numpy(), f_test["aqi_lag_1"].to_numpy()
    )
    print(f"  Forecaster (Day+1): RMSE={f_metrics['rmse']} MAE={f_metrics['mae']} R2={f_metrics['r2']}")
    print(f"  Persistence Baseline: RMSE={persistence_metrics['rmse']} MAE={persistence_metrics['mae']} R2={persistence_metrics['r2']}")

    horizon_eval = evaluate_5day_horizons(forecaster, calendar_df, city_cutoffs)
    for h_item in horizon_eval["horizons"]:
        print(
            f"  Horizon Day {h_item['horizon_day']} (n={h_item['samples']}): "
            f"XGB RMSE={h_item['forecaster']['rmse']} vs Persist RMSE={h_item['persistence']['rmse']}"
        )

    joblib.dump(forecaster, ARTIFACTS_DIR / "forecaster_xgb.joblib")

    # 5. Leave-One-City-Out (LOCO) Unseen-City Validation
    print("Running 26-city Leave-One-City-Out (LOCO) unseen-city validation...")
    loco_eval = run_leave_one_city_out(base_df)
    print(
        f"  LOCO Pooled RMSE={loco_eval['overall_pooled']['rmse']} R2={loco_eval['overall_pooled']['r2']} "
        f"| Mean City RMSE={loco_eval['mean_city_rmse']} Median City RMSE={loco_eval['median_city_rmse']}"
    )

    # Save model_metrics.json
    model_metrics_payload = {
        "best_model": best_model_key,
        "production_model": "lightgbm",
        "production_selection": {
            "benchmark_best": best_model_key,
            "production_model": "lightgbm",
            "latency_comparison": latency_cmp,
            "rationale": (
                "LightGBM is retained in production because its accuracy is virtually identical to "
                "Random Forest while delivering substantially faster single-row SHAP TreeExplainer "
                "latency and a smaller serialized artifact footprint for real-time interactive sliders."
            ),
        },
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "features": ESTIMATOR_FEATURES,
        "models": model_results,
        "forecaster": {
            "name": "XGBoost Next-Day Forecaster (Calendar-Day Lags)",
            "features": FORECASTER_FEATURES,
            "train_rows": int(len(f_train)),
            "test_rows": int(len(f_test)),
            **f_metrics,
            "persistence_baseline": persistence_metrics,
        },
        "forecaster_horizon_eval": horizon_eval,
        "unseen_city_validation": loco_eval,
    }
    (ARTIFACTS_DIR / "model_metrics.json").write_text(
        json.dumps(model_metrics_payload, indent=2), encoding="utf-8"
    )

    # Build eda_hygiene.json
    corr_cols = POLLUTANT_COLS + ["AQI"] + WEATHER_COLS
    corr_df = cleaned_full[corr_cols].corr().round(3)

    lockdown_df = cleaned_full[
        cleaned_full["Date"].dt.month.isin([3, 4, 5])
        & cleaned_full["Date"].dt.year.isin([2019, 2020])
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

    historical_cities = sorted(cleaned_full["City"].unique())
    city_seasonal_profiles: dict[str, list[dict]] = {}
    for city in historical_cities:
        c_df = train_df[train_df["City"] == city]
        global_city_avg = float(c_df["AQI"].mean())
        monthly = c_df.groupby("month")["AQI"].mean().to_dict()
        city_seasonal_profiles[city] = [
            {"month": m, "avg_aqi": round(float(monthly.get(m, global_city_avg)), 1)}
            for m in range(1, 13)
        ]

    bhub_lat, bhub_lon = CITY_COORDS["Bhubaneswar"]
    city_seasonal_profiles["Bhubaneswar"] = compute_idw_profile(
        bhub_lat, bhub_lon, city_seasonal_profiles, historical_cities, k=3
    )

    rmse_gain = round(raw_metrics["rmse"] - lgbm_metrics["rmse"], 3)
    rmse_gain_pct = round(
        (rmse_gain / raw_metrics["rmse"] * 100.0) if raw_metrics["rmse"] else 0.0, 2
    )

    eda_hygiene_payload = {
        "dataset_coverage": "2015-01-01 to 2020-07-01 (26 CPCB cities)",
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

    # Build presets.json (distinguishing historical training hubs vs additional Bhubaneswar reference pin)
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
        "historical_training_hub_count": len(historical_cities),
        "hubs": hubs,
        "simulator_presets": simulator_presets,
    }
    (ARTIFACTS_DIR / "presets.json").write_text(
        json.dumps(presets_payload, indent=2), encoding="utf-8"
    )

    sample_idx = np.linspace(0, len(test_df) - 1, 50, dtype=int)
    sample_cols = ["City", "Date"] + ESTIMATOR_FEATURES + ["AQI"]
    sample_df = test_df.iloc[sample_idx][sample_cols].copy()
    sample_df["Date"] = pd.to_datetime(sample_df["Date"]).dt.strftime("%Y-%m-%d")
    for col in POLLUTANT_COLS + WEATHER_COLS + ["AQI"]:
        sample_df[col] = sample_df[col].round(2)
    sample_df.to_csv(ARTIFACTS_DIR / "sample_test.csv", index=False)

    print("All leakage-free ML artifacts successfully exported to", ARTIFACTS_DIR)


if __name__ == "__main__":
    main()
