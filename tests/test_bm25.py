"""Unit test komponen BM25 (tugas Anggota 3).

Mencakup preprocessing, pembangunan indeks, pemetaan ``image_id``, ranking BM25,
persistensi, kontrak keluaran, serta kasus tepi (kueri kosong, dokumen tanpa
metadata, duplikat, kueri tanpa kecocokan).

Jalankan::

    python -m pytest tests/test_bm25.py -v
"""

from __future__ import annotations

import math
from pathlib import Path

import pytest

from app.retrieval import bm25
from app.retrieval.bm25 import (
    BM25Index,
    build_index,
    document_tokens,
    preprocess,
    search_bm25,
    set_index,
    tokenize,
)

FIXTURES = Path(__file__).parent / "fixtures"
SAMPLE_METADATA = FIXTURES / "sample_metadata.csv"


# ---------------------------------------------------------------------------
# Prapemrosesan
# ---------------------------------------------------------------------------


def test_normalize_lowercases_and_strips_urls():
    raw = "Visit HTTPS://www.eso.org for the IMAGE of M87! Contact x@eso.org."
    normalized = bm25.normalize_text(raw)
    assert "eso.org" not in normalized
    assert "https" not in normalized
    assert "x@eso.org" not in normalized
    assert normalized == normalized.lower()


def test_tokenize_keeps_hyphenated_identifiers():
    assert tokenize("K2-18b and M 87 in NGC 1234!") == ["k2-18b", "and", "m", "87", "in", "ngc", "1234"]


def test_preprocess_merges_catalog_prefix_and_number():
    tokens = preprocess("NGC 1234 vs NGC1234 vs M 87")
    assert "ngc1234" in tokens
    assert "m87" in tokens


def test_preprocess_removes_stopwords_but_keeps_domain_terms():
    tokens = preprocess("the spiral galaxy and its star")
    assert "the" not in tokens
    assert "and" not in tokens
    assert "spiral" in tokens
    assert "galaxy" in tokens
    assert "star" in tokens


def test_preprocess_keeps_numeric_and_alphanumeric_tokens():
    tokens = preprocess("Observe 1234 objects like m87 and k2-18b")
    assert "1234" in tokens
    assert "m87" in tokens
    assert "k2-18b" in tokens


def test_preprocess_handles_none_and_nan():
    assert preprocess(None) == []
    assert preprocess(float("nan")) == []


def test_normalize_handles_unicode_nfkc_dash_and_quotes():
    # Ligatur dinormalkan NFKC
    assert bm25.normalize_text("\ufb00") == "ff"  # ﬀ -> ff
    normalized = bm25.normalize_text("M\u201387 \u201csmart\u201d quote \u2018x\u2019")
    assert "\u2013" not in normalized
    assert "\u201c" not in normalized and "\u201d" not in normalized
    assert "'" in normalized


def test_preprocess_strips_possessive():
    assert "s" not in preprocess("the galaxy's bright core")
    assert "galaxy" in preprocess("the galaxy's bright core")


def test_preprocess_merges_hyphenated_catalog_identifiers():
    for query in ["M-87", "M\u201387", "M 87", "M87"]:
        assert "m87" in preprocess(query), query
    assert "ngc1234" in preprocess("NGC-1234")


def test_preprocess_handles_pandas_missing_values():
    import numpy as np
    import pandas as pd

    assert preprocess(pd.NA) == []
    assert preprocess(pd.NaT) == []
    assert preprocess(np.nan) == []
    assert bm25.normalize_text(pd.NA) == ""
    assert bm25.normalize_text(pd.NaT) == ""


def test_document_tokens_weight_zero_excludes_field():
    record = {"title": "galaxy", "description": "nebula", "object_name": "M87"}
    tokens = document_tokens(record, field_weights={"title": 0, "description": 1, "object_name": 0})
    assert "galaxy" not in tokens
    assert "m87" not in tokens
    assert "nebula" in tokens


