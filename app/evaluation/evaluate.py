"""Evaluation & pooling runner for AstroSeek BM25 vs CLIP benchmark.

Supports:
1. Generating pooling candidates (`--pool-out`) from BM25 and/or CLIP for qrels labeling.
2. Computing nDCG@K, MRR, MAP, Precision@K, and latency statistics from queries.csv + qrels.csv.
"""

from __future__ import annotations

import argparse
import csv
import json
import random
import statistics
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional, Sequence

from app.evaluation.metrics import evaluate_rankings

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_QUERIES_PATH = REPO_ROOT / "evaluation" / "queries.csv"
DEFAULT_QRELS_PATH = REPO_ROOT / "evaluation" / "qrels.csv"
DEFAULT_RESULTS_DIR = REPO_ROOT / "evaluation" / "results"
DEFAULT_SEED = 67


def set_global_seed(seed: int) -> None:
    """Fix random seeds for reproducible sampling and evaluation runs."""
    random.seed(seed)
    try:
        import numpy as np

        np.random.seed(seed)
    except ImportError:
        pass
    try:
        import torch

        torch.manual_seed(seed)
    except ImportError:
        pass


def load_queries(queries_path: Path) -> List[Dict[str, str]]:
    """Read evaluation/queries.csv with required columns query_id,query."""
    with Path(queries_path).open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        rows = [
            {"query_id": row["query_id"].strip(), "query": row["query"].strip()}
            for row in reader
            if row.get("query_id", "").strip() and row.get("query", "").strip()
        ]
    return rows


def load_qrels(qrels_path: Path) -> Dict[str, Dict[str, int]]:
    """Read evaluation/qrels.csv into {query_id: {image_id: relevance_int}}."""
    qrels: Dict[str, Dict[str, int]] = {}
    with Path(qrels_path).open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            qid = (row.get("query_id") or "").strip()
            img_id = (row.get("image_id") or "").strip()
            rel_raw = (row.get("relevance") or "").strip()
            if not qid or not img_id or not rel_raw:
                continue
            qrels.setdefault(qid, {})[img_id] = int(rel_raw)
    return qrels


def build_pooling_candidates(
    queries: Sequence[Dict[str, str]],
    searchers: Dict[str, Callable[[str, int], List[Dict[str, object]]]],
    pool_k: int = 10,
) -> List[Dict[str, str]]:
    """Run each available searcher and merge deduplicated (query_id, image_id) pairs for labeling."""
    rows: List[Dict[str, str]] = []
    for q in queries:
        qid = q["query_id"]
        qtext = q["query"]
        seen: Dict[str, List[str]] = {}
        for method_name, search_fn in searchers.items():
            hits = search_fn(qtext, pool_k)
            for hit in hits:
                img_id = str(hit["image_id"])
                seen.setdefault(img_id, []).append(method_name)
        for img_id, sources in seen.items():
            rows.append(
                {
                    "query_id": qid,
                    "query": qtext,
                    "image_id": img_id,
                    "pooled_from": "+".join(sorted(set(sources))),
                    "relevance": "",
                }
            )
    return rows


def run_method_benchmark(
    queries: Sequence[Dict[str, str]],
    search_fn: Callable[[str, int], List[Dict[str, object]]],
    qrels: Dict[str, Dict[str, int]],
    k_values: Iterable[int] = (5, 10),
    top_k: int = 10,
    warmup: bool = True,
) -> Dict[str, object]:
    """Measure ranking metrics and per-query latency for a single retrieval method."""
    if warmup and queries:
        search_fn(queries[0]["query"], top_k)

    rankings: Dict[str, List[str]] = {}
    latencies_ms: List[float] = []
    for q in queries:
        t0 = time.perf_counter()
        hits = search_fn(q["query"], top_k)
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)
        rankings[q["query_id"]] = [str(h["image_id"]) for h in hits]

    metrics = evaluate_rankings(rankings, qrels, k_values=k_values)
    sorted_lat = sorted(latencies_ms)
    p95_idx = min(len(sorted_lat) - 1, max(0, int(0.95 * (len(sorted_lat) - 1))))
    latency_stats = (
        {
            "mean_ms": round(statistics.mean(latencies_ms), 3),
            "median_ms": round(statistics.median(latencies_ms), 3),
            "p95_ms": round(sorted_lat[p95_idx], 3),
            "max_ms": round(max(latencies_ms), 3),
        }
        if latencies_ms
        else {}
    )
    return {
        "metrics": metrics,
        "latency": latency_stats,
    }


def _resolve_searchers(methods: Sequence[str]) -> Dict[str, Callable[[str, int], List[Dict[str, object]]]]:
    searchers: Dict[str, Callable[[str, int], List[Dict[str, object]]]] = {}
    if "bm25" in methods:
        from app.retrieval.bm25 import search_bm25

        searchers["bm25"] = search_bm25
    if "clip" in methods:
        from app.retrieval.clip import search_clip

        searchers["clip"] = search_clip
    return searchers


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Evaluate AstroSeek BM25 and CLIP retrieval.")
    parser.add_argument("--queries", type=Path, default=DEFAULT_QUERIES_PATH)
    parser.add_argument("--qrels", type=Path, default=DEFAULT_QRELS_PATH)
    parser.add_argument("--methods", nargs="+", default=["bm25"], choices=["bm25", "clip"])
    parser.add_argument("--top-k", type=int, default=10)
    parser.add_argument("--k-values", nargs="+", type=int, default=[5, 10])
    parser.add_argument("--pool-out", type=Path, default=None, help="Write pooling CSV for qrels annotation.")
    parser.add_argument("--out", type=Path, default=DEFAULT_RESULTS_DIR / "evaluation_summary.json")
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED, help="Random seed for reproducible runs.")
    args = parser.parse_args(argv)

    set_global_seed(args.seed)
    queries = load_queries(args.queries)
    searchers = _resolve_searchers(args.methods)

    if args.pool_out is not None:
        pool_rows = build_pooling_candidates(queries, searchers, pool_k=args.top_k)
        args.pool_out.parent.mkdir(parents=True, exist_ok=True)
        with args.pool_out.open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(
                f, fieldnames=["query_id", "query", "image_id", "pooled_from", "relevance"]
            )
            writer.writeheader()
            writer.writerows(pool_rows)
        print(f"Wrote {len(pool_rows)} pooling rows -> {args.pool_out}")
        return 0

    if not args.qrels.is_file():
        raise SystemExit(
            f"qrels file not found at {args.qrels}. Generate a pool first using --pool-out."
        )

    qrels = load_qrels(args.qrels)
    max_k = max(args.top_k, max(args.k_values))
    results: Dict[str, object] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "seed": args.seed,
        "queries_count": len(queries),
        "methods": {},
    }
    for method_name, fn in searchers.items():
        results["methods"][method_name] = run_method_benchmark(
            queries=queries,
            search_fn=fn,
            qrels=qrels,
            k_values=args.k_values,
            top_k=max_k,
        )

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
