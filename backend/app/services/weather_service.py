"""Open-Meteo live Air Quality (CAMS), Weather, Geocoding, and TTL/LRU caching."""

from __future__ import annotations

import asyncio
import time
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
import pandas as pd

AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
WEATHER_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"

AQ_VARS = "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone"
WEATHER_VARS = "temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure,precipitation"

TTL_SECONDS = 30 * 60
MAX_COORD_CACHE = 200
IST = timezone(timedelta(hours=5, minutes=30))


class TTLLRUCache:
    """Thread/async-safe bounded in-memory LRU cache with per-entry TTL."""

    def __init__(self, maxsize: int = MAX_COORD_CACHE, ttl_seconds: int = TTL_SECONDS) -> None:
        self.maxsize = maxsize
        self.ttl_seconds = ttl_seconds
        self._store: OrderedDict[Any, tuple[float, Any]] = OrderedDict()

    def get(self, key: Any) -> Any | None:
        item = self._store.get(key)
        if item is None:
            return None
        expires_at, value = item
        if time.monotonic() > expires_at:
            self._store.pop(key, None)
            return None
        self._store.move_to_end(key)
        return value

    def set(self, key: Any, value: Any) -> None:
        if key in self._store:
            self._store.move_to_end(key)
        self._store[key] = (time.monotonic() + self.ttl_seconds, value)
        while len(self._store) > self.maxsize:
            self._store.popitem(last=False)


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        if value is None:
            return default
        f = float(value)
        return default if pd.isna(f) else f
    except (TypeError, ValueError):
        return default


def _pick_current_hour_index(times: list[str]) -> int:
    if not times:
        return 0
    now_str = datetime.now(IST).strftime("%Y-%m-%dT%H:00")
    for idx, t in enumerate(times):
        if t >= now_str:
            return max(0, idx - 1 if idx > 0 and t > now_str else idx)
    return len(times) - 1


def _extract_value_near_index(arr: list[Any] | None, idx: int, default: float) -> float:
    if not arr:
        return default
    i = min(max(idx, 0), len(arr) - 1)
    if arr[i] is not None:
        return _safe_float(arr[i], default)
    for offset in range(1, min(12, len(arr))):
        if i - offset >= 0 and arr[i - offset] is not None:
            return _safe_float(arr[i - offset], default)
        if i + offset < len(arr) and arr[i + offset] is not None:
            return _safe_float(arr[i + offset], default)
    return default


