"""Generate BM25 vs CLIP comparative evaluation charts from evaluation_summary.json."""

from __future__ import annotations

import argparse
import csv
import json
import shutil
from pathlib import Path
from typing import Dict, List, Optional, Sequence

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SUMMARY_PATH = REPO_ROOT / "evaluation" / "results" / "evaluation_summary.json"
DEFAULT_QUERIES_PATH = REPO_ROOT / "evaluation" / "queries.csv"
DEFAULT_OUT_PATH = REPO_ROOT / "evaluation" / "results" / "bm25_vs_clip_comparison.png"
FRONTEND_PUBLIC_CHART = REPO_ROOT / "frontend" / "public" / "bm25_vs_clip_comparison.png"


def load_query_labels(queries_path: Path) -> Dict[str, str]:
    labels: Dict[str, str] = {}
    with Path(queries_path).open("r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            qid = (row.get("query_id") or "").strip()
            qtext = (row.get("query") or "").strip()
            if qid and qtext:
                labels[qid] = qtext
    return labels


def generate_comparison_chart(
    summary_path: Path = DEFAULT_SUMMARY_PATH,
    queries_path: Path = DEFAULT_QUERIES_PATH,
    out_path: Path = DEFAULT_OUT_PATH,
) -> Path:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np

    data = json.loads(Path(summary_path).read_text(encoding="utf-8"))
    query_labels = load_query_labels(queries_path)

    bm25_summary = data["methods"]["bm25"]["metrics"]["summary"]
    clip_summary = data["methods"]["clip"]["metrics"]["summary"]
    bm25_lat = data["methods"]["bm25"]["latency"]
    clip_lat = data["methods"]["clip"]["latency"]

    bm25_pq = {r["query_id"]: r["ndcg@10"] for r in data["methods"]["bm25"]["metrics"]["per_query"]}
    clip_pq = {r["query_id"]: r["ndcg@10"] for r in data["methods"]["clip"]["metrics"]["per_query"]}

    qids = sorted(bm25_pq.keys(), key=lambda q: bm25_pq[q] - clip_pq.get(q, 0.0))

    fig = plt.figure(figsize=(15, 8.5), dpi=160)
    fig.patch.set_facecolor("#0F1219")
    gs = fig.add_gridspec(2, 2, width_ratios=[1.05, 1.45], height_ratios=[1.2, 1.0], wspace=0.28, hspace=0.35)

    bm25_color = "#7C91FF"
    clip_color = "#34D399"
    text_color = "#E8EAF0"
    muted_color = "#9CA3AF"
    grid_color = "#262B36"
    panel_bg = "#161A23"

    # Panel 1 (top-left): Overall Effectiveness Metrics
    ax1 = fig.add_subplot(gs[0, 0])
    ax1.set_facecolor(panel_bg)
    metric_keys = ["ndcg@5", "ndcg@10", "mrr", "map", "precision@10"]
    metric_labels = ["nDCG@5", "nDCG@10", "MRR", "MAP", "P@10"]
    bm25_vals = [bm25_summary[k] for k in metric_keys]
    clip_vals = [clip_summary[k] for k in metric_keys]

    x = np.arange(len(metric_labels))
    width = 0.36
    b1 = ax1.bar(x - width / 2, bm25_vals, width, label="BM25 (Leksikal)", color=bm25_color, zorder=3)
    b2 = ax1.bar(x + width / 2, clip_vals, width, label="CLIP + FAISS (Semantik)", color=clip_color, zorder=3)

    ax1.set_title("Efektivitas Retrieval (25 Kueri, 464 Qrels)", color=text_color, fontsize=11.5, fontweight="bold", pad=10)
    ax1.set_xticks(x)
    ax1.set_xticklabels(metric_labels, color=text_color, fontsize=9.5)
    ax1.set_ylim(0, 1.14)
    ax1.set_ylabel("Skor Metrik", color=muted_color, fontsize=9.5)
    ax1.tick_params(axis="y", colors=muted_color, labelsize=9)
    ax1.grid(axis="y", linestyle="--", alpha=0.5, color=grid_color, zorder=0)
    for spine in ax1.spines.values():
        spine.set_color(grid_color)
    ax1.legend(facecolor=panel_bg, edgecolor=grid_color, labelcolor=text_color, fontsize=8.5, loc="upper right")

    for bars in (b1, b2):
        for bar in bars:
            h = bar.get_height()
            ax1.text(
                bar.get_x() + bar.get_width() / 2,
                h + 0.02,
                f"{h:.2f}",
                ha="center",
                va="bottom",
                color=text_color,
                fontsize=8,
            )

    # Panel 2 (bottom-left): Latency Comparison
    ax2 = fig.add_subplot(gs[1, 0])
    ax2.set_facecolor(panel_bg)
    lat_keys = ["mean_ms", "median_ms", "p95_ms"]
    lat_labels = ["Mean", "Median", "P95"]
    bm25_lvals = [bm25_lat[k] for k in lat_keys]
    clip_lvals = [clip_lat[k] for k in lat_keys]

    x2 = np.arange(len(lat_labels))
    lb1 = ax2.bar(x2 - width / 2, bm25_lvals, width, label="BM25", color=bm25_color, zorder=3)
    lb2 = ax2.bar(x2 + width / 2, clip_lvals, width, label="CLIP + FAISS", color=clip_color, zorder=3)

    ax2.set_title("Perbandingan Latensi Kueri (ms — Lebih Rendah Lebih Baik)", color=text_color, fontsize=11, fontweight="bold", pad=10)
    ax2.set_xticks(x2)
    ax2.set_xticklabels(lat_labels, color=text_color, fontsize=9.5)
    ax2.set_ylabel("Latensi (ms)", color=muted_color, fontsize=9.5)
    ax2.set_ylim(0, max(clip_lvals) * 1.24)
    ax2.tick_params(axis="y", colors=muted_color, labelsize=9)
    ax2.grid(axis="y", linestyle="--", alpha=0.5, color=grid_color, zorder=0)
    for spine in ax2.spines.values():
        spine.set_color(grid_color)

    for bars in (lb1, lb2):
        for bar in bars:
            h = bar.get_height()
            ax2.text(
                bar.get_x() + bar.get_width() / 2,
                h + 0.6,
                f"{h:.2f}",
                ha="center",
                va="bottom",
                color=text_color,
                fontsize=8,
            )

    # Panel 3 (right, spanning both rows): Per-Query nDCG@10 Comparison
    ax3 = fig.add_subplot(gs[:, 1])
    ax3.set_facecolor(panel_bg)
    y = np.arange(len(qids))
    bar_h = 0.38
    ax3.barh(y + bar_h / 2, [bm25_pq[q] for q in qids], bar_h, label="BM25", color=bm25_color, zorder=3)
    ax3.barh(y - bar_h / 2, [clip_pq.get(q, 0.0) for q in qids], bar_h, label="CLIP + FAISS", color=clip_color, zorder=3)

    ytick_texts: List[str] = []
    for q in qids:
        short = query_labels.get(q, q)
        if len(short) > 28:
            short = short[:26] + "…"
        ytick_texts.append(f"{q} {short}")

    ax3.set_yticks(y)
    ax3.set_yticklabels(ytick_texts, color=text_color, fontsize=8)
    ax3.set_xlim(0, 1.08)
    ax3.set_xlabel("nDCG@10 per Kueri (diurutkan dari keunggulan CLIP → keunggulan BM25)", color=muted_color, fontsize=9)
    ax3.set_title("Perbandingan nDCG@10 per Kueri Uji (Q001–Q025)", color=text_color, fontsize=11.5, fontweight="bold", pad=10)
    ax3.tick_params(axis="x", colors=muted_color, labelsize=8.5)
    ax3.grid(axis="x", linestyle="--", alpha=0.5, color=grid_color, zorder=0)
    for spine in ax3.spines.values():
        spine.set_color(grid_color)

    fig.suptitle("AstroSeek — Evaluasi Komparatif BM25 vs CLIP + FAISS (8.149 Citra ESO)", color=text_color, fontsize=14, fontweight="bold", y=0.97)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, dpi=160, bbox_inches="tight", facecolor=fig.get_facecolor())
    plt.close(fig)
    if FRONTEND_PUBLIC_CHART.parent.is_dir() and out_path.resolve() != FRONTEND_PUBLIC_CHART.resolve():
        shutil.copy2(out_path, FRONTEND_PUBLIC_CHART)
    return out_path


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Plot BM25 vs CLIP evaluation results.")
    parser.add_argument("--summary", type=Path, default=DEFAULT_SUMMARY_PATH)
    parser.add_argument("--queries", type=Path, default=DEFAULT_QUERIES_PATH)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT_PATH)
    args = parser.parse_args(argv)
    saved = generate_comparison_chart(args.summary, args.queries, args.out)
    print(f"Saved comparison chart -> {saved}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
