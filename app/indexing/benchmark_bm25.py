"""Benchmark latensi pencarian dan ukuran indeks BM25 (tugas Anggota 3).

Bagian E jobdesc Anggota 3 meminta pengukuran **waktu pencarian** dan
**kebutuhan memori indeks**. Skrip ini mengukur keduanya secara konsisten:

* **Ukuran indeks**: ukuran berkas indeks di disk (byte) dan jumlah term.
* **Latensi kueri**: rata-rata, median, dan p95 dari sejumlah pengulangan.
* **Memori pencarian**: puncak alokasi memori (*peak*) saat menjalankan kueri,
  diukur dengan :mod:`tracemalloc`.

Contoh::

    python -m app.indexing.benchmark_bm25 --index indexes/bm25/bm25_index.json --repeats 5

Gunakan kueri yang sama seperti evaluasi bersama CLIP agar perbandingan adil.
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
import tracemalloc
from pathlib import Path
from typing import Dict, List, Optional, Sequence

from app.retrieval.bm25 import BM25Index, default_index_path

#: Kueri contoh. Anggota 4 sebaiknya mengganti dengan query set resmi (>= 20).
DEFAULT_QUERIES: Sequence[str] = (
    "spiral galaxy",
    "carina nebula",
    "globular cluster omega centauri",
    "exoplanet transiting red dwarf",
    "mars opposition polar ice caps",
    "horsehead nebula infrared",
    "m87 black hole",
    "tarantula nebula star formation",
    "pleiades open cluster",
    "andromeda galaxy m31",
    "gravitational lens galaxy cluster",
    "comet tail structure",
)


def benchmark_index(
    index: BM25Index,
    queries: Sequence[str],
    repeats: int = 5,
    top_k: int = 10,
) -> Dict[str, object]:
    """Jalankan ``queries`` berulang dan kembalikan statistik latensi & memori."""
    top_k = max(1, int(top_k))
    repeats = max(1, int(repeats))

    tracemalloc.start()
    warmup = index.search_dicts(queries[0] if queries else "", top_k=top_k)
    _, peak_bytes = tracemalloc.get_traced_memory()

    latencies_ms: List[float] = []
    for _ in range(repeats):
        for query in queries:
            start = time.perf_counter()
            index.search_dicts(query, top_k=top_k)
            latencies_ms.append((time.perf_counter() - start) * 1000.0)

    current_bytes, peak_bytes = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    ordered = sorted(latencies_ms)
    p95_index = min(len(ordered) - 1, int(round(0.95 * (len(ordered) - 1)))) if ordered else 0

    return {
        "queries": len(queries),
        "repeats": repeats,
        "top_k": top_k,
        "measurements": len(latencies_ms),
        "latency_ms": {
            "mean": round(statistics.fmean(latencies_ms), 4) if latencies_ms else 0.0,
            "median": round(statistics.median(latencies_ms), 4) if latencies_ms else 0.0,
            "p95": round(ordered[p95_index], 4) if ordered else 0.0,
            "min": round(min(latencies_ms), 4) if latencies_ms else 0.0,
            "max": round(max(latencies_ms), 4) if latencies_ms else 0.0,
        },
        "search_peak_memory_kib": round(peak_bytes / 1024.0, 2),
        "warmup_hits": len(warmup),
    }


def index_footprint(index_path: Path) -> Dict[str, object]:
    """Informasi ukuran berkas indeks di disk."""
    if not index_path.exists():
        return {"index_path": str(index_path), "index_bytes": None, "index_kib": None}
    size = index_path.stat().st_size
    return {
        "index_path": str(index_path),
        "index_bytes": size,
        "index_kib": round(size / 1024.0, 2),
    }


def _main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Benchmark BM25 AstroSeek.")
    parser.add_argument("--index", default=None, help="path indeks (default: indexes/bm25/bm25_index.json)")
    parser.add_argument("--queries", default=None, help="daftar kueri dipisah ';'")
    parser.add_argument("--repeats", type=int, default=5)
    parser.add_argument("--top-k", type=int, default=10)
    args = parser.parse_args(argv)

    index_path = Path(args.index) if args.index else default_index_path()
    index = BM25Index.load(index_path)
    queries = (
        [q.strip() for q in args.queries.split(";") if q.strip()]
        if args.queries
        else list(DEFAULT_QUERIES)
    )

    report = {
        "corpus": {
            "documents": index.size,
            "vocabulary": index.vocabulary_size,
            "avg_doc_length": round(index.avgdl, 3),
            "k1": index.k1,
            "b": index.b,
        },
        **index_footprint(index_path),
        "search": benchmark_index(index, queries, repeats=args.repeats, top_k=args.top_k),
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(_main())
