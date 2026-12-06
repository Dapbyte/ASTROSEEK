import argparse
import statistics
import time
from pathlib import Path

import pandas as pd
import psutil

from app.indexing.build_clip_index import find_dataset_csv
from app.retrieval.clip import DEFAULT_INDEX_DIR, REPO_ROOT, ClipSearcher

QUERIES = [
    "spiral galaxy", "Orion Nebula", "Milky Way over a telescope at night",
    "globular star cluster", "planetary nebula", "dark nebula with dust clouds",
    "supernova remnant", "Very Large Telescope dome under starry sky",
    "red glowing gas cloud", "ALMA antennas", "galaxy collision",
    "image of a planet-forming disc",
]


def rss_mb():
    return psutil.Process().memory_info().rss / 1024 / 1024


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--query", default=None)
    p.add_argument("-k", "--top-k", type=int, default=5)
    p.add_argument("--prompt", default="{}", help='mis. "a photo of {}"')
    p.add_argument("--tag", default="polos")
    a = p.parse_args()

    meta = pd.read_csv(find_dataset_csv(), dtype=str).drop_duplicates("image_id").set_index("image_id")

    mem0 = rss_mb()
    t0 = time.perf_counter()
    searcher = ClipSearcher(DEFAULT_INDEX_DIR, prompt_template=a.prompt)
    _ = searcher.encoder  # paksa model dimuat sekarang
    load_s = time.perf_counter() - t0
    mem1 = rss_mb()

    queries = [a.query] if a.query else QUERIES
    searcher.search(queries[0], a.top_k)  # warm-up, tidak dihitung

    rows, lat = [], []
    for q in queries:
        t = time.perf_counter()
        res = searcher.search(q, a.top_k)
        ms = (time.perf_counter() - t) * 1000
        lat.append(ms)
        print(f"\n=== {q!r} ({ms:.1f} ms)")
        for rank, r in enumerate(res, 1):
            title = meta.loc[r["image_id"], "title"] if r["image_id"] in meta.index else "?"
            print(f"  {rank:>2}. {r['score']:.4f}  {r['image_id']:<14} {title}")
            rows.append({"query": q, "rank": rank, "image_id": r["image_id"],
                         "score": r["score"], "title": title, "latency_ms": ms})

    cfg = searcher.config
    print("\n===== RINGKASAN =====")
    print(f"Model           : {cfg.get('model_name')}")
    print(f"Jumlah gambar   : {searcher.index.ntotal} (dim={searcher.index.d})")
    print(f"Waktu muat model: {load_s:.1f} s")
    print(f"Latensi kueri   : mean={statistics.mean(lat):.1f} ms | median={statistics.median(lat):.1f} ms | max={max(lat):.1f} ms")
    print(f"Ukuran index    : {cfg.get('faiss_index_mb')} MB")
    print(f"Memori proses   : {mem1:.0f} MB (naik {mem1 - mem0:.0f} MB)")

    out = REPO_ROOT / "output"
    out.mkdir(exist_ok=True)
    pd.DataFrame(rows).to_csv(out / f"clip_check_{a.tag}.csv", index=False, encoding="utf-8")
    print(f"Disimpan: {out / f'clip_check_{a.tag}.csv'}")


if __name__ == "__main__":
    main()