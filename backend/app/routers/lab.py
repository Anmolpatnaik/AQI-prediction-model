"""Tab 3 ML & Data Hygiene Lab router: Presets, Hygiene, Models, Sample CSV, Batch Predict."""

from __future__ import annotations

import io
from typing import Any

import pandas as pd
from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse

from app.schemas import BatchPredictResponse

router = APIRouter(prefix="/api/lab", tags=["lab"])

MAX_CSV_BYTES = 5 * 1024 * 1024  # 5 MB


@router.get("/presets")
async def get_presets(request: Request) -> dict[str, Any]:
    return request.app.state.ml_service.presets


@router.get("/hygiene")
async def get_hygiene(request: Request) -> dict[str, Any]:
    return request.app.state.ml_service.eda_hygiene


@router.get("/models")
async def get_models(request: Request) -> dict[str, Any]:
    return request.app.state.ml_service.model_metrics


@router.get("/sample-csv")
async def download_sample_csv(request: Request) -> FileResponse:
    sample_path = request.app.state.ml_service.sample_csv_path
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="Sample CSV artifact not found.")
    return FileResponse(
        path=sample_path,
        media_type="text/csv",
        filename="sample_test.csv",
    )


@router.post("/batch-predict", response_model=BatchPredictResponse)
async def batch_predict_csv(
    request: Request, file: UploadFile = File(...)
) -> BatchPredictResponse:
    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_CSV_BYTES:
        raise HTTPException(
            status_code=413, detail="CSV file exceeds maximum allowed size of 5 MB."
        )
    try:
        df = pd.read_csv(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid CSV file: {exc}") from exc

    try:
        result = request.app.state.ml_service.batch_predict_csv(df)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return BatchPredictResponse(**result)
