"""Tab 2 Simulator router: Real-time What-If prediction + SHAP values."""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.schemas import SimulateRequest, SimulateResponse

router = APIRouter(prefix="/api", tags=["simulate"])


@router.post("/simulate", response_model=SimulateResponse)
async def simulate_what_if(request: Request, payload: SimulateRequest) -> SimulateResponse:
    ml_service = request.app.state.ml_service
    result = ml_service.predict_with_shap(payload)
    return SimulateResponse(**result)
