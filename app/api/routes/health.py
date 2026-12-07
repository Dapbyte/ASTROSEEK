"""Health check route."""

from __future__ import annotations

from fastapi import APIRouter

from app.schemas.search import HealthResponse
from app.services.search_service import get_health_status

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    """Return service status, per-method index readiness, and corpus version."""
    return get_health_status()
