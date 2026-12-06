"""Pydantic v2 request and response contracts for AirPulse India API."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


class LocationSearchItem(BaseModel):
    name: str
    district: str | None = None
    state: str | None = None
    lat: float
    lon: float
    elevation: float | None = None
    postcode: str | None = None


class PollutantsSnapshot(BaseModel):
    pm25: float
    pm10: float
    no2: float
    so2: float
    co: float
    o3: float


class WeatherSnapshot(BaseModel):
    temp_c: float
    humidity_pct: float
    wind_speed_kmh: float
    pressure_hpa: float
    precip_mm: float


class HubSummary(BaseModel):
    city: str
    lat: float
    lon: float
    is_default: bool = False
    is_historical_hub: bool = True
    current_aqi: float
    cpcb_category: str
    color: str
    dominant_pollutant: str
    pollutants: PollutantsSnapshot
    weather: WeatherSnapshot
    data_source: Literal["cams_atmospheric_estimate", "historical_fallback"]
    is_live_atmospheric: bool
    is_historical_station: bool = False
    provenance_note: str
    updated_at: str


class ForecastDay(BaseModel):
    date: str
    predicted_aqi: float
    cpcb_category: str
    color: str
    temp_c: float
    humidity_pct: float
    wind_speed_kmh: float
    precip_mm: float


class SeasonalMonthPoint(BaseModel):
    month: int
    avg_aqi: float


class LocationMeta(BaseModel):
    name: str
    district: str | None = None
    state: str | None = None
    lat: float
    lon: float


class CurrentLocationConditions(BaseModel):
    aqi: float
    cpcb_category: str
    color: str
    advisory: str
    dominant_pollutant: str
    pollutants: PollutantsSnapshot
    weather: WeatherSnapshot


class LocationOverviewResponse(BaseModel):
    location: LocationMeta
    coverage_mode: Literal["monitored_hub", "rural_grid"]
    coverage_label: str
    is_historical_training_hub: bool
    nearest_cpcb_city: str
    distance_km: float
    data_source: Literal["cams_atmospheric_estimate", "historical_fallback"]
    is_live_atmospheric: bool
    is_historical_station: bool = False
    provenance_note: str
    today_estimate_date: str
    today_daily_estimate_aqi: float
    lag_seed_provenance: str
    updated_at: str
    current: CurrentLocationConditions
    forecast_5d: list[ForecastDay]
    monthly_seasonal_profile: list[SeasonalMonthPoint]


class SimulateRequest(BaseModel):
    pm25: float = Field(..., ge=0.0, le=1000.0)
    pm10: float = Field(..., ge=0.0, le=1500.0)
    no2: float = Field(..., ge=0.0, le=500.0)
    so2: float = Field(..., ge=0.0, le=500.0)
    co: float = Field(..., ge=0.0, le=100.0)
    o3: float = Field(..., ge=0.0, le=500.0)
    temp_c: float = Field(..., ge=-15.0, le=55.0)
    humidity_pct: float = Field(..., ge=0.0, le=100.0)
    wind_speed_kmh: float = Field(..., ge=0.0, le=150.0)
    pressure_hpa: float = Field(..., ge=900.0, le=1060.0)
    precip_mm: float = Field(..., ge=0.0, le=500.0)
    month: int = Field(..., ge=1, le=12)
    day_of_week: int = Field(..., ge=0, le=6)


class ShapContribution(BaseModel):
    feature: str
    label: str
    value: float
    shap_value: float


class SimulateResponse(BaseModel):
    predicted_aqi: float
    cpcb_category: str
    color: str
    advisory: str
    dominant_driver: str
    shap_base_value: float
    shap_contributions: list[ShapContribution]


class EvaluationMetrics(BaseModel):
    mae: float
    mse: float
    rmse: float
    r2: float


class BatchPredictResponse(BaseModel):
    row_count: int
    latency_ms: float
    evaluation_metrics: EvaluationMetrics | None = None
    preview_rows: list[dict[str, Any]]
    csv_base64: str
