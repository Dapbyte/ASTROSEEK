"""FastAPI entrypoint, CORS configuration, and safe error handlers."""

from __future__ import annotations

import logging
import os
from typing import List

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes.health import router as health_router
from app.api.routes.images import router as images_router
from app.api.routes.search import router as search_router
from app.services.search_service import SearchServiceError

logger = logging.getLogger("AstroSeek.api")

DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"


def _parse_cors_origins() -> List[str]:
    raw = os.getenv("CORS_ORIGINS", DEFAULT_CORS_ORIGINS)
    origins = [item.strip() for item in raw.split(",") if item.strip() and item.strip() != "*"]
    return origins or ["http://localhost:5173", "http://127.0.0.1:5173"]


def create_app() -> FastAPI:
    """Create and configure the AstroSeek FastAPI application."""
    application = FastAPI(
        title="AstroSeek API",
        version="1.0.0",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )

    cors_regex = os.getenv("CORS_ORIGIN_REGEX", "").strip() or None
    application.add_middleware(
        CORSMiddleware,
        allow_origins=_parse_cors_origins(),
        allow_origin_regex=cors_regex,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Accept"],
    )

    @application.exception_handler(SearchServiceError)
    async def handle_service_error(_request: Request, exc: SearchServiceError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": {"code": exc.code, "message": exc.message}},
        )

    @application.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, _exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={
                "detail": {
                    "code": "VALIDATION_ERROR",
                    "message": "Invalid request parameters. Ensure query is non-empty, method is bm25 or clip, and top_k is between 1 and 50.",
                }
            },
        )

    @application.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled API error: %s", type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content={
                "detail": {
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected internal error occurred.",
                }
            },
        )

    application.include_router(health_router, prefix="/api")
    application.include_router(search_router, prefix="/api")
    application.include_router(images_router, prefix="/api")
    return application


app = create_app()
