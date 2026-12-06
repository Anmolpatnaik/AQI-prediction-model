"""Enrich Kaggle India CPCB city_day.csv with Open-Meteo ERA5 historical weather."""

from __future__ import annotations

import time
from pathlib import Path

import pandas as pd
import requests

BASE_DIR = Path(__file__).resolve().parent
RAW_CSV_PATH = BASE_DIR / "data" / "raw" / "city_day.csv"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
ENRICHED_CSV_PATH = PROCESSED_DIR / "enriched_city_day.csv"

ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"

# Coordinates for all 26 Kaggle CPCB cities + Bhubaneswar (default active location)
CITY_COORDS: dict[str, tuple[float, float]] = {
    "Bhubaneswar": (20.2961, 85.8245),
    "Ahmedabad": (23.0225, 72.5714),
    "Aizawl": (23.7271, 92.7176),
    "Amaravati": (16.5062, 80.6480),
    "Amritsar": (31.6340, 74.8723),
    "Bengaluru": (12.9716, 77.5946),
    "Bhopal": (23.2599, 77.4126),
    "Brajrajnagar": (21.8167, 83.9167),
    "Chandigarh": (30.7333, 76.7794),
    "Chennai": (13.0827, 80.2707),
    "Coimbatore": (11.0168, 76.9558),
    "Delhi": (28.6139, 77.2090),
    "Ernakulam": (9.9816, 76.2999),
    "Gurugram": (28.4595, 77.0266),
    "Guwahati": (26.1445, 91.7362),
    "Hyderabad": (17.3850, 78.4867),
    "Jaipur": (26.9124, 75.7873),
    "Jorapokhar": (23.7024, 86.4136),
    "Kochi": (9.9312, 76.2673),
    "Kolkata": (22.5726, 88.3639),
    "Lucknow": (26.8467, 80.9462),
    "Mumbai": (19.0760, 72.8777),
    "Patna": (25.5941, 85.1376),
    "Shillong": (25.5788, 91.8933),
    "Talcher": (20.9501, 85.2168),
    "Thiruvananthapuram": (8.5241, 76.9366),
    "Visakhapatnam": (17.6868, 83.2185),
}

HOURLY_VARS = [
    "temperature_2m",
    "relative_humidity_2m",
    "wind_speed_10m",
    "surface_pressure",
    "precipitation",
]


def fetch_city_daily_weather(
    session: requests.Session,
    city: str,
    lat: float,
    lon: float,
    start_date: str,
    end_date: str,
    max_retries: int = 5,
) -> pd.DataFrame:
    """Fetch hourly ERA5 weather from Open-Meteo and aggregate to daily metrics."""
    cache_dir = PROCESSED_DIR / "weather_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_path = cache_dir / f"{city.lower().replace(' ', '_')}.csv"
    if cache_path.exists():
        cached_df = pd.read_csv(cache_path)
        if not cached_df.empty:
            return cached_df

    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": start_date,
        "end_date": end_date,
        "hourly": ",".join(HOURLY_VARS),
        "timezone": "Asia/Kolkata",
    }

    last_exc: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            resp = session.get(ARCHIVE_URL, params=params, timeout=60)
            if resp.status_code == 429:
                wait_s = 15.0 * attempt
                last_exc = RuntimeError(f"HTTP 429 rate limited for {city}")
                print(f"  [429] Rate limited for {city}, sleeping {wait_s:.1f}s...")
                time.sleep(wait_s)
                continue
            resp.raise_for_status()
            payload = resp.json()
            hourly = payload.get("hourly")
            if not hourly or "time" not in hourly:
                raise ValueError(f"Missing hourly payload for {city}: {payload}")

            hourly_df = pd.DataFrame(
                {
                    "time": hourly["time"],
                    "temp_c": hourly["temperature_2m"],
                    "humidity_pct": hourly["relative_humidity_2m"],
                    "wind_speed_kmh": hourly["wind_speed_10m"],
                    "pressure_hpa": hourly["surface_pressure"],
                    "precip_mm": hourly["precipitation"],
                }
            )
            hourly_df["Date"] = hourly_df["time"].str.slice(0, 10)
            daily_df = (
                hourly_df.groupby("Date", as_index=False)
                .agg(
                    temp_c=("temp_c", "mean"),
                    humidity_pct=("humidity_pct", "mean"),
                    wind_speed_kmh=("wind_speed_kmh", "mean"),
                    pressure_hpa=("pressure_hpa", "mean"),
                    precip_mm=("precip_mm", "sum"),
                )
            )
            daily_df["City"] = city
            daily_df.to_csv(cache_path, index=False)
            return daily_df
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
            wait_s = 5.0 * attempt
            print(f"  Attempt {attempt}/{max_retries} failed for {city}: {exc}")
            time.sleep(wait_s)

    raise RuntimeError(f"Failed to fetch weather for {city}: {last_exc}")


def main() -> None:
    if not RAW_CSV_PATH.exists():
        raise FileNotFoundError(f"Raw dataset not found at {RAW_CSV_PATH}")

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    raw_df = pd.read_csv(RAW_CSV_PATH)
    raw_df["City"] = raw_df["City"].astype(str).str.strip()
    raw_df["Date"] = pd.to_datetime(raw_df["Date"], errors="coerce").dt.strftime("%Y-%m-%d")
    raw_df = raw_df.dropna(subset=["City", "Date"]).copy()

    cities = sorted(raw_df["City"].unique())
    missing_coords = [c for c in cities if c not in CITY_COORDS]
    if missing_coords:
        raise ValueError(f"Missing coordinates for cities: {missing_coords}")

    print(f"Loaded {len(raw_df)} rows across {len(cities)} cities.")
    weather_frames: list[pd.DataFrame] = []

    with requests.Session() as session:
        for idx, city in enumerate(cities, start=1):
            city_rows = raw_df[raw_df["City"] == city]
            min_date = city_rows["Date"].min()
            max_date = city_rows["Date"].max()
            lat, lon = CITY_COORDS[city]
            print(f"[{idx}/{len(cities)}] Fetching ERA5 weather for {city} ({min_date} to {max_date})...")
            daily_weather = fetch_city_daily_weather(session, city, lat, lon, min_date, max_date)
            weather_frames.append(daily_weather)
            time.sleep(1.5)

    weather_df = pd.concat(weather_frames, ignore_index=True)
    enriched_df = raw_df.merge(weather_df, on=["City", "Date"], how="inner")

    for col in ["temp_c", "humidity_pct", "wind_speed_kmh", "pressure_hpa", "precip_mm"]:
        enriched_df[col] = enriched_df[col].round(3)

    enriched_df.to_csv(ENRICHED_CSV_PATH, index=False)
    print(f"Exported {len(enriched_df)} enriched rows to {ENRICHED_CSV_PATH}")


if __name__ == "__main__":
    main()
