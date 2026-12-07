"""Search route dispatching BM25 or CLIP retrieval."""

from __future__ import annotations

from fastapi import APIRouter

from app.schemas.search import SearchRequest, SearchResponse
from app.services.search_service import execute_search

router = APIRouter(tags=["search"])


@router.post("/search", response_model=SearchResponse)
def search_endpoint(payload: SearchRequest) -> SearchResponse:
    """Execute ranked retrieval for either BM25 or CLIP without silent fallback."""
    return execute_search(
        query=payload.query,
        method=payload.method,
        top_k=payload.top_k,
    )
