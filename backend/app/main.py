"""AirPulse India FastAPI application entry point with lifespan artifact loading."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.routers import lab, locations, overview, simulate
from app.services.ml_service import MLService
from app.services.weather_service import WeatherService

DEFAULT_ARTIFACTS_DIR = (
    Path(__file__).resolve().parents[2] / "ml" / "artifacts"
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    artifacts_dir = Path(
        os.environ.get("AIRPULSE_ARTIFACTS_DIR", str(DEFAULT_ARTIFACTS_DIR))
    )
    app.state.ml_service = MLService(artifacts_dir)
    app.state.weather_service = WeatherService()
    yield


app = FastAPI(
    title="AirPulse India API",
    version="1.0.0",
    description="Real-time Indian Air Quality Intelligence, What-If Policy Simulator & ML Diagnostics",
    lifespan=lifespan,
)

cors_origins = os.environ.get("CORS_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in cors_origins] if cors_origins != ["*"] else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(locations.router)
app.include_router(overview.router)
app.include_router(simulate.router)
app.include_router(lab.router)


@app.get("/api/health")
async def health_check(request: Request) -> dict:
    ml_service: MLService | None = getattr(request.app.state, "ml_service", None)
    hubs = ml_service.presets.get("hubs", []) if ml_service else []
    return {
        "status": "ok",
        "models_loaded": ml_service is not None,
        "default_city": "Bhubaneswar",
        "hub_count": len(hubs),
    }
