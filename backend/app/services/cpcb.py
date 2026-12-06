"""Indian CPCB AQI severity bands, colors, dominant pollutant, and health advisories."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CpcbBand:
    category: str
    color: str
    advisory: str


def classify_cpcb_aqi(aqi: float) -> CpcbBand:
    val = round(float(aqi))
    if val <= 50:
        return CpcbBand(
            category="Good",
            color="#22C55E",
            advisory="Minimal impact. Air quality is satisfactory for all outdoor activities.",
        )
    if val <= 100:
        return CpcbBand(
            category="Satisfactory",
            color="#84CC16",
            advisory="Minor breathing discomfort possible for unusually sensitive people.",
        )
    if val <= 200:
        return CpcbBand(
            category="Moderate",
            color="#EAB308",
            advisory="Breathing discomfort possible for people with asthma, lung, or heart conditions.",
        )
    if val <= 300:
        return CpcbBand(
            category="Poor",
            color="#F97316",
            advisory="Breathing discomfort to most people on prolonged exposure; limit heavy exertion.",
        )
    if val <= 400:
        return CpcbBand(
            category="Very Poor",
            color="#EF4444",
            advisory="Respiratory illness risk on prolonged exposure; avoid outdoor exercise.",
        )
    return CpcbBand(
        category="Severe",
        color="#991B1B",
        advisory="Affects healthy people and seriously impacts those with respiratory or heart disease.",
    )


# Approximate CPCB 24h / 8h standard thresholds for relative dominance scoring
_CPCB_THRESHOLDS = {
    "PM2.5": ("pm25", 60.0),
    "PM10": ("pm10", 100.0),
    "NO2": ("no2", 80.0),
    "SO2": ("so2", 80.0),
    "CO": ("co", 2.0),  # mg/m3
    "O3": ("o3", 100.0),
}


def compute_dominant_pollutant(pollutants: dict[str, float]) -> str:
    best_name = "PM2.5"
    best_ratio = -1.0
    for display_name, (key, limit) in _CPCB_THRESHOLDS.items():
        val = float(pollutants.get(key, 0.0) or 0.0)
        ratio = val / limit
        if ratio > best_ratio:
            best_ratio = ratio
            best_name = display_name
    return best_name


def compute_season(month: int) -> int:
    if month in (12, 1, 2):
        return 0
    if month in (3, 4, 5):
        return 1
    if month in (6, 7, 8, 9):
        return 2
    return 3