def test_document_tokens_applies_field_weights():
    record = {"title": "galaxy", "description": "a galaxy far away", "object_name": "M87"}
    tokens = document_tokens(record)
    # judul (bobot 2) dan object_name (bobot 2) diulang
    assert tokens.count("galaxy") >= 3  # 2 dari judul + 1 dari deskripsi
    assert tokens.count("m87") == 2


# ---------------------------------------------------------------------------
# Pembangunan indeks
# ---------------------------------------------------------------------------


def test_build_index_maps_documents_to_image_id():
    records = [
        {"image_id": "eso1", "title": "spiral galaxy", "description": "bright", "object_name": "M87"},
        {"image_id": "eso2", "title": "dark nebula", "description": "cold", "object_name": "Horsehead"},
    ]
    index = build_index(records)
    assert index.size == 2
    assert index.doc_ids == ["eso1", "eso2"]
    assert set(index.postings) >= {"spiral", "galaxy", "nebula", "m87"}


def test_build_index_skips_missing_and_duplicate_ids():
    records = [
        {"image_id": "a", "title": "one"},
        {"title": "no id"},
        {"image_id": "a", "title": "duplicate"},
        {"image_id": "b", "title": "two"},
    ]
    index = build_index(records)
    assert index.doc_ids == ["a", "b"]
    assert index.skipped_records == 1
    assert index.duplicate_records == 1


def test_build_index_keep_empty_keeps_id_mapping():
    records = [{"image_id": "empty", "title": None, "description": "", "object_name": None}]
    kept = build_index(records, keep_empty=True)
    assert kept.doc_ids == ["empty"]

    dropped = build_index(records, keep_empty=False)
    assert dropped.doc_ids == []
    assert dropped.skipped_records == 1


def test_index_average_document_length():
    records = [
        {"image_id": "a", "title": "one two three", "description": "", "object_name": ""},
        {"image_id": "b", "title": "one", "description": "", "object_name": ""},
    ]
    index = build_index(records, field_weights={"title": 1, "description": 1, "object_name": 1})
    assert index.doc_lengths == [3, 1]
    assert index.avgdl == pytest.approx(2.0)


# ---------------------------------------------------------------------------
# Ranking: bandingkan dengan implementasi referensi independen
# ---------------------------------------------------------------------------


def _reference_scores(
    docs: dict[str, str],
    query: str,
    k1: float,
    b: float,
) -> dict[str, float]:
    """Skor BM25 dihitung ulang dari nol sebagai referensi independen."""
    tokenized = {doc_id: preprocess(text) for doc_id, text in docs.items()}
    lengths = {doc_id: len(tokens) for doc_id, tokens in tokenized.items()}
    n = len(tokenized)
    avgdl = sum(lengths.values()) / n
    q_terms = list(dict.fromkeys(preprocess(query)))

    scores: dict[str, float] = {}
    for term in q_terms:
        df = sum(1 for tokens in tokenized.values() if term in tokens)
        if df == 0:
            continue
        idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
        for doc_id, tokens in tokenized.items():
            tf = tokens.count(term)
            if tf == 0:
                continue
            norm = 1 - b + b * lengths[doc_id] / avgdl
            scores[doc_id] = scores.get(doc_id, 0.0) + idf * (tf * (k1 + 1)) / (tf + k1 * norm)
    return scores


def test_scores_match_reference_formula():
    docs = {
        "d1": "apple banana apple",
        "d2": "apple cherry",
        "d3": "banana cherry cherry",
    }
    records = [{"image_id": doc_id, "title": text, "description": "", "object_name": ""} for doc_id, text in docs.items()]
    k1, b = 1.5, 0.75
    index = build_index(records, k1=k1, b=b, field_weights={"title": 1})

    for query in ["apple", "cherry", "banana apple", "apples"]:
        expected = _reference_scores(docs, query, k1, b)
        got = index.score_query(query)
        got_by_id = {index.doc_ids[i]: s for i, s in got.items()}
        assert set(got_by_id) == set(expected)
        for doc_id, value in expected.items():
            assert got_by_id[doc_id] == pytest.approx(value, rel=1e-9, abs=1e-9)


