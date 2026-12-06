"""Spatial resolution: Haversine distance & 3-nearest-hub IDW seasonal fallback."""

from __future__ import annotations

import math
from typing import Literal


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius_km = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * radius_km * math.asin(math.sqrt(a))


def resolve_spatial_profile(
    lat: float,
    lon: float,
    hubs: list[dict],
    city_seasonal_profiles: dict[str, list[dict]],
) -> tuple[Literal["monitored_hub", "rural_grid"], str, float, list[dict]]:
    """Determine coverage mode, nearest hub, distance_km, and 12-month seasonal profile."""
    all_dists: list[tuple[float, dict]] = []
    historical_dists: list[tuple[float, dict]] = []

    for hub in hubs:
        d = haversine_km(lat, lon, float(hub["lat"]), float(hub["lon"]))
        all_dists.append((d, hub))
        if hub.get("is_historical_hub", True):
            historical_dists.append((d, hub))

    all_dists.sort(key=lambda item: item[0])
    historical_dists.sort(key=lambda item: item[0])

    nearest_dist, nearest_hub = all_dists[0]
    nearest_city = str(nearest_hub["city"])
    rounded_dist = round(float(nearest_dist), 1)

    if nearest_dist <= 25.0:
        profile = city_seasonal_profiles.get(nearest_city)
        if profile:
            return "monitored_hub", nearest_city, rounded_dist, profile

    # Rural / district coordinate > 25 km: 3-nearest historical hubs IDW (w_i = 1 / d_i^2)
    k_nearest = historical_dists[:3] if historical_dists else all_dists[:3]
    weights = [1.0 / (max(d, 1.0) ** 2) for d, _ in k_nearest]
    weight_sum = sum(weights) or 1.0

    idw_profile: list[dict] = []
    for m_idx in range(12):
        weighted_aqi = 0.0
        for idx, (_, hub) in enumerate(k_nearest):
            hub_profile = city_seasonal_profiles.get(hub["city"], [])
            month_val = float(hub_profile[m_idx]["avg_aqi"]) if len(hub_profile) == 12 else 100.0
            weighted_aqi += weights[idx] * month_val
        idw_profile.append(
            {
                "month": m_idx + 1,
                "avg_aqi": round(weighted_aqi / weight_sum, 1),
            }
        )

    return "rural_grid", nearest_city, rounded_dist, idw_profile
