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
                current_aqi=aqi_val,
                cpcb_category=band.category,
                color=band.color,
                dominant_pollutant=dom,
                pollutants=obs["pollutants"],
                weather=obs["weather"],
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
    seasonal_profiles = ml_service.eda_hygiene["city_seasonal_profiles"]

    coverage_mode, nearest_city, distance_km, seasonal_profile = resolve_spatial_profile(
        lat, lon, hubs, seasonal_profiles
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

    forecast_5d = ml_service.build_5day_forecast(
        feed["past_7d_daily_df"], feed["forecast_5d_weather_df"]
    )

    resolved_name = (name or "").strip()
    if not resolved_name:
        if distance_km <= 10.0:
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
        nearest_cpcb_city=nearest_city,
        distance_km=distance_km,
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
