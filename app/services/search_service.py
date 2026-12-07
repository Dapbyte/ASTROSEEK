"""Search dispatcher, readiness probes, metadata enrichment, and safe image resolution."""

from __future__ import annotations

import hashlib
import importlib.util
import json
import mimetypes
import os
import re
import threading
import time
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Tuple

from PIL import Image

from app.data import metadata_store
from app.retrieval import bm25 as bm25_module
from app.schemas.search import HealthResponse, SearchMethod, SearchResponse, SearchResult

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CLIP_INDEX_DIR = REPO_ROOT / "indexes" / "clip"
CLIP_INDEX_FILENAME = "faiss.index"
CLIP_MAPPING_FILENAME = "image_id_mapping.json"
DEFAULT_THUMB_DIR = REPO_ROOT / "Datasets" / "Thumbnails"
THUMB_MAX_SIZE = (320, 320)
_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$")

_MAX_CONCURRENT = max(1, int(os.getenv("ASTROSEEK_MAX_CONCURRENT_SEARCHES", "4")))
_SEARCH_SEMAPHORE = threading.BoundedSemaphore(_MAX_CONCURRENT)


class SearchServiceError(Exception):
    """Base exception mapped to structured API error responses."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def _clean_optional(value: Any) -> Optional[str]:
    if value is None:
        return None
    text = str(value).strip()
    return text if text else None


def is_bm25_ready() -> bool:
    """Return True if a BM25 index singleton is loaded or default index file exists."""
    if bm25_module._INDEX_SINGLETON is not None:
        return True
    return bm25_module.default_index_path().is_file()


def is_clip_ready() -> bool:
    """Return True if CLIP index artifacts exist and ML runtime packages are importable."""
    index_dir = Path(os.getenv("CLIP_INDEX_DIR", "").strip() or DEFAULT_CLIP_INDEX_DIR)
    if not (index_dir / CLIP_INDEX_FILENAME).is_file():
        return False
    if not (index_dir / CLIP_MAPPING_FILENAME).is_file():
        return False
    for pkg in ("faiss", "torch", "transformers"):
        if importlib.util.find_spec(pkg) is None:
            return False
    return True


@lru_cache(maxsize=2)
def _cached_corpus_version(meta_stat: Tuple[int, int], report_mtime: int) -> str:
    hasher = hashlib.sha256()
    hasher.update(f"{meta_stat[0]}:{meta_stat[1]}:{report_mtime}".encode("utf-8"))
    report_path = REPO_ROOT / "Datasets" / "validation_report.json"
    if report_path.is_file():
        try:
            report = json.loads(report_path.read_text(encoding="utf-8"))
            docs = report.get("corpus", {}).get("documents", "")
            gen_at = report.get("generated_at", "")
            hasher.update(f":{docs}:{gen_at}".encode("utf-8"))
        except Exception:
            pass
    return hasher.hexdigest()[:12]


def get_corpus_version() -> Optional[str]:
    """Return a short deterministic version token for the active metadata corpus."""
    try:
        meta_path = metadata_store.resolve_metadata_path()
    except metadata_store.CorpusNotReadyError:
        return None
    st = meta_path.stat()
    report_path = meta_path.parent / "validation_report.json"
    report_mtime = int(report_path.stat().st_mtime_ns) if report_path.is_file() else 0
    return _cached_corpus_version((st.st_mtime_ns, st.st_size), report_mtime)


def get_health_status() -> HealthResponse:
    """Build current API health status without forcing heavy ML model load."""
    return HealthResponse(
        status="ok",
        service="astroseek-api",
        bm25_ready=is_bm25_ready(),
        clip_ready=is_clip_ready(),
        corpus_version=get_corpus_version(),
    )


def _run_bm25(query: str, top_k: int) -> List[Dict[str, Any]]:
    return bm25_module.search_bm25(query=query, top_k=top_k)


def _run_clip(query: str, top_k: int) -> List[Dict[str, Any]]:
    from app.retrieval.clip import search_clip

    return search_clip(query=query, top_k=top_k)


def execute_search(query: str, method: SearchMethod, top_k: int) -> SearchResponse:
    """Execute retrieval for the chosen method, inject 1-based rank, and enrich metadata."""
    acquired = _SEARCH_SEMAPHORE.acquire(blocking=False)
    if not acquired:
        raise SearchServiceError(
            status_code=429,
            code="TOO_MANY_REQUESTS",
            message="Server is busy processing other requests. Please retry shortly.",
        )

    try:
        t0 = time.perf_counter()
        try:
            if method == "bm25":
                raw_hits = _run_bm25(query, top_k)
            elif method == "clip":
                raw_hits = _run_clip(query, top_k)
            else:
                raise SearchServiceError(400, "INVALID_SEARCH_REQUEST", f"Unsupported method: {method}")
        except (FileNotFoundError, ImportError, ModuleNotFoundError) as exc:
            raise SearchServiceError(
                status_code=503,
                code="INDEX_NOT_READY",
                message=f"The selected '{method}' retrieval index is not available.",
            ) from exc
        except metadata_store.CorpusNotReadyError as exc:
            raise SearchServiceError(
                status_code=503,
                code="RETRIEVAL_UNAVAILABLE",
                message="Corpus metadata is not available.",
            ) from exc

        # Inject 1-based rank before enrichment per 04_API_AND_DATA_CONTRACT.md
        ranked_hits = [
            {**hit, "rank": idx}
            for idx, hit in enumerate(raw_hits, start=1)
        ]

        try:
            enriched_rows = metadata_store.enrich_results(ranked_hits)
        except metadata_store.CorpusNotReadyError as exc:
            raise SearchServiceError(
                status_code=503,
                code="RETRIEVAL_UNAVAILABLE",
                message="Corpus metadata is not available.",
            ) from exc

        results: List[SearchResult] = []
        for row in enriched_rows:
            has_image = bool(row.get("has_image"))
            img_path_str = str(row.get("image_path") or "").strip()
            image_key = Path(img_path_str).name if (has_image and img_path_str) else None
            local_image_url = f"/api/images/{row['image_id']}" if has_image else None
            credit = _clean_optional(row.get("image_credit")) or "ESO"

            results.append(
                SearchResult(
                    rank=int(row["rank"]),
                    image_id=str(row["image_id"]),
                    score=float(row["score"]),
                    method=method,
                    title=_clean_optional(row.get("title")),
                    description=_clean_optional(row.get("description")),
                    object_name=_clean_optional(row.get("object_name")),
                    category=_clean_optional(row.get("category")),
                    distance=_clean_optional(row.get("distance")),
                    release_date=_clean_optional(row.get("release_date")),
                    image_key=image_key,
                    local_image_url=local_image_url,
                    source_image_url=_clean_optional(row.get("image_url")),
                    source_url=_clean_optional(row.get("source_url")),
                    image_credit=credit,
                    license_information=_clean_optional(row.get("license_information")),
                    license_url=_clean_optional(row.get("license_url")),
                    has_image=has_image,
                )
            )

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return SearchResponse(
            query=query,
            method=method,
            top_k=top_k,
            total=len(results),
            latency_ms=latency_ms,
            results=results,
        )
    finally:
        _SEARCH_SEMAPHORE.release()


def _get_or_create_thumbnail(image_id: str, full_path: Path) -> Path:
    thumb_dir = Path(os.getenv("ASTROSEEK_THUMB_DIR", "").strip() or DEFAULT_THUMB_DIR)
    thumb_path = thumb_dir / f"{image_id}.jpg"
    if thumb_path.is_file() and thumb_path.stat().st_size > 0:
        return thumb_path

    try:
        thumb_dir.mkdir(parents=True, exist_ok=True)
        tmp_path = thumb_dir / f"{image_id}.jpg.tmp"
        with Image.open(full_path) as im:
            rgb = im.convert("RGB")
            rgb.thumbnail(THUMB_MAX_SIZE)
            rgb.save(tmp_path, format="JPEG", quality=80, optimize=True)
        tmp_path.replace(thumb_path)
        return thumb_path
    except Exception:
        return full_path


def resolve_safe_image_file(
    image_id: str,
    size: Literal["thumb", "full"] = "full",
) -> Tuple[Path, str]:
    """Validate image_id against metadata_store and return safe file path and media type."""
    cleaned_id = (image_id or "").strip()
    if not _SAFE_ID_RE.fullmatch(cleaned_id) or ".." in cleaned_id:
        raise SearchServiceError(400, "INVALID_IMAGE_ID", "Invalid image_id format.")

    try:
        raw_path = metadata_store.get_image_path(cleaned_id, strict=True)
    except metadata_store.CorpusNotReadyError as exc:
        raise SearchServiceError(503, "RETRIEVAL_UNAVAILABLE", "Corpus metadata is not available.") from exc
    except (KeyError, FileNotFoundError) as exc:
        raise SearchServiceError(404, "IMAGE_NOT_FOUND", f"Image '{cleaned_id}' was not found.") from exc

    if not raw_path:
        raise SearchServiceError(404, "IMAGE_NOT_FOUND", f"Image '{cleaned_id}' was not found.")

    full_path = Path(raw_path).resolve()
    target_path = _get_or_create_thumbnail(cleaned_id, full_path) if size == "thumb" else full_path
    media_type, _ = mimetypes.guess_type(str(target_path))
    return target_path, media_type or "image/jpeg"
