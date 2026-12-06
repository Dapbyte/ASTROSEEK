"""Pengujian pipeline korpus dan lapisan akses data (milik Anggota 2).

Semua uji berjalan offline: korpus palsu dibangun di direktori sementara,
sehingga CI tidak memerlukan dataset 2 GB.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pandas as pd
import pytest
from PIL import Image

import app.prepare_corpus as prep
from app.data import metadata_store

RAW_COLUMNS = list(prep.REQUIRED_RAW_COLUMNS) + [
    "publication_image_url",
    "distance",
    "license_reason",
    "release_date",
]


# ---------------------------------------------------------------------------
# Helper
# ---------------------------------------------------------------------------
def make_row(image_id: str, **overrides) -> dict:
    row = {
        "image_id": image_id,
        "title": f"Title {image_id}",
        "description": f"Description for {image_id}.",
        "object_name": "NGC 1234",
        "category": "Galaxies",
        "distance": "",
        "image_url": f"https://cdn.eso.org/images/screen/{image_id}.jpg",
        "publication_image_url": "",
        "source_url": f"https://www.eso.org/public/images/{image_id}/",
        "image_credit": "ESO",
        "license_information": "CC BY 4.0",
        "license_status": "default_license",
        "license_reason": "kebijakan umum",
        "license_url": "https://www.eso.org/public/copyright/",
        "release_date": "1 January 2020",
        "download_status": "downloaded",
        "local_image_path": f"Datasets/Image/{image_id}.jpg",
    }
    row.update(overrides)
    return row


def make_raw(rows: list[dict]) -> pd.DataFrame:
    return pd.DataFrame(rows, columns=RAW_COLUMNS).astype(str)


def write_image(image_dir: Path, name: str, color=(10, 20, 30)) -> Path:
    image_dir.mkdir(parents=True, exist_ok=True)
    path = image_dir / name
    Image.new("RGB", (12, 8), color).save(path, format="JPEG")
    return path


@pytest.fixture()
def corpus_dir(tmp_path: Path) -> Path:
    image_dir = tmp_path / "Image"
    write_image(image_dir, "eso001.jpg", (255, 0, 0))
    write_image(image_dir, "eso002.jpg", (0, 255, 0))
    write_image(image_dir, "eso003.jpg", (0, 0, 255))
    return image_dir


def build(raw: pd.DataFrame, image_dir: Path, **kwargs):
    defaults = dict(seed=67, sample_size=2, max_corpus_size=10_000, compute_hash=True, verbose=False)
    defaults.update(kwargs)
    return prep.build_corpus(raw, image_dir, **defaults)


# ---------------------------------------------------------------------------
# Normalisasi & validasi
# ---------------------------------------------------------------------------
def test_normalize_description_removes_repeated_first_paragraph():
    duplicated = "A spiral galaxy.\n\nA spiral galaxy."
    assert prep.normalize_description(duplicated) == "A spiral galaxy."


def test_normalize_description_keeps_multiple_paragraphs():
    text = "First paragraph.\n\nSecond paragraph."
    assert prep.normalize_description(text) == "First paragraph.\n\nSecond paragraph."


def test_collapse_spaces_strips_nbsp_and_double_spaces():
    assert prep.collapse_spaces("  NGC\u00a0 1234  ") == "NGC 1234"


@pytest.mark.parametrize(
    "bad_id",
    ["", "   ", "../etc/passwd", "abc/def", "a\\b", ".hidden", "..", "x" * 101],
)
def test_id_validation_rejects_unsafe_ids(bad_id):
    assert prep.id_validation_errors(bad_id) != ""


@pytest.mark.parametrize("good_id", ["eso2208-eht-mwa", "2606_Z8_9275-cc", "_DSC6329-CC", "DJI_0407"])
def test_id_validation_accepts_real_ids(good_id):
    assert prep.id_validation_errors(good_id) == ""
    assert prep.is_safe_image_id(good_id)


# ---------------------------------------------------------------------------
# Pipeline korpus
# ---------------------------------------------------------------------------
def test_build_corpus_keeps_only_valid_rows(corpus_dir: Path):
    raw = make_raw(
        [
            make_row("eso001"),
            make_row("eso002"),
            make_row("eso003"),
        ]
    )
    build_result = build(raw, corpus_dir)
    assert len(build_result.metadata) == 3
    assert build_result.report["exclusions"]["total"] == 0
    assert build_result.metadata["image_id"].is_monotonic_increasing
    assert build_result.report["quality_checks"]["duplicate_image_ids"] == 0


def test_license_and_download_exclusions_preserve_metadata(corpus_dir: Path):
    raw = make_raw(
        [
            make_row("eso001"),
            make_row("eso002", license_status="specific_exception", download_status="skipped_license"),
            make_row("eso003", download_status="failed", local_image_path=""),
        ]
    )
    build_result = build(raw, corpus_dir)
    assert list(build_result.metadata["image_id"]) == ["eso001"]
    reasons = build_result.excluded.set_index("image_id")["exclusion_reason"].to_dict()
    assert reasons["eso002"] in {"download_not_successful", "license_not_accepted"}
    assert reasons["eso003"] == "download_not_successful"
    # Metadata item yang tidak diunduh tetap tersimpan untuk audit lisensi.
    assert build_result.excluded.set_index("image_id").loc["eso002", "source_url"].startswith("https://")


def test_missing_and_corrupt_images_are_excluded(corpus_dir: Path, tmp_path: Path):
    corrupt = corpus_dir / "eso003.jpg"
    corrupt.write_bytes(b"bukan gambar")
    raw = make_raw(
        [
            make_row("eso001"),
            make_row("eso009", local_image_path="Datasets/Image/tidak-ada.jpg"),
            make_row("eso003"),
        ]
    )
    build_result = build(raw, corpus_dir)
    assert list(build_result.metadata["image_id"]) == ["eso001"]
    reasons = build_result.excluded.set_index("image_id")["exclusion_reason"].to_dict()
    assert reasons["eso009"] == "missing_image_file"
    assert reasons["eso003"] == "unreadable_image"


def test_fallback_lookup_by_image_id(corpus_dir: Path):
    """Path yang menunjuk ke mesin lain tetap ditemukan lewat nama <image_id>.<ext>."""
    raw = make_raw([make_row("eso002", local_image_path=r"D:\orang-lain\Image\eso002.jpg")])
    build_result = build(raw, corpus_dir)
    assert list(build_result.metadata["image_id"]) == ["eso002"]
    assert build_result.metadata.iloc[0]["local_image_path"].endswith("eso002.jpg")


def test_empty_text_metadata_is_excluded(corpus_dir: Path):
    raw = make_raw(
        [
            make_row("eso001"),
            make_row("eso002", title="", description="", object_name=""),
        ]
    )
    build_result = build(raw, corpus_dir)
    assert list(build_result.metadata["image_id"]) == ["eso001"]
    assert build_result.report["quality_checks"]["empty_text_metadata"] == 1


def test_duplicate_image_id_keeps_one(corpus_dir: Path):
    raw = make_raw([make_row("eso001"), make_row("eso001", title="Duplikat")])
    build_result = build(raw, corpus_dir)
    assert list(build_result.metadata["image_id"]) == ["eso001"]
    assert build_result.excluded.iloc[0]["exclusion_reason"] == "duplicate_image_id"


def test_duplicate_image_content_is_detected(corpus_dir: Path):
    raw = make_raw(
        [
            make_row("eso001"),
            make_row("eso002"),
        ]
    )
    # eso002 disalin identik dari eso001 -> checksum sama.
    (corpus_dir / "eso002.jpg").write_bytes((corpus_dir / "eso001.jpg").read_bytes())
    build_result = build(raw, corpus_dir)
    assert build_result.report["quality_checks"]["duplicate_image_contents"] == 1
    assert build_result.excluded.iloc[0]["exclusion_reason"] == "duplicate_image_content"


@pytest.mark.skipif(sys.platform != "win32", reason="tabrakan path case-insensitive hanya di Windows")
def test_two_ids_pointing_to_same_file_are_separated(corpus_dir: Path):
    raw = make_raw(
        [
            make_row("eso001", local_image_path="Datasets/Image/eso001.jpg"),
            make_row("_ESO001", local_image_path="Datasets/Image/eso001.jpg"),
        ]
    )
    build_result = build(raw, corpus_dir)
    assert list(build_result.metadata["image_id"]) == ["eso001"]
    assert build_result.excluded.iloc[0]["exclusion_reason"] == "duplicate_image_path"


def test_sampling_is_deterministic(corpus_dir: Path):
    rows = [make_row(f"eso{i:03d}") for i in range(1, 6)]
    for i in range(1, 6):
        write_image(corpus_dir, f"eso{i:03d}.jpg", (i, i, i))
    raw = make_raw(rows)
    first = build(raw, corpus_dir, max_corpus_size=3)
    second = build(raw, corpus_dir, max_corpus_size=3)
    assert list(first.metadata["image_id"]) == list(second.metadata["image_id"])
    assert len(first.metadata) == 3
    assert first.report["corpus"]["sampling_applied"] is True


def test_report_and_manifest_are_consistent(corpus_dir: Path):
    raw = make_raw([make_row("eso001"), make_row("eso002")])
    build_result = build(raw, corpus_dir)
    report = build_result.report
    assert report["corpus"]["documents"] == len(build_result.metadata) == len(build_result.manifest)
    assert report["corpus"]["unique_image_ids"] == len(build_result.metadata)
    assert set(build_result.manifest["image_id"]) == set(build_result.metadata["image_id"])
    assert build_result.manifest["sha256"].str.len().eq(64).all()
    assert report["corpus"]["width"]["max"] == 12
    assert report["corpus"]["height"]["max"] == 8


def test_metadata_path_is_normalized_to_disk_name(corpus_dir: Path):
    raw = make_raw([make_row("eso001", local_image_path="Datasets/Image/ESO001.jpg")])
    build_result = build(raw, corpus_dir)
    assert len(build_result.metadata) == 1
    assert build_result.metadata.iloc[0]["local_image_path"].endswith("eso001.jpg")
    assert build_result.report["quality_checks"]["case_corrected_paths"] == 1


def test_write_outputs_creates_all_files(corpus_dir: Path, tmp_path: Path):
    raw = make_raw([make_row("eso001"), make_row("eso002")])
    build_result = build(raw, corpus_dir)
    out_dir = tmp_path / "out"
    outputs = prep.write_outputs(build_result, out_dir, sample_size=1, seed=67)

    assert set(outputs) == {"metadata", "manifest", "excluded", "report", "sample"}
    assert len(pd.read_csv(outputs["metadata"])) == 2
    assert len(pd.read_csv(outputs["sample"])) == 1
    assert len(pd.read_csv(outputs["excluded"])) == 0
    report = json.loads(Path(outputs["report"]).read_text(encoding="utf-8"))
    assert report["corpus"]["documents"] == 2
    assert report["pipeline_version"] == prep.PIPELINE_VERSION


# ---------------------------------------------------------------------------
# Lapisan akses data untuk BM25 / CLIP / UI
# ---------------------------------------------------------------------------
@pytest.fixture()
def stored_corpus(corpus_dir: Path, tmp_path: Path):
    raw = make_raw(
        [
            make_row("eso001"),
            make_row("eso002", description="", object_name=""),
        ]
    )
    build_result = build(raw, corpus_dir)
    out_dir = tmp_path / "data"
    outputs = prep.write_outputs(build_result, out_dir, sample_size=1, seed=67)
    return outputs["metadata"], corpus_dir


def test_get_metadata_returns_row_with_image_path(stored_corpus):
    metadata_path, image_dir = stored_corpus
    record = metadata_store.get_metadata("eso001", path=metadata_path, image_dir=image_dir)
    assert record is not None
    assert record["title"] == "Title eso001"
    assert Path(record["image_path"]).is_file()
    assert record["has_image"] == "True"


def test_get_metadata_unknown_id_returns_none(stored_corpus):
    metadata_path, image_dir = stored_corpus
    assert metadata_store.get_metadata("tidak-ada", path=metadata_path, image_dir=image_dir) is None
    with pytest.raises(KeyError):
        metadata_store.get_image_path("tidak-ada", path=metadata_path, image_dir=image_dir)


def test_get_many_preserves_order_and_marks_missing(stored_corpus):
    metadata_path, image_dir = stored_corpus
    rows = metadata_store.get_many(
        ["eso002", "hilang", "eso001"], path=metadata_path, image_dir=image_dir
    )
    assert rows[0]["image_id"] == "eso002"
    assert rows[1] is None
    assert rows[2]["image_id"] == "eso001"


def test_documents_builds_index_text(stored_corpus):
    metadata_path, _ = stored_corpus
    docs = metadata_store.documents(path=metadata_path)
    assert [doc["image_id"] for doc in docs] == ["eso001", "eso002"]
    assert "Title eso001" in docs[0]["text"]
    assert "Galaxies" in docs[0]["text"]
    # Field kosong tidak meninggalkan spasi ganda atau artefak "nan".
    assert "nan" not in docs[1]["text"].lower()
    assert "  " not in docs[1]["text"]


def test_iter_images_yields_existing_files(stored_corpus):
    metadata_path, image_dir = stored_corpus
    pairs = list(metadata_store.iter_images(path=metadata_path, image_dir=image_dir))
    assert [image_id for image_id, _ in pairs] == ["eso001", "eso002"]
    assert all(Path(path).is_file() for _, path in pairs)


def test_enrich_results_merges_metadata(stored_corpus):
    metadata_path, image_dir = stored_corpus
    results = [
        {"image_id": "eso001", "score": 8.4, "method": "bm25"},
        {"image_id": "hilang", "score": 1.0, "method": "bm25"},
    ]
    enriched = metadata_store.enrich_results(results, path=metadata_path, image_dir=image_dir)
    assert enriched[0]["score"] == 8.4
    assert enriched[0]["found"] is True
    assert enriched[0]["has_image"] is True
    assert enriched[0]["title"] == "Title eso001"
    assert enriched[1]["found"] is False
    assert enriched[1]["score"] == 1.0


def test_validate_corpus_reports_missing_file(stored_corpus):
    metadata_path, image_dir = stored_corpus
    result = metadata_store.validate_corpus(path=metadata_path, image_dir=image_dir)
    assert result["ok"] is True

    (image_dir / "eso002.jpg").unlink()
    result = metadata_store.validate_corpus(path=metadata_path, image_dir=image_dir)
    assert result["ok"] is False
    assert result["missing_image_files"] == ["eso002"]


def test_missing_metadata_raises_helpful_error(tmp_path: Path):
    with pytest.raises(metadata_store.CorpusNotReadyError) as excinfo:
        metadata_store.load_metadata(tmp_path / "tidak-ada.csv")
    assert "prepare_corpus" in str(excinfo.value)


def test_build_document_text_skips_empty_fields():
    text = metadata_store.build_document_text(
        {"title": "Nebula", "description": "", "object_name": None, "category": "Nebulae"}
    )
    assert text == "Nebula \nNebulae"
