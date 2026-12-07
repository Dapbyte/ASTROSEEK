"""Integration tests for FastAPI endpoints (/api/health, /api/search, /api/images)."""

from __future__ import annotations

import threading
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.api.main import create_app
from app.retrieval.bm25 import build_index, set_index
from app.services import search_service


@pytest.fixture()
def api_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    img_dir = tmp_path / "Image"
    thumb_dir = tmp_path / "Thumbnails"
    img_dir.mkdir()
    Image.new("RGB", (800, 600), color=(10, 20, 40)).save(img_dir / "eso0001a.jpg", format="JPEG")

    meta_csv = tmp_path / "metadata.csv"
    df = pd.DataFrame(
        [
            {
                "image_id": "eso0001a",
                "title": "Deep Spiral Galaxy",
                "description": "A grand spiral galaxy.",
                "object_name": "NGC 1234",
                "category": "Galaxies",
                "distance": "50 million light years",
                "image_url": "https://cdn.eso.org/images/screen/eso0001a.jpg",
                "publication_image_url": "",
                "source_url": "https://www.eso.org/public/images/eso0001a/",
                "image_credit": "",
                "license_information": "CC BY 4.0",
                "license_status": "default_license",
                "license_reason": "ESO policy",
                "license_url": "https://www.eso.org/public/copyright/",
                "release_date": "10 Feb 2020",
                "download_status": "downloaded",
                "local_image_path": "Datasets/Image/eso0001a.jpg",
            }
        ]
    )
    df.to_csv(meta_csv, index=False, encoding="utf-8")

    monkeypatch.setenv("ASTROSEEK_METADATA", str(meta_csv))
    monkeypatch.setenv("ASTROSEEK_IMAGE_DIR", str(img_dir))
    monkeypatch.setenv("ASTROSEEK_THUMB_DIR", str(thumb_dir))
    monkeypatch.setenv("CLIP_INDEX_DIR", str(tmp_path / "missing_clip_dir"))

    set_index(build_index(df.to_dict("records")))
    client = TestClient(create_app())
    try:
        yield client
    finally:
        set_index(None)


def test_health_endpoint(api_client: TestClient):
    resp = api_client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["service"] == "astroseek-api"
    assert data["bm25_ready"] is True
    assert data["clip_ready"] is False
    assert isinstance(data["corpus_version"], str) and len(data["corpus_version"]) > 0


def test_search_endpoint_bm25_success(api_client: TestClient):
    resp = api_client.post("/api/search", json={"query": "spiral galaxy", "method": "bm25", "top_k": 5})
    assert resp.status_code == 200
    body = resp.json()
    assert body["query"] == "spiral galaxy"
    assert body["method"] == "bm25"
    assert body["total"] == 1
    assert body["results"][0]["rank"] == 1
    assert body["results"][0]["image_id"] == "eso0001a"
    assert body["results"][0]["image_credit"] == "ESO"
    assert body["results"][0]["local_image_url"] == "/api/images/eso0001a"


def test_search_endpoint_validation_errors(api_client: TestClient):
    for bad_payload in (
        {"query": "   ", "method": "bm25", "top_k": 5},
        {"query": "galaxy", "method": "hybrid", "top_k": 5},
        {"query": "galaxy", "method": "bm25", "top_k": 0},
        {"query": "galaxy", "method": "bm25", "top_k": 51},
    ):
        resp = api_client.post("/api/search", json=bad_payload)
        assert resp.status_code == 422
        assert resp.json()["detail"]["code"] == "VALIDATION_ERROR"


def test_search_endpoint_clip_unavailable_returns_503(api_client: TestClient, monkeypatch):
    def raise_missing(query: str, top_k: int):
        raise FileNotFoundError("no clip index")

    monkeypatch.setattr(search_service, "_run_clip", raise_missing)
    resp = api_client.post("/api/search", json={"query": "nebula", "method": "clip", "top_k": 5})
    assert resp.status_code == 503
    assert resp.json()["detail"]["code"] == "INDEX_NOT_READY"


def test_search_endpoint_clip_ready_and_matches_bm25_contract(
    api_client: TestClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    clip_dir = tmp_path / "clip_ready_dir"
    clip_dir.mkdir()
    (clip_dir / "faiss.index").write_bytes(b"stub")
    (clip_dir / "image_id_mapping.json").write_text('["eso0001a"]', encoding="utf-8")
    monkeypatch.setenv("CLIP_INDEX_DIR", str(clip_dir))
    monkeypatch.setattr(
        search_service,
        "_run_clip",
        lambda query, top_k: [{"image_id": "eso0001a", "score": 0.42, "method": "clip"}],
    )

    health_resp = api_client.get("/api/health")
    assert health_resp.status_code == 200
    assert health_resp.json()["clip_ready"] is True

    bm25_resp = api_client.post("/api/search", json={"query": "spiral galaxy", "method": "bm25", "top_k": 5})
    clip_resp = api_client.post("/api/search", json={"query": "spiral galaxy", "method": "clip", "top_k": 5})
    assert bm25_resp.status_code == 200
    assert clip_resp.status_code == 200

    bm25_body = bm25_resp.json()
    clip_body = clip_resp.json()
    assert set(clip_body.keys()) == set(bm25_body.keys())
    assert clip_body["method"] == "clip"
    assert clip_body["total"] == 1
    assert clip_body["results"][0]["rank"] == 1
    assert set(clip_body["results"][0].keys()) == set(bm25_body["results"][0].keys())


def test_search_endpoint_busy_semaphore_returns_429(api_client: TestClient, monkeypatch):
    busy_sem = threading.BoundedSemaphore(1)
    busy_sem.acquire()
    monkeypatch.setattr(search_service, "_SEARCH_SEMAPHORE", busy_sem)
    resp = api_client.post("/api/search", json={"query": "galaxy", "method": "bm25", "top_k": 5})
    assert resp.status_code == 429
    assert resp.json()["detail"]["code"] == "TOO_MANY_REQUESTS"


def test_image_endpoint_delivery_cache_and_security(api_client: TestClient):
    r_full = api_client.get("/api/images/eso0001a?size=full")
    assert r_full.status_code == 200
    assert r_full.headers.get("cache-control") == "public, max-age=86400"
    assert r_full.content.startswith(b"\xff\xd8\xff")

    r_thumb = api_client.get("/api/images/eso0001a?size=thumb")
    assert r_thumb.status_code == 200
    assert len(r_thumb.content) < len(r_full.content)

    r_missing = api_client.get("/api/images/does_not_exist")
    assert r_missing.status_code == 404

    r_bad = api_client.get("/api/images/..hidden")
    assert r_bad.status_code == 400
    assert r_bad.json()["detail"]["code"] == "INVALID_IMAGE_ID"