def test_ranking_order_prefers_more_and_shorter_documents():
    docs = {
        "long": "galaxy galaxy appears here with many extra unrelated filler words inside the description text",
        "short": "galaxy",
        "other": "nebula",
    }
    records = [{"image_id": k, "title": v, "description": "", "object_name": ""} for k, v in docs.items()]
    index = build_index(records, field_weights={"title": 1})
    results = index.search("galaxy", top_k=10)
    assert [r.image_id for r in results] == ["short", "long"]
    assert results[0].score > results[1].score


def test_query_with_no_match_returns_empty():
    index = build_index([{"image_id": "a", "title": "galaxy"}], field_weights={"title": 1})
    assert index.search("quasar") == []


def test_repeated_query_terms_do_not_change_score():
    index = build_index([{"image_id": "a", "title": "galaxy"}], field_weights={"title": 1})
    single = index.search_dicts("galaxy")
    repeated = index.search_dicts("galaxy galaxy galaxy")
    assert single[0]["score"] == pytest.approx(repeated[0]["score"])


def test_empty_query_returns_empty():
    index = build_index([{"image_id": "a", "title": "galaxy"}], field_weights={"title": 1})
    assert index.search("") == []
    assert index.search("the and of") == []


def test_top_k_is_respected_and_validated():
    records = [{"image_id": f"d{i}", "title": f"galaxy number {i}"} for i in range(5)]
    index = build_index(records)
    assert len(index.search("galaxy", top_k=3)) == 3
    assert index.search("galaxy", top_k=0) == []
    assert index.search("galaxy", top_k=-1) == []


def test_tie_break_is_deterministic_by_image_id():
    records = [
        {"image_id": "zeta", "title": "galaxy"},
        {"image_id": "alpha", "title": "galaxy"},
    ]
    index = build_index(records, field_weights={"title": 1})
    results = index.search("galaxy", top_k=2)
    assert [r.image_id for r in results] == ["alpha", "zeta"]


# ---------------------------------------------------------------------------
# Persistensi
# ---------------------------------------------------------------------------


def test_save_and_load_roundtrip(tmp_path):
    records = [{"image_id": "eso1", "title": "spiral galaxy", "object_name": "M87"}]
    index = build_index(records)
    path = tmp_path / "bm25_index.json"
    index.save(path)

    loaded = BM25Index.load(path)
    assert loaded.doc_ids == index.doc_ids
    assert loaded.k1 == index.k1
    assert loaded.b == index.b
    assert loaded.postings == index.postings
    assert loaded.idf == index.idf
    assert loaded.search_dicts("spiral galaxy") == index.search_dicts("spiral galaxy")


def test_save_and_load_gzip_roundtrip(tmp_path):
    records = [
        {"image_id": "eso1", "title": "spiral galaxy", "object_name": "M87"},
        {"image_id": "eso2", "title": "dark nebula", "object_name": "Horsehead"},
    ]
    index = build_index(records)
    path = tmp_path / "bm25_index.json.gz"
    index.save(path)
    assert path.exists()

    loaded = BM25Index.load(path)
    assert loaded.to_dict() == index.to_dict()
    assert loaded.search_dicts("nebula") == index.search_dicts("nebula")


def test_load_missing_index_raises(tmp_path):
    with pytest.raises(FileNotFoundError):
        BM25Index.load(tmp_path / "nope.json")


# ---------------------------------------------------------------------------
# Kontrak integrasi
# ---------------------------------------------------------------------------


