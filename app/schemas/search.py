"""Pydantic schemas for health, search, and error contracts."""

from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

SearchMethod = Literal["bm25", "clip"]


class SearchRequest(BaseModel):
    query: str = Field(..., description="Non-empty search query text.")
    method: SearchMethod = Field(..., description="Retrieval method: bm25 or clip.")
    top_k: int = Field(default=10, ge=1, le=50, description="Number of results to return.")

    @field_validator("query")
    @classmethod
    def validate_non_empty_query(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Query must not be empty or whitespace only.")
        return trimmed


class SearchResult(BaseModel):
    rank: int = Field(..., ge=1)
    image_id: str
    score: float
    method: SearchMethod
    title: Optional[str] = None
    description: Optional[str] = None
    object_name: Optional[str] = None
    category: Optional[str] = None
    distance: Optional[str] = None
    release_date: Optional[str] = None
    image_key: Optional[str] = None
    local_image_url: Optional[str] = None
    source_image_url: Optional[str] = None
    source_url: Optional[str] = None
    image_credit: str = "ESO"
    license_information: Optional[str] = None
    license_url: Optional[str] = None
    has_image: bool = False


class SearchResponse(BaseModel):
    query: str
    method: SearchMethod
    top_k: int
    total: int
    latency_ms: float
    results: List[SearchResult]


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str = "astroseek-api"
    bm25_ready: bool
    clip_ready: bool
    corpus_version: Optional[str] = None


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    detail: ErrorDetail
