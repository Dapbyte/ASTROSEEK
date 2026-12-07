"""Unit tests for search_service orchestration, rank injection, fallback credit, and safety."""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest
from PIL import Image

from app.retrieval.bm25 import build_index, set_index
from app.services import search_service


@pytest.fixture()
def mini_corpus(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    img_dir = tmp_path / "Image"
    thumb_dir = tmp_path / "Thumbnails"
    img_dir.mkdir()

    # Create one real JPEG image for eso1 and leave eso2 missing image
    img_path = img_dir / "eso1.jpg"
    Image.new("RGB", (640, 480), color=(20, 40, 90)).save(img_path, format="JPEG")

    meta_csv = tmp_path / "metadata.csv"
    df = pd.DataFrame(
        [
            {
                "image_id": "eso1",
                "title": "Spiral Galaxy Alpha",
                "description": "See <a href='https://eso.org'>details</a> about spiral arms.",
                "object_name": "NGC 100",
                "category": "Galaxies",
                "distance": "10 Mly",
                "image_url": "https://cdn.eso.org/images/screen/eso1.jpg",
                "publication_image_url": "",
                "source_url": "https://www.eso.org/public/images/eso1/",
                "image_credit": "",
                "license_information": "CC BY 4.0",
                "license_status": "default_license",
                "license_reason": "ESO policy",
                "license_url": "https://www.eso.org/public/copyright/",
                "release_date": "1 Jan 2024",
                "download_status": "downloaded",
                "local_image_path": "Datasets/Image/eso1.jpg",
            },
            {
                "image_id": "eso2",
                "title": "Emission Nebula Beta",
                "description": "Glowing hydrogen gas cloud.",
                "object_name": "M42",
                "category": "Nebulae",
                "distance": "1344 ly",
                "image_url": "https://cdn.eso.org/images/screen/eso2.jpg",
                "publication_image_url": "",
                "source_url": "https://www.eso.org/public/images/eso2/",
                "image_credit": "ESO/Hubble",
                "license_information": "CC BY 4.0",
                "license_status": "default_license",
                "license_reason": "ESO policy",
                "license_url": "https://www.eso.org/public/copyright/",
                "release_date": "2 Jan 2024",
                "download_status": "downloaded",
                "local_image_path": "Datasets/Image/eso2.jpg",
            },
        ]
    )
    df.to_csv(meta_csv, index=False, encoding="utf-8")

    monkeypatch.setenv("ASTROSEEK_METADATA", str(meta_csv))
    monkeypatch.setenv("ASTROSEEK_IMAGE_DIR", str(img_dir))
    monkeypatch.setenv("ASTROSEEK_THUMB_DIR", str(thumb_dir))

    idx = build_index(df.to_dict("records"))
    set_index(idx)
    try:
        yield {"img_dir": img_dir, "thumb_dir": thumb_dir, "meta_csv": meta_csv}
    finally:
        set_index(None)


def test_execute_search_bm25_injects_rank_and_eso_credit_fallback(mini_corpus):
    resp = search_service.execute_search(query="spiral galaxy", method="bm25", top_k=5)
    assert resp.method == "bm25"
    assert resp.total == 1
    item = resp.results[0]
    assert item.rank == 1
    assert item.image_id == "eso1"
    assert item.image_credit == "ESO"  # fallback for empty credit (eso9954d case)
    assert item.image_key == "eso1.jpg"
    assert item.local_image_url == "/api/images/eso1"
    assert item.source_image_url == "https://cdn.eso.org/images/screen/eso1.jpg"
    assert item.has_image is True
    assert item.category == "Galaxies"
    assert item.license_url == "https://www.eso.org/public/copyright/"


def test_execute_search_clip_dispatches_without_bm25_fallback(mini_corpus, monkeypatch):
    monkeypatch.setattr(
        search_service,
        "_run_clip",
        lambda query, top_k: [{"image_id": "eso2", "score": 0.91, "method": "clip"}],
    )
    resp = search_service.execute_search(query="nebula", method="clip", top_k=5)
    assert resp.method == "clip"
    assert resp.total == 1
    item = resp.results[0]
    assert item.rank == 1
    assert item.image_id == "eso2"
    assert item.has_image is False
    assert item.local_image_url is None
    assert item.image_credit == "ESO/Hubble"


def test_execute_search_clip_missing_index_raises_503(mini_corpus, monkeypatch):
    def missing_clip(query: str, top_k: int):
        raise FileNotFoundError("clip index missing")

    monkeypatch.setattr(search_service, "_run_clip", missing_clip)
    with pytest.raises(search_service.SearchServiceError) as exc_info:
        search_service.execute_search(query="nebula", method="clip", top_k=5)
    assert exc_info.value.status_code == 503
    assert exc_info.value.code == "INDEX_NOT_READY"


def test_resolve_safe_image_file_full_and_thumb(mini_corpus):
    full_path, media_type = search_service.resolve_safe_image_file("eso1", size="full")
    assert full_path.name == "eso1.jpg"
    assert media_type == "image/jpeg"

    thumb_path, _ = search_service.resolve_safe_image_file("eso1", size="thumb")
    assert thumb_path.is_file()
    assert thumb_path.parent == mini_corpus["thumb_dir"]
    with Image.open(thumb_path) as im:
        assert max(im.size) <= 320


def test_resolve_safe_image_file_rejects_traversal(mini_corpus):
    for bad_id in ("../etc/passwd", "a/b", "..", ".hidden", "..hidden"):
        with pytest.raises(search_service.SearchServiceError) as exc_info:
            search_service.resolve_safe_image_file(bad_id)
        assert exc_info.value.status_code == 400
        assert exc_info.value.code == "INVALID_IMAGE_ID"


def test_resolve_safe_image_file_allows_leading_underscore_and_hyphen(
    mini_corpus, monkeypatch: pytest.MonkeyPatch
):
    for special_id in ("_d7c0723-cc", "-jXAETVQ-CC"):
        img_file = mini_corpus["img_dir"] / f"{special_id}.jpg"
        Image.new("RGB", (64, 64), color=(5, 10, 20)).save(img_file, format="JPEG")
        monkeypatch.setattr(
            search_service.metadata_store,
            "get_image_path",
            lambda image_id, strict=True, _target=img_file: _target,
        )
        resolved, media_type = search_service.resolve_safe_image_file(special_id, size="thumb")
        assert resolved.is_file()
        assert media_type == "image/jpeg"
