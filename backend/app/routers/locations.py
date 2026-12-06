"""Universal India geocoding search router."""

from __future__ import annotations

from fastapi import APIRouter, Query, Request

from app.schemas import LocationSearchItem

router = APIRouter(prefix="/api/locations", tags=["locations"])


@router.get("/search", response_model=list[LocationSearchItem])
async def search_locations(
    request: Request,
    q: str = Query(..., min_length=1, max_length=100),
) -> list[LocationSearchItem]:
    ml_service = request.app.state.ml_service
    weather_service = request.app.state.weather_service
    hubs = ml_service.presets.get("hubs", [])
    items = await weather_service.search_locations(q, hubs)
    return [LocationSearchItem(**item) for item in items]
