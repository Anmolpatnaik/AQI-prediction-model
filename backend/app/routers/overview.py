"""Tab 1 Overview router: Live 26+ CPCB hub markers + Universal any-coordinate predictor."""

from __future__ import annotations

from fastapi import APIRouter, Query, Request

from app.schemas import HubSummary, LocationOverviewResponse
from app.services.cpcb import classify_cpcb_aqi, compute_dominant_pollutant
from app.services.spatial_service import resolve_spatial_profile

router = APIRouter(prefix="/api/overview", tags=["overview"])


@router.get("/live", response_model=list[HubSummary])
async def get_live_hubs(request: Request) -> list[HubSummary]:
    ml_service = request.app.state.ml_service
    weather_service = request.app.state.weather_service

    hubs = ml_service.presets["hubs"]
    seasonal_profiles = ml_service.eda_hygiene["city_seasonal_profiles"]
    observations = await weather_service.get_batched_hub_observations(
        hubs, seasonal_profiles
    )

    feature_rows = [
        ml_service._build_feature_row(
            obs["pollutants"], obs["weather"], obs["month"], obs["day_of_week"]
        )
        for obs in observations
    ]
    predicted_aqis = ml_service.predict_batch_rows(feature_rows)

    summaries: list[HubSummary] = []
    for obs, pred_aqi in zip(observations, predicted_aqis):
        aqi_val = round(float(pred_aqi), 1)
        band = classify_cpcb_aqi(aqi_val)
        dom = compute_dominant_pollutant(obs["pollutants"])
        summaries.append(
            HubSummary(
                city=obs["city"],
                lat=obs["lat"],
                lon=obs["lon"],
                is_default=obs["is_default"],
                is_historical_hub=obs["is_historical_hub"],
                current_aqi=aqi_val,
                cpcb_category=band.category,
                color=band.color,
                dominant_pollutant=dom,
                pollutants=obs["pollutants"],
                weather=obs["weather"],
                data_source=obs["data_source"],
                is_live_atmospheric=obs["is_live_atmospheric"],
                is_historical_station=False,
                provenance_note=obs["provenance_note"],
                updated_at=obs["updated_at"],
            )
        )
    return summaries


@router.get("/location", response_model=LocationOverviewResponse)
async def get_location_overview(
    request: Request,
    lat: float = Query(..., ge=5.0, le=38.5),
    lon: float = Query(..., ge=67.0, le=98.0),
    name: str | None = Query(default=None),
    district: str | None = Query(default=None),
    state: str | None = Query(default=None),
) -> LocationOverviewResponse:
    ml_service = request.app.state.ml_service
    weather_service = request.app.state.weather_service

    hubs = ml_service.presets["hubs"]
    historical_hub_names = {
        h["city"] for h in hubs if h.get("is_historical_hub", True)
    }
    seasonal_profiles = ml_service.eda_hygiene["city_seasonal_profiles"]

    coverage_mode, nearest_city, distance_km, seasonal_profile = resolve_spatial_profile(
        lat, lon, hubs, seasonal_profiles
    )
    is_historical_training_hub = (
        coverage_mode == "monitored_hub" and nearest_city in historical_hub_names
    )

    fallback_aqi = float(seasonal_profile[0]["avg_aqi"]) if seasonal_profile else 95.0
    feed = await weather_service.get_location_feed(lat, lon, fallback_aqi=fallback_aqi)

    current_aqi = ml_service.predict_single_aqi(
        feed["current_pollutants"],
        feed["current_weather"],
        feed["month"],
        feed["day_of_week"],
    )
    band = classify_cpcb_aqi(current_aqi)
    dom = compute_dominant_pollutant(feed["current_pollutants"])

    today_daily_aqi, forecast_5d = ml_service.build_5day_forecast(
        feed["past_7d_daily_df"],
        feed["today_daily_df"],
        feed["forecast_5d_weather_df"],
        fallback_today_aqi=current_aqi,
    )

    coverage_label = (
        f"Historical Training Hub · {nearest_city}"
        if is_historical_training_hub
        else f"Atmospheric Grid Estimate — Unseen Training Location ({distance_km} km from {nearest_city})"
    )
    lag_seed_provenance = (
        f"Tomorrow's aqi_lag_1 uses today's forecast-assisted 24h CAMS/Weather daily estimate "
        f"({today_daily_aqi} AQI); prior lags use completed daily averages (< {feed['today_date']})."
        if feed["is_live_atmospheric"]
        else f"Offline historical fallback daily baseline ({today_daily_aqi} AQI) used for daily lags."
    )

    resolved_name = (name or "").strip()
    if not resolved_name:
        if distance_km <= 10.0 and is_historical_training_hub:
            resolved_name = nearest_city
        elif distance_km <= 10.0:
            resolved_name = nearest_city
        else:
            resolved_name = f"Locality ({lat:.2f}°N, {lon:.2f}°E)"

    return LocationOverviewResponse(
        location={
            "name": resolved_name,
            "district": district,
            "state": state,
            "lat": round(lat, 4),
            "lon": round(lon, 4),
        },
        coverage_mode=coverage_mode,
        coverage_label=coverage_label,
        is_historical_training_hub=is_historical_training_hub,
        nearest_cpcb_city=nearest_city,
        distance_km=distance_km,
        data_source=feed["data_source"],
        is_live_atmospheric=feed["is_live_atmospheric"],
        is_historical_station=False,
        provenance_note=feed["provenance_note"],
        today_estimate_date=feed["today_date"],
        today_daily_estimate_aqi=today_daily_aqi,
        lag_seed_provenance=lag_seed_provenance,
        updated_at=feed["updated_at"],
        current={
            "aqi": current_aqi,
            "cpcb_category": band.category,
            "color": band.color,
            "advisory": band.advisory,
            "dominant_pollutant": dom,
            "pollutants": feed["current_pollutants"],
            "weather": feed["current_weather"],
        },
        forecast_5d=forecast_5d,
        monthly_seasonal_profile=seasonal_profile,
    )
