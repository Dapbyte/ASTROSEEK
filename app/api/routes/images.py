"""Safe local image delivery route."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Query
from fastapi.responses import FileResponse

from app.services.search_service import resolve_safe_image_file

router = APIRouter(tags=["images"])


@router.get("/images/{image_id}")
def get_image(
    image_id: str,
    size: Literal["thumb", "full"] = Query(default="full"),
) -> FileResponse:
    """Stream an authorized local image (or cached 320px thumbnail) by image_id."""
    file_path, media_type = resolve_safe_image_file(image_id=image_id, size=size)
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )
