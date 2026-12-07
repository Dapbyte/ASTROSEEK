"""Standard ranking evaluation metrics for AstroSeek (nDCG@K, MRR, P@K, MAP)."""

from __future__ import annotations

import math
from typing import Dict, Iterable, List, Sequence


def dcg_at_k(relevances: Sequence[int | float], k: int) -> float:
    """Compute Discounted Cumulative Gain at rank k using log2(i + 1) discount."""
    if k <= 0:
        return 0.0
    total = 0.0
    for idx, rel in enumerate(relevances[:k], start=1):
        if rel > 0:
            total += (2.0 ** float(rel) - 1.0) / math.log2(idx + 1)
    return total


def ndcg_at_k(
    ranked_ids: Sequence[str],
    qrels_for_query: Dict[str, int],
    k: int,
) -> float:
    """Compute Normalized DCG@k for one query given graded relevance judgments."""
    if k <= 0 or not qrels_for_query:
        return 0.0
    gains = [max(0, int(qrels_for_query.get(doc_id, 0))) for doc_id in ranked_ids[:k]]
    actual_dcg = dcg_at_k(gains, k)
    ideal_gains = sorted((max(0, int(v)) for v in qrels_for_query.values()), reverse=True)
    ideal_dcg = dcg_at_k(ideal_gains, k)
    if ideal_dcg <= 0.0:
        return 0.0
    return actual_dcg / ideal_dcg


def reciprocal_rank(
    ranked_ids: Sequence[str],
    qrels_for_query: Dict[str, int],
    min_relevant_grade: int = 1,
) -> float:
    """Compute Reciprocal Rank of the first document with relevance >= min_relevant_grade."""
    for idx, doc_id in enumerate(ranked_ids, start=1):
        if int(qrels_for_query.get(doc_id, 0)) >= min_relevant_grade:
            return 1.0 / idx
    return 0.0


def precision_at_k(
    ranked_ids: Sequence[str],
    qrels_for_query: Dict[str, int],
    k: int,
    min_relevant_grade: int = 1,
) -> float:
    """Compute Precision@k for one query."""
    if k <= 0:
        return 0.0
    hits = sum(
        1
        for doc_id in ranked_ids[:k]
        if int(qrels_for_query.get(doc_id, 0)) >= min_relevant_grade
    )
    return hits / float(k)


def average_precision(
    ranked_ids: Sequence[str],
    qrels_for_query: Dict[str, int],
    min_relevant_grade: int = 1,
) -> float:
    """Compute Average Precision (AP) over all relevant items in qrels_for_query."""
    total_relevant = sum(
        1 for rel in qrels_for_query.values() if int(rel) >= min_relevant_grade
    )
    if total_relevant == 0:
        return 0.0
    hits = 0
    precision_sum = 0.0
    for idx, doc_id in enumerate(ranked_ids, start=1):
        if int(qrels_for_query.get(doc_id, 0)) >= min_relevant_grade:
            hits += 1
            precision_sum += hits / float(idx)
    return precision_sum / float(total_relevant)


def evaluate_rankings(
    rankings_by_query: Dict[str, Sequence[str]],
    qrels: Dict[str, Dict[str, int]],
    k_values: Iterable[int] = (5, 10),
) -> Dict[str, object]:
    """Aggregate nDCG@K, MRR, MAP, and P@K across all judged queries."""
    ks = sorted({int(k) for k in k_values if int(k) > 0})
    per_query: List[Dict[str, object]] = []

    for query_id, query_qrels in sorted(qrels.items()):
        ranked = list(rankings_by_query.get(query_id, []))
        row: Dict[str, object] = {
            "query_id": query_id,
            "mrr": round(reciprocal_rank(ranked, query_qrels), 6),
            "map": round(average_precision(ranked, query_qrels), 6),
        }
        for k in ks:
            row[f"ndcg@{k}"] = round(ndcg_at_k(ranked, query_qrels, k), 6)
            row[f"precision@{k}"] = round(precision_at_k(ranked, query_qrels, k), 6)
        per_query.append(row)

    n = len(per_query)
    summary: Dict[str, float] = {}
    if n > 0:
        summary["mrr"] = round(sum(float(r["mrr"]) for r in per_query) / n, 6)
        summary["map"] = round(sum(float(r["map"]) for r in per_query) / n, 6)
        for k in ks:
            summary[f"ndcg@{k}"] = round(
                sum(float(r[f"ndcg@{k}"]) for r in per_query) / n, 6
            )
            summary[f"precision@{k}"] = round(
                sum(float(r[f"precision@{k}"]) for r in per_query) / n, 6
            )

    return {
        "num_queries": n,
        "k_values": ks,
        "summary": summary,
        "per_query": per_query,
    }
