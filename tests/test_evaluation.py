"""Unit tests for ranking evaluation metrics and pooling pipeline."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.evaluation.evaluate import (
    build_pooling_candidates,
    load_qrels,
    load_queries,
    run_method_benchmark,
)
from app.evaluation.metrics import (
    average_precision,
    ndcg_at_k,
    precision_at_k,
    reciprocal_rank,
)


def test_ndcg_mrr_map_precision_exact_values():
    qrels = {"d1": 2, "d2": 1, "d3": 0}
    # Ideal order: d1 (2), d2 (1) -> nDCG = 1.0
    assert ndcg_at_k(["d1", "d2", "d3"], qrels, k=3) == pytest.approx(1.0)
    # Reversed order: d3 (0), d2 (1), d1 (2)
    assert ndcg_at_k(["d3", "d2", "d1"], qrels, k=3) < 1.0
    assert reciprocal_rank(["d3", "d2", "d1"], qrels) == pytest.approx(0.5)
    assert precision_at_k(["d1", "d3", "d2"], qrels, k=2) == pytest.approx(0.5)
    assert average_precision(["d1", "d3", "d2"], qrels) == pytest.approx((1.0 + 2.0 / 3.0) / 2.0)


def test_ndcg_returns_zero_when_no_relevant_docs():
    assert ndcg_at_k(["d1", "d2"], {"d1": 0, "d2": 0}, k=2) == 0.0
    assert reciprocal_rank(["d1", "d2"], {"d1": 0}) == 0.0


def test_pooling_deduplicates_across_methods():
    queries = [{"query_id": "Q001", "query": "spiral galaxy"}]
    searchers = {
        "bm25": lambda q, k: [{"image_id": "a", "score": 5.0}, {"image_id": "b", "score": 4.0}],
        "clip": lambda q, k: [{"image_id": "b", "score": 0.9}, {"image_id": "c", "score": 0.8}],
    }
    pool = build_pooling_candidates(queries, searchers, pool_k=2)
    by_id = {row["image_id"]: row["pooled_from"] for row in pool}
    assert set(by_id) == {"a", "b", "c"}
    assert by_id["b"] == "bm25+clip"


def test_load_queries_qrels_and_run_benchmark(tmp_path: Path):
    q_path = tmp_path / "queries.csv"
    q_path.write_text("query_id,query\nQ1,spiral galaxy\n", encoding="utf-8")
    r_path = tmp_path / "qrels.csv"
    r_path.write_text("query_id,image_id,relevance\nQ1,eso1,2\nQ1,eso2,0\n", encoding="utf-8")

    queries = load_queries(q_path)
    qrels = load_qrels(r_path)
    out = run_method_benchmark(
        queries=queries,
        search_fn=lambda q, k: [{"image_id": "eso1", "score": 10.0}],
        qrels=qrels,
        k_values=[5],
        top_k=5,
    )
    assert out["metrics"]["summary"]["ndcg@5"] == pytest.approx(1.0)
    assert out["metrics"]["summary"]["mrr"] == pytest.approx(1.0)
    assert out["latency"]["mean_ms"] >= 0.0
