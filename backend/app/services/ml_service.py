"""In-memory ML inference, SHAP TreeExplainer, 5-day recursive forecast, and CSV batch scorer."""

from __future__ import annotations

import base64
import io
import json
import math
import time
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import shap
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from app.schemas import SimulateRequest
from app.services.cpcb import classify_cpcb_aqi, compute_dominant_pollutant, compute_season

ESTIMATOR_FEATURES = [
    "PM2.5",
    "PM10",
    "NO2",
    "SO2",
    "CO",
    "O3",
    "temp_c",
    "humidity_pct",
    "wind_speed_kmh",
    "pressure_hpa",
    "precip_mm",
    "month",
    "day_of_week",
    "is_weekend",
    "season",
]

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
    "PM2.5": "PM2.5",
    "PM10": "PM10",
    "NO2": "NO2",
    "SO2": "SO2",
    "CO": "CO",
    "O3": "O3",
    "temp_c": "Temperature",
    "humidity_pct": "Humidity",
    "wind_speed_kmh": "Wind Speed",
    "pressure_hpa": "Pressure",
    "precip_mm": "Rainfall",
    "month": "Month",
    "day_of_week": "Day of Week",
    "is_weekend": "Weekend",
    "season": "Season",
}


class MLService:
    """Holds preloaded models, TreeExplainer, and static JSON artifacts in memory."""

    def __init__(self, artifacts_dir: Path) -> None:
        self.artifacts_dir = artifacts_dir
        self.estimator = joblib.load(artifacts_dir / "estimator_lgbm.joblib")
        self.forecaster = joblib.load(artifacts_dir / "forecaster_xgb.joblib")
        self.explainer = shap.TreeExplainer(self.estimator)

        self.model_metrics: dict[str, Any] = json.loads(
            (artifacts_dir / "model_metrics.json").read_text(encoding="utf-8")
        )
        self.eda_hygiene: dict[str, Any] = json.loads(
            (artifacts_dir / "eda_hygiene.json").read_text(encoding="utf-8")
        )
        self.presets: dict[str, Any] = json.loads(
            (artifacts_dir / "presets.json").read_text(encoding="utf-8")
        )
        self.sample_csv_path = artifacts_dir / "sample_test.csv"

    def _build_feature_row(
        self,
        pollutants: dict[str, float],
        weather: dict[str, float],
        month: int,
        day_of_week: int,
    ) -> dict[str, float]:
        is_weekend = 1 if day_of_week >= 5 else 0
        season = compute_season(month)
        return {
            "PM2.5": float(pollutants["pm25"]),
            "PM10": float(pollutants["pm10"]),
            "NO2": float(pollutants["no2"]),
            "SO2": float(pollutants["so2"]),
            "CO": float(pollutants["co"]),
            "O3": float(pollutants["o3"]),
            "temp_c": float(weather["temp_c"]),
            "humidity_pct": float(weather["humidity_pct"]),
            "wind_speed_kmh": float(weather["wind_speed_kmh"]),
            "pressure_hpa": float(weather["pressure_hpa"]),
            "precip_mm": float(weather["precip_mm"]),
            "month": int(month),
            "day_of_week": int(day_of_week),
            "is_weekend": int(is_weekend),
            "season": int(season),
        }

    def predict_batch_rows(self, rows: list[dict[str, Any]]) -> np.ndarray:
        df = pd.DataFrame(rows)[ESTIMATOR_FEATURES]
        preds = self.estimator.predict(df)
        return np.clip(np.asarray(preds, dtype=float), 0.0, None)

    def predict_single_aqi(
        self,
        pollutants: dict[str, float],
        weather: dict[str, float],
        month: int,
        day_of_week: int,
    ) -> float:
        row = self._build_feature_row(pollutants, weather, month, day_of_week)
        preds = self.predict_batch_rows([row])
        return round(float(preds[0]), 1)

    def predict_with_shap(self, payload: SimulateRequest) -> dict[str, Any]:
        pollutants = {
            "pm25": payload.pm25,
            "pm10": payload.pm10,
            "no2": payload.no2,
            "so2": payload.so2,
            "co": payload.co,
            "o3": payload.o3,
        }
        weather = {
            "temp_c": payload.temp_c,
            "humidity_pct": payload.humidity_pct,
            "wind_speed_kmh": payload.wind_speed_kmh,
            "pressure_hpa": payload.pressure_hpa,
            "precip_mm": payload.precip_mm,
        }
        row = self._build_feature_row(
            pollutants, weather, payload.month, payload.day_of_week
        )
        df = pd.DataFrame([row])[ESTIMATOR_FEATURES]

        predicted_aqi = round(float(max(0.0, self.estimator.predict(df)[0])), 1)
        shap_vals = np.asarray(self.explainer.shap_values(df))[0]
        expected_val = self.explainer.expected_value
        if isinstance(expected_val, (list, np.ndarray)):
            base_value = float(np.asarray(expected_val).ravel()[0])
        else:
            base_value = float(expected_val)

        contributions = []
        for feat, val, sv in zip(
            ESTIMATOR_FEATURES, df.iloc[0].to_list(), shap_vals.tolist()
        ):
            contributions.append(
                {
                    "feature": feat,
                    "label": FEATURE_LABELS.get(feat, feat),
                    "value": round(float(val), 3),
                    "shap_value": round(float(sv), 2),
                }
            )
        contributions.sort(key=lambda item: abs(item["shap_value"]), reverse=True)

        band = classify_cpcb_aqi(predicted_aqi)
        dominant_driver = contributions[0]["label"] if contributions else "PM2.5"

        return {
            "predicted_aqi": predicted_aqi,
            "cpcb_category": band.category,
            "color": band.color,
            "advisory": band.advisory,
            "dominant_driver": dominant_driver,
            "shap_base_value": round(base_value, 2),
            "shap_contributions": contributions,
        }

    def _estimate_daily_aqi_series(self, daily_df: pd.DataFrame) -> list[float]:
        if daily_df.empty:
            return []
        df = daily_df.sort_values("date").copy()
        dt = pd.to_datetime(df["date"])
        df["month"] = dt.dt.month.astype(int)
        df["day_of_week"] = dt.dt.day_of_week.astype(int)
        df["is_weekend"] = (df["day_of_week"] >= 5).astype(int)
        df["season"] = df["month"].map(compute_season).astype(int)
        preds = np.clip(self.estimator.predict(df[ESTIMATOR_FEATURES]), 0.0, None)
        return [float(x) for x in preds]

    def build_5day_forecast(
        self,
        past_7d_daily_df: pd.DataFrame,
        today_daily_df: pd.DataFrame,
        forecast_5d_weather_df: pd.DataFrame,
        fallback_today_aqi: float | None = None,
    ) -> tuple[float, list[dict[str, Any]]]:
        """
        Maintain strict 24h daily granularity across all lag & rolling features:
        - Completed past days (< today): estimated from CAMS past daily means.
        - Today (== today): full-day 24h modeled estimate from CAMS/Weather forecast run
          available at the current prediction timestamp (never mixed with single-hour AQI).
        - Next 5 calendar days (> today): predicted recursively via forecaster_xgb.
        """
        completed_history = self._estimate_daily_aqi_series(past_7d_daily_df)
        today_daily_list = self._estimate_daily_aqi_series(today_daily_df)

        if today_daily_list:
            today_daily_aqi = round(today_daily_list[-1], 1)
        elif fallback_today_aqi is not None:
            today_daily_aqi = round(float(fallback_today_aqi), 1)
        elif completed_history:
            today_daily_aqi = round(completed_history[-1], 1)
        else:
            today_daily_aqi = 85.0

        history = completed_history + [float(today_daily_aqi)]
        while len(history) < 7:
            history.insert(0, history[0])

        forecast_items: list[dict[str, Any]] = []
        for _, row in forecast_5d_weather_df.sort_values("date").head(5).iterrows():
            dt = pd.Timestamp(row["date"])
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
                "temp_c": float(row["temp_c"]),
                "humidity_pct": float(row["humidity_pct"]),
                "wind_speed_kmh": float(row["wind_speed_kmh"]),
                "pressure_hpa": float(row["pressure_hpa"]),
                "precip_mm": float(row["precip_mm"]),
                "month": month,
                "day_of_week": dow,
                "season": season,
            }
            X_day = pd.DataFrame([f_row])[FORECASTER_FEATURES]
            pred_aqi = round(float(max(0.0, self.forecaster.predict(X_day)[0])), 1)
            history.append(pred_aqi)

            band = classify_cpcb_aqi(pred_aqi)
            forecast_items.append(
                {
                    "date": dt.strftime("%Y-%m-%d"),
                    "predicted_aqi": pred_aqi,
                    "cpcb_category": band.category,
                    "color": band.color,
                    "temp_c": round(float(row["temp_c"]), 1),
                    "humidity_pct": round(float(row["humidity_pct"]), 1),
                    "wind_speed_kmh": round(float(row["wind_speed_kmh"]), 1),
                    "precip_mm": round(float(row["precip_mm"]), 1),
                }
            )

        return today_daily_aqi, forecast_items

    def batch_predict_csv(self, df: pd.DataFrame) -> dict[str, Any]:
        missing_cols = [col for col in ESTIMATOR_FEATURES if col not in df.columns]
        if missing_cols:
            raise ValueError(
                f"Missing required feature columns: {', '.join(missing_cols)}"
            )
        if len(df) > 10_000:
            raise ValueError("CSV exceeds maximum limit of 10,000 rows.")
        if df.empty:
            raise ValueError("Uploaded CSV contains no data rows.")

        work_df = df.copy()
        for col in ESTIMATOR_FEATURES:
            work_df[col] = pd.to_numeric(work_df[col], errors="coerce")
        if work_df[ESTIMATOR_FEATURES].isna().any().any():
            work_df[ESTIMATOR_FEATURES] = work_df[ESTIMATOR_FEATURES].fillna(
                work_df[ESTIMATOR_FEATURES].median(numeric_only=True)
            ).fillna(0.0)

        t0 = time.perf_counter()
        preds = np.clip(
            self.estimator.predict(work_df[ESTIMATOR_FEATURES]), 0.0, None
        )
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        work_df["predicted_aqi"] = np.round(preds, 1)
        work_df["cpcb_category"] = [
            classify_cpcb_aqi(v).category for v in work_df["predicted_aqi"]
        ]

        evaluation_metrics = None
        if "AQI" in work_df.columns:
            actual_series = pd.to_numeric(work_df["AQI"], errors="coerce")
            valid_mask = actual_series.notna()
            if valid_mask.sum() >= 2:
                y_true = actual_series[valid_mask].to_numpy(dtype=float)
                y_pred = work_df.loc[valid_mask, "predicted_aqi"].to_numpy(dtype=float)
                mse = float(mean_squared_error(y_true, y_pred))
                evaluation_metrics = {
                    "mae": round(float(mean_absolute_error(y_true, y_pred)), 3),
                    "mse": round(mse, 3),
                    "rmse": round(math.sqrt(mse), 3),
                    "r2": round(float(r2_score(y_true, y_pred)), 4),
                }

        csv_buf = io.StringIO()
        work_df.to_csv(csv_buf, index=False)
        csv_b64 = base64.b64encode(csv_buf.getvalue().encode("utf-8")).decode("ascii")

        preview_df = work_df.head(50).replace({np.nan: None})
        return {
            "row_count": int(len(work_df)),
            "latency_ms": latency_ms,
            "evaluation_metrics": evaluation_metrics,
            "preview_rows": preview_df.to_dict(orient="records"),
            "csv_base64": csv_b64,
        }