def test_search_bm25_output_contract():
    records = [
        {"image_id": "eso1", "title": "spiral galaxy", "description": "", "object_name": ""},
        {"image_id": "eso2", "title": "dark nebula", "description": "", "object_name": ""},
    ]
    beta = build_index(records, field_weights={"title": 1})
    set_index(beta)
    try:
        results = search_bm25("spiral galaxy", top_k=5)
    finally:
        set_index(None)

    assert results, "harus ada hasil untuk kueri yang cocok"
    assert results[0]["image_id"] == "eso1"
    assert results[0]["score"] > 0
    assert results[0]["method"] == "bm25"
    for item in results:
        assert set(item) == {"image_id", "score", "method"}
        assert item["method"] == "bm25"
        assert isinstance(item["score"], float)
    # urutan menurun
    scores = [item["score"] for item in results]
    assert scores == sorted(scores, reverse=True)


def test_benchmark_reports_latency_and_memory():
    from app.indexing.benchmark_bm25 import benchmark_index, index_footprint

    index = build_index(
        [
            {"image_id": "eso1", "title": "spiral galaxy", "description": "bright", "object_name": "M87"},
            {"image_id": "eso2", "title": "dark nebula", "description": "cold", "object_name": "Horsehead"},
        ]
    )
    report = benchmark_index(index, ["galaxy", "nebula"], repeats=2, top_k=3)
    assert report["measurements"] == 4
    assert report["latency_ms"]["mean"] >= 0
    assert report["search_peak_memory_kib"] >= 0

    footprint = index_footprint(Path("tidak-ada.json"))
    assert footprint["index_bytes"] is None


# ---------------------------------------------------------------------------
# Integrasi dengan sample metadata (struktur kolom scraper)
# ---------------------------------------------------------------------------


def test_pipeline_with_sample_metadata():
    import pandas as pd

    frame = pd.read_csv(SAMPLE_METADATA, dtype=str)
    index = build_index(frame.to_dict("records"))

    assert index.size == len(frame)
    assert "eso0001a" in index.doc_ids

    results = index.search("spiral galaxy", top_k=5)
    ids = [r.image_id for r in results]
    assert "eso0001a" in ids  # judul mengandung "Spiral galaxy"

    # kueri nama objek dengan bentuk terpisah vs menempel
    for query in ["M 87", "M87", "M-87"]:
        assert "eso0010j" in [r.image_id for r in index.search(query, top_k=5)]

    # kueri khas CLIP (semantik) tetap punya jalur leksikal bila istilah muncul
    nebula_ids = [r.image_id for r in index.search("nebula", top_k=10)]
    assert {"eso0002b", "eso0006f"} <= set(nebula_ids)


# ---------------------------------------------------------------------------
# Skrip pembangun indeks: build_bm25.py (jalur CSV) dan CLI
# ---------------------------------------------------------------------------


def test_read_records_returns_all_rows():
    from app.indexing import build_bm25

    records = build_bm25.read_records(SAMPLE_METADATA)
    assert len(records) == 18
    assert records[0]["image_id"] == "eso0001a"


def test_build_from_metadata_writes_index(tmp_path):
    from app.indexing import build_bm25

    out = tmp_path / "bm25_index.json"
    index = build_bm25.build_from_metadata(SAMPLE_METADATA, out)
    assert out.exists()

    reloaded = BM25Index.load(out)
    assert reloaded.size == index.size
    assert reloaded.search_dicts("spiral galaxy") == index.search_dicts("spiral galaxy")


def test_build_bm25_cli(tmp_path):
    from app.indexing import build_bm25

    out = tmp_path / "cli_index.json"
    code = build_bm25._main(["--metadata", str(SAMPLE_METADATA), "--out", str(out)])
    assert code == 0
    assert BM25Index.load(out).size == 18


def test_discover_metadata_finds_datasets_file(tmp_path):
    from app.indexing import build_bm25

    datasets = tmp_path / "Datasets"
    datasets.mkdir()
    target = datasets / "metadata.csv"
    target.write_text("image_id,title\nx,hello world\n", encoding="utf-8")
    assert build_bm25.discover_metadata(tmp_path) == target

    empty = tmp_path / "empty"
    empty.mkdir()
    assert build_bm25.discover_metadata(empty) is None