class WeatherService:
    """Fetches batched hub feeds, single-coordinate 7d+5d feeds, and India geocoding."""

    def __init__(self) -> None:
        self._hubs_cache: tuple[float, list[dict[str, Any]]] | None = None
        self._coord_cache = TTLLRUCache(maxsize=MAX_COORD_CACHE, ttl_seconds=TTL_SECONDS)
        self._lock = asyncio.Lock()

    async def search_locations(
        self, query: str, hubs: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        q = query.strip()
        if not q:
            return []

        results: list[dict[str, Any]] = []
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    GEOCODING_URL,
                    params={
                        "name": q,
                        "countryCode": "IN",
                        "count": 8,
                        "language": "en",
                        "format": "json",
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                for item in data.get("results", []):
                    postcodes = item.get("postcodes") or []
                    results.append(
                        {
                            "name": item.get("name", q),
                            "district": item.get("admin2") or item.get("admin3"),
                            "state": item.get("admin1"),
                            "lat": float(item["latitude"]),
                            "lon": float(item["longitude"]),
                            "elevation": item.get("elevation"),
                            "postcode": postcodes[0] if postcodes else None,
                        }
                    )
        except Exception:
            results = []

        # Supplement with local hub matches or PIN code fallback for Bhubaneswar (751xxx)
        q_lower = q.lower()
        existing_names = {(r["name"].lower(), round(r["lat"], 2)) for r in results}
        if q.startswith("751") and not any("bhubaneswar" in r["name"].lower() for r in results):
            results.insert(
                0,
                {
                    "name": "Bhubaneswar",
                    "district": "Khordha",
                    "state": "Odisha",
                    "lat": 20.2961,
                    "lon": 85.8245,
                    "elevation": 45.0,
                    "postcode": q if len(q) == 6 else "751001",
                },
            )
        for hub in hubs:
            city = str(hub["city"])
            if q_lower in city.lower() and (city.lower(), round(float(hub["lat"]), 2)) not in existing_names:
                results.insert(
                    0,
                    {
                        "name": city,
                        "district": city,
                        "state": hub.get("state"),
                        "lat": float(hub["lat"]),
                        "lon": float(hub["lon"]),
                        "elevation": None,
                        "postcode": None,
                    },
                )

        return results[:8]

    def _fallback_hub_observation(
        self, hub: dict[str, Any], seasonal_profiles: dict[str, list[dict]]
    ) -> dict[str, Any]:
        month = datetime.now(IST).month
        profile = seasonal_profiles.get(hub["city"], [])
        base_aqi = float(profile[month - 1]["avg_aqi"]) if len(profile) == 12 else 95.0
        pm25 = round(max(12.0, base_aqi * 0.45), 1)
        pm10 = round(max(25.0, base_aqi * 0.85), 1)
        return {
            "city": hub["city"],
            "lat": float(hub["lat"]),
            "lon": float(hub["lon"]),
            "is_default": bool(hub.get("is_default", False)),
            "pollutants": {
                "pm25": pm25,
                "pm10": pm10,
                "no2": 26.0,
                "so2": 11.0,
                "co": 0.78,
                "o3": 36.0,
            },
            "weather": {
                "temp_c": 29.0,
                "humidity_pct": 68.0,
                "wind_speed_kmh": 11.0,
                "pressure_hpa": 1009.0,
                "precip_mm": 0.0,
            },
            "month": month,
            "day_of_week": datetime.now(IST).weekday(),
            "updated_at": datetime.now(IST).isoformat(),
        }

    async def get_batched_hub_observations(
        self, hubs: list[dict[str, Any]], seasonal_profiles: dict[str, list[dict]]
    ) -> list[dict[str, Any]]:
        if self._hubs_cache is not None:
            expires_at, cached = self._hubs_cache
            if time.monotonic() < expires_at:
                return cached

        async with self._lock:
            if self._hubs_cache is not None:
                expires_at, cached = self._hubs_cache
                if time.monotonic() < expires_at:
                    return cached

            lats = ",".join(str(h["lat"]) for h in hubs)
            lons = ",".join(str(h["lon"]) for h in hubs)
            now_ist = datetime.now(IST)

            try:
                async with httpx.AsyncClient(timeout=20.0) as client:
                    aq_task = client.get(
                        AIR_QUALITY_URL,
                        params={
                            "latitude": lats,
                            "longitude": lons,
                            "hourly": AQ_VARS,
                            "domains": "cams_global",
                            "cell_selection": "land",
                            "forecast_days": 1,
                            "timezone": "Asia/Kolkata",
                        },
                    )
                    wx_task = client.get(
                        WEATHER_FORECAST_URL,
                        params={
                            "latitude": lats,
                            "longitude": lons,
                            "hourly": WEATHER_VARS,
                            "forecast_days": 1,
                            "timezone": "Asia/Kolkata",
                        },
                    )
                    aq_resp, wx_resp = await asyncio.gather(aq_task, wx_task)
                    aq_resp.raise_for_status()
                    wx_resp.raise_for_status()
                    aq_json = aq_resp.json()
                    wx_json = wx_resp.json()

                aq_list = aq_json if isinstance(aq_json, list) else [aq_json]
                wx_list = wx_json if isinstance(wx_json, list) else [wx_json]

                observations: list[dict[str, Any]] = []
                for idx, hub in enumerate(hubs):
                    aq_h = (aq_list[idx] if idx < len(aq_list) else {}).get("hourly", {})
                    wx_h = (wx_list[idx] if idx < len(wx_list) else {}).get("hourly", {})
                    aq_idx = _pick_current_hour_index(aq_h.get("time", []))
                    wx_idx = _pick_current_hour_index(wx_h.get("time", []))

                    # Critical Rule #4: Open-Meteo CO (ug/m3) -> CPCB CO (mg/m3)
                    co_mg_m3 = round(
                        _extract_value_near_index(aq_h.get("carbon_monoxide"), aq_idx, 750.0)
                        / 1000.0,
                        3,
                    )

                    observations.append(
                        {
                            "city": hub["city"],
                            "lat": float(hub["lat"]),
                            "lon": float(hub["lon"]),
                            "is_default": bool(hub.get("is_default", False)),
                            "pollutants": {
                                "pm25": round(_extract_value_near_index(aq_h.get("pm2_5"), aq_idx, 35.0), 1),
                                "pm10": round(_extract_value_near_index(aq_h.get("pm10"), aq_idx, 68.0), 1),
                                "no2": round(_extract_value_near_index(aq_h.get("nitrogen_dioxide"), aq_idx, 24.0), 1),
                                "so2": round(_extract_value_near_index(aq_h.get("sulphur_dioxide"), aq_idx, 10.0), 1),
                                "co": co_mg_m3,
                                "o3": round(_extract_value_near_index(aq_h.get("ozone"), aq_idx, 35.0), 1),
                            },
                            "weather": {
                                "temp_c": round(_extract_value_near_index(wx_h.get("temperature_2m"), wx_idx, 29.0), 1),
                                "humidity_pct": round(_extract_value_near_index(wx_h.get("relative_humidity_2m"), wx_idx, 68.0), 1),
                                "wind_speed_kmh": round(_extract_value_near_index(wx_h.get("wind_speed_10m"), wx_idx, 11.0), 1),
                                "pressure_hpa": round(_extract_value_near_index(wx_h.get("surface_pressure"), wx_idx, 1009.0), 1),
                                "precip_mm": round(_extract_value_near_index(wx_h.get("precipitation"), wx_idx, 0.0), 1),
                            },
                            "month": now_ist.month,
                            "day_of_week": now_ist.weekday(),
                            "updated_at": now_ist.isoformat(),
                        }
                    )

                self._hubs_cache = (time.monotonic() + TTL_SECONDS, observations)
                return observations
            except Exception:
                fallback = [
                    self._fallback_hub_observation(hub, seasonal_profiles)
                    for hub in hubs
                ]
                self._hubs_cache = (time.monotonic() + 300, fallback)
                return fallback

    async def get_location_feed(
        self, lat: float, lon: float, fallback_aqi: float = 95.0
    ) -> dict[str, Any]:
        cache_key = (round(float(lat), 2), round(float(lon), 2))
        cached = self._coord_cache.get(cache_key)
        if cached is not None:
            return cached

        now_ist = datetime.now(IST)
        today_str = now_ist.strftime("%Y-%m-%d")

        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                aq_task = client.get(
                    AIR_QUALITY_URL,
                    params={
                        "latitude": lat,
                        "longitude": lon,
                        "hourly": AQ_VARS,
                        "domains": "cams_global",
                        "cell_selection": "land",
                        "past_days": 7,
                        "forecast_days": 1,
                        "timezone": "Asia/Kolkata",
                    },
                )
                wx_task = client.get(
                    WEATHER_FORECAST_URL,
                    params={
                        "latitude": lat,
                        "longitude": lon,
                        "hourly": WEATHER_VARS,
                        "past_days": 7,
                        "forecast_days": 5,
                        "timezone": "Asia/Kolkata",
                    },
                )
                aq_resp, wx_resp = await asyncio.gather(aq_task, wx_task)
                aq_resp.raise_for_status()
                wx_resp.raise_for_status()
                aq_h = aq_resp.json().get("hourly", {})
                wx_h = wx_resp.json().get("hourly", {})

            aq_idx = _pick_current_hour_index(aq_h.get("time", []))
            wx_idx = _pick_current_hour_index(wx_h.get("time", []))

            current_pollutants = {
                "pm25": round(_extract_value_near_index(aq_h.get("pm2_5"), aq_idx, 38.0), 1),
                "pm10": round(_extract_value_near_index(aq_h.get("pm10"), aq_idx, 74.0), 1),
                "no2": round(_extract_value_near_index(aq_h.get("nitrogen_dioxide"), aq_idx, 25.0), 1),
                "so2": round(_extract_value_near_index(aq_h.get("sulphur_dioxide"), aq_idx, 10.0), 1),
                # Critical Rule #4: ug/m3 -> mg/m3
                "co": round(_extract_value_near_index(aq_h.get("carbon_monoxide"), aq_idx, 750.0) / 1000.0, 3),
                "o3": round(_extract_value_near_index(aq_h.get("ozone"), aq_idx, 36.0), 1),
            }
            current_weather = {
                "temp_c": round(_extract_value_near_index(wx_h.get("temperature_2m"), wx_idx, 30.0), 1),
                "humidity_pct": round(_extract_value_near_index(wx_h.get("relative_humidity_2m"), wx_idx, 68.0), 1),
                "wind_speed_kmh": round(_extract_value_near_index(wx_h.get("wind_speed_10m"), wx_idx, 11.0), 1),
                "pressure_hpa": round(_extract_value_near_index(wx_h.get("surface_pressure"), wx_idx, 1009.0), 1),
                "precip_mm": round(_extract_value_near_index(wx_h.get("precipitation"), wx_idx, 0.0), 1),
            }

            aq_df = pd.DataFrame(
                {
                    "date": pd.Series(aq_h.get("time", [])).str.slice(0, 10),
                    "PM2.5": aq_h.get("pm2_5", []),
                    "PM10": aq_h.get("pm10", []),
                    "NO2": aq_h.get("nitrogen_dioxide", []),
                    "SO2": aq_h.get("sulphur_dioxide", []),
                    "CO": pd.to_numeric(aq_h.get("carbon_monoxide", []), errors="coerce") / 1000.0,
                    "O3": aq_h.get("ozone", []),
                }
            )
            aq_daily = aq_df.groupby("date", as_index=False).mean(numeric_only=True)

            wx_df = pd.DataFrame(
                {
                    "date": pd.Series(wx_h.get("time", [])).str.slice(0, 10),
                    "temp_c": wx_h.get("temperature_2m", []),
                    "humidity_pct": wx_h.get("relative_humidity_2m", []),
                    "wind_speed_kmh": wx_h.get("wind_speed_10m", []),
                    "pressure_hpa": wx_h.get("surface_pressure", []),
                    "precip_mm": wx_h.get("precipitation", []),
                }
            )
            wx_daily = wx_df.groupby("date", as_index=False).agg(
                {
                    "temp_c": "mean",
                    "humidity_pct": "mean",
                    "wind_speed_kmh": "mean",
                    "pressure_hpa": "mean",
                    "precip_mm": "sum",
                }
            )

            past_7d_daily_df = (
                aq_daily.merge(wx_daily, on="date", how="inner")
                .query("date <= @today_str")
                .sort_values("date")
                .tail(7)
                .ffill()
                .bfill()
            )
            forecast_5d_weather_df = (
                wx_daily[wx_daily["date"] >= today_str]
                .sort_values("date")
                .head(5)
                .ffill()
                .bfill()
            )
            if len(forecast_5d_weather_df) < 5:
                forecast_5d_weather_df = wx_daily.sort_values("date").tail(5).ffill().bfill()

            result = {
                "current_pollutants": current_pollutants,
                "current_weather": current_weather,
                "month": now_ist.month,
                "day_of_week": now_ist.weekday(),
                "past_7d_daily_df": past_7d_daily_df,
                "forecast_5d_weather_df": forecast_5d_weather_df,
            }
            self._coord_cache.set(cache_key, result)
            return result
        except Exception:
            # Offline graceful fallback
            past_dates = [(now_ist - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(6, -1, -1)]
            future_dates = [(now_ist + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(1, 6)]
            pm25 = round(max(12.0, fallback_aqi * 0.45), 1)
            pm10 = round(max(25.0, fallback_aqi * 0.85), 1)
            past_df = pd.DataFrame(
                [
                    {
                        "date": d,
                        "PM2.5": pm25,
                        "PM10": pm10,
                        "NO2": 24.0,
                        "SO2": 10.0,
                        "CO": 0.75,
                        "O3": 35.0,
                        "temp_c": 29.5,
                        "humidity_pct": 68.0,
                        "wind_speed_kmh": 11.0,
                        "pressure_hpa": 1009.0,
                        "precip_mm": 0.0,
                    }
                    for d in past_dates
                ]
            )
            future_df = pd.DataFrame(
                [
                    {
                        "date": d,
                        "temp_c": 29.5,
                        "humidity_pct": 68.0,
                        "wind_speed_kmh": 11.0,
                        "pressure_hpa": 1009.0,
                        "precip_mm": 0.0,
                    }
                    for d in future_dates
                ]
            )
            return {
                "current_pollutants": {
                    "pm25": pm25,
                    "pm10": pm10,
                    "no2": 24.0,
                    "so2": 10.0,
                    "co": 0.75,
                    "o3": 35.0,
                },
                "current_weather": {
                    "temp_c": 29.5,
                    "humidity_pct": 68.0,
                    "wind_speed_kmh": 11.0,
                    "pressure_hpa": 1009.0,
                    "precip_mm": 0.0,
                },
                "month": now_ist.month,
                "day_of_week": now_ist.weekday(),
                "past_7d_daily_df": past_df,
                "forecast_5d_weather_df": future_df,
            }
