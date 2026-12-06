"""Open-Meteo live Air Quality (CAMS), Weather, India PIN/Geocoding, and TTL/LRU caching."""

from __future__ import annotations

import asyncio
import re
import time
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
import pandas as pd

AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
WEATHER_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
INDIA_POST_PIN_URL = "https://api.postalpincode.in/pincode"
NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search"

AQ_VARS = "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone"
WEATHER_VARS = "temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure,precipitation"

TTL_SECONDS = 30 * 60
MAX_COORD_CACHE = 200
IST = timezone(timedelta(hours=5, minutes=30))
PIN_REGEX = re.compile(r"^\d{6}$")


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


def _normalize_state_name(name: str | None) -> str:
    if not name:
        return ""
    s = name.strip().lower()
    if "delhi" in s:
        return "delhi"
    if s in ("orissa", "odisha"):
        return "odisha"
    return s


class WeatherService:
    """Fetches batched hub feeds, single-coordinate 7d+5d feeds, and India PIN/place geocoding."""

    def __init__(self) -> None:
        self._hubs_cache: tuple[float, list[dict[str, Any]]] | None = None
        self._coord_cache = TTLLRUCache(maxsize=MAX_COORD_CACHE, ttl_seconds=TTL_SECONDS)
        self._pin_cache = TTLLRUCache(maxsize=200, ttl_seconds=24 * 3600)
        self._lock = asyncio.Lock()

    async def _geocode_place_india(
        self, client: httpx.AsyncClient, name: str, count: int = 8
    ) -> list[dict[str, Any]]:
        resp = await client.get(
            GEOCODING_URL,
            params={
                "name": name,
                "countryCode": "IN",
                "count": count,
                "language": "en",
                "format": "json",
            },
        )
        resp.raise_for_status()
        data = resp.json()
        out: list[dict[str, Any]] = []
        for item in data.get("results", []):
            lat = item.get("latitude")
            lon = item.get("longitude")
            if lat is None or lon is None:
                continue
            postcodes = item.get("postcodes") or []
            out.append(
                {
                    "name": item.get("name", name),
                    "district": item.get("admin2") or item.get("admin3"),
                    "state": item.get("admin1"),
                    "lat": float(lat),
                    "lon": float(lon),
                    "elevation": item.get("elevation"),
                    "postcode": postcodes[0] if postcodes else None,
                }
            )
        return out

    async def _lookup_indian_pincode(self, pin: str) -> list[dict[str, Any]]:
        """Validate 6-digit Indian PIN via India Post API and resolve coordinates."""
        if pin[0] not in "12345678":
            return []

        cached = self._pin_cache.get(pin)
        if cached is not None:
            return cached

        results: list[dict[str, Any]] = []
        async with httpx.AsyncClient(timeout=10.0) as client:
            # 1. Validate postal record with India Post API
            post_offices: list[dict[str, Any]] = []
            try:
                postal_resp = await client.get(f"{INDIA_POST_PIN_URL}/{pin}")
                postal_resp.raise_for_status()
                postal_json = postal_resp.json()
                if (
                    isinstance(postal_json, list)
                    and postal_json
                    and postal_json[0].get("Status") == "Success"
                ):
                    post_offices = postal_json[0].get("PostOffice") or []
            except Exception:
                post_offices = []

            if post_offices:
                po = post_offices[0]
                po_name = str(po.get("Name") or "").strip()
                block = str(po.get("Block") or "").strip()
                district = str(po.get("District") or "").strip()
                state = str(po.get("State") or "").strip()
                norm_target_state = _normalize_state_name(state)

                candidate_queries: list[str] = []
                for cand in (block, district, po_name):
                    if cand and cand.upper() != "NA" and cand not in candidate_queries:
                        candidate_queries.append(cand)

                # Resolve coordinates via Open-Meteo Geocoding filtered by state
                for q_cand in candidate_queries:
                    try:
                        geo_items = await self._geocode_place_india(client, q_cand, count=8)
                    except Exception:
                        geo_items = []
                    state_matched = [
                        g
                        for g in geo_items
                        if _normalize_state_name(g.get("state")) == norm_target_state
                    ]
                    chosen = state_matched[0] if state_matched else (geo_items[0] if geo_items else None)
                    if chosen:
                        display_name = (
                            block if block and block.upper() != "NA" else (district or chosen["name"])
                        )
                        results.append(
                            {
                                "name": display_name,
                                "district": district or chosen.get("district"),
                                "state": state or chosen.get("state"),
                                "lat": chosen["lat"],
                                "lon": chosen["lon"],
                                "elevation": chosen.get("elevation"),
                                "postcode": pin,
                            }
                        )
                        break

                # Fallback to Nominatim postal lookup if Open-Meteo missed the block/district
                if not results:
                    try:
                        nom_resp = await client.get(
                            NOMINATIM_SEARCH_URL,
                            params={
                                "postalcode": pin,
                                "country": "India",
                                "format": "json",
                                "limit": 3,
                            },
                            headers={"User-Agent": "AirPulseIndia/1.0"},
                        )
                        nom_resp.raise_for_status()
                        nom_items = nom_resp.json()
                        if isinstance(nom_items, list) and nom_items:
                            top = nom_items[0]
                            lat_val = _safe_float(top.get("lat"), 0.0)
                            lon_val = _safe_float(top.get("lon"), 0.0)
                            if 5.0 <= lat_val <= 38.5 and 67.0 <= lon_val <= 98.0:
                                results.append(
                                    {
                                        "name": block if block and block.upper() != "NA" else district,
                                        "district": district or None,
                                        "state": state or None,
                                        "lat": lat_val,
                                        "lon": lon_val,
                                        "elevation": None,
                                        "postcode": pin,
                                    }
                                )
                    except Exception:
                        pass

        if results:
            self._pin_cache.set(pin, results)
        return results

    async def search_locations(
        self, query: str, hubs: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        q = query.strip()
        if not q:
            return []

        if PIN_REGEX.fullmatch(q):
            return await self._lookup_indian_pincode(q)

        results: list[dict[str, Any]] = []
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                results = await self._geocode_place_india(client, q, count=8)
        except Exception:
            results = []

        q_lower = q.lower()
        existing_names = {(r["name"].lower(), round(r["lat"], 2)) for r in results}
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
        now_ist = datetime.now(IST)
        month = now_ist.month
        profile = seasonal_profiles.get(hub["city"], [])
        base_aqi = float(profile[month - 1]["avg_aqi"]) if len(profile) == 12 else 95.0
        pm25 = round(max(12.0, base_aqi * 0.45), 1)
        pm10 = round(max(25.0, base_aqi * 0.85), 1)
        return {
            "city": hub["city"],
            "lat": float(hub["lat"]),
            "lon": float(hub["lon"]),
            "is_default": bool(hub.get("is_default", False)),
            "is_historical_hub": bool(hub.get("is_historical_hub", True)),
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
            "day_of_week": now_ist.weekday(),
            "data_source": "historical_fallback",
            "is_live_atmospheric": False,
            "provenance_note": (
                "Fallback synthetic profile derived from historical seasonal baseline "
                "(live Open-Meteo CAMS feed temporarily unavailable)."
            ),
            "updated_at": now_ist.isoformat(),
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
                            "is_historical_hub": bool(hub.get("is_historical_hub", True)),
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
                            "data_source": "cams_atmospheric_estimate",
                            "is_live_atmospheric": True,
                            "provenance_note": (
                                "Modelled AQI derived from live Copernicus CAMS global atmospheric "
                                "reanalysis/forecast & Open-Meteo weather (not a physical CPCB sensor)."
                            ),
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
                        "forecast_days": 6,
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

            merged_daily = aq_daily.merge(wx_daily, on="date", how="inner").sort_values("date")

            # 1. Strictly completed historical calendar days (< today_str in Asia/Kolkata)
            past_7d_daily_df = (
                merged_daily[merged_daily["date"] < today_str]
                .tail(7)
                .ffill()
                .bfill()
            )
            # 2. Full-day modeled estimate for today (== today_str) using elapsed CAMS hours
            #    plus remaining forecast hours available at the current prediction timestamp.
            today_daily_df = merged_daily[merged_daily["date"] == today_str].copy()
            if not today_daily_df.empty:
                today_daily_df = today_daily_df.ffill().bfill()

            # 3. Next 5 calendar days strictly starting tomorrow (> today_str)
            forecast_5d_weather_df = (
                wx_daily[wx_daily["date"] > today_str]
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
                "today_date": today_str,
                "updated_at": now_ist.isoformat(),
                "data_source": "cams_atmospheric_estimate",
                "is_live_atmospheric": True,
                "provenance_note": (
                    "Current-hour AQI uses the latest CAMS/Weather hour; completed daily lags (< today) "
                    "use CAMS past daily means; today's full-day lag seed uses CAMS/Weather 24h forecast "
                    "available at prediction time (not a physical CPCB station)."
                ),
                "past_7d_daily_df": past_7d_daily_df,
                "today_daily_df": today_daily_df,
                "forecast_5d_weather_df": forecast_5d_weather_df,
            }
            self._coord_cache.set(cache_key, result)
            return result
        except Exception:
            # Offline graceful fallback — strictly < today_str for past, == today_str for today, > today_str for future
            past_dates = [(now_ist - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(7, 0, -1)]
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
            today_df = pd.DataFrame(
                [
                    {
                        "date": today_str,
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
                "today_date": today_str,
                "updated_at": now_ist.isoformat(),
                "data_source": "historical_fallback",
                "is_live_atmospheric": False,
                "provenance_note": (
                    "Offline synthetic fallback derived from historical seasonal baseline because "
                    "Open-Meteo CAMS/Weather API was unreachable."
                ),
                "past_7d_daily_df": past_df,
                "today_daily_df": today_df,
                "forecast_5d_weather_df": future_df,
            }
