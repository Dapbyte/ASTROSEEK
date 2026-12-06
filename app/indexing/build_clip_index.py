import argparse
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image

from app.retrieval.vector_search import build_flat_ip_index, save_index

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET_DIR = REPO_ROOT/"Datasets"
DEFAULT_IMAGE_DIR = DEFAULT_DATASET_DIR/"Image"
DEFAULT_OUT_DIR = REPO_ROOT/ "indexes" / "clip"

def find_dataset_csv(dataset_dir = DEFAULT_DATASET_DIR):
    cands = [p for p in sorted(Path(dataset_dir).glob("*.csv")) if "checkpoint" not in p.name.lower() and not p.name.lower().startswith("test_")]
    full = [p for p in cands if p.name.lower().startswith("full_")]
    if not (full or cands):
        raise FileNotFoundError(f"Tidak ada CSV di {dataset_dir}")
    return (full or cands)[0]

def resolve_image_path(row, image_dir):
    raw = row.get("local_image_path")
    if isinstance(raw, str) and raw.strip():
        as_is = Path(raw.strip())
        if as_is.is_file():
            return as_is
        by_name = Path(image_dir) / Path(raw.strip().replace("\\", "/")).name
        if by_name.is_file():
            return by_name
    for m in sorted(Path(image_dir).glob(f"{str(row.get('image_id', '')).strip()}.*")):
        if m.is_file():
            return m
    return None

def load_corpus(csv_path, image_dir, limit=None):
    df=pd.read_csv(csv_path, dtype=str, encoding="utf-8").dropna(subset=["image_id"])
    stats = {"rows": len(df)}
    before = len(df)
    df = df.drop_duplicates(subset="image_id", keep="first")
    stats["duplicates"] = before - len(df)
    if "download_status" in df.columns:
        mask = df["download_status"].fillna("").str.strip() == "downloaded"
        stats["not_downloaded"] = int((~mask).sum())
        df = df[mask]
    df = df.sort_values("image_id").reset_index(drop=True)
    items, missing = [], 0
    for _, row in df.iterrows():
        path = resolve_image_path(row, image_dir)
        if path is None:
            missing += 1
            continue
        items.append((str(row["image_id"]).strip(), path))
        if limit is not None and len(items) >= limit:
            break
    stats["file_missing"] = missing
    return items, stats

def load_cache(path, model_name):
    if not path.exists():
        return {}
    try: 
        with np.load(path, allow_pickle=False) as d:
            if str(d["model_name"]) != model_name:
                return {}
            return {str(i): v for i, v in zip(d["ids"], d["vectors"])}
    except Exception as exc:
        print(f"[cache] rusak ({exc}), mulai ulang")
        return {}
    
def save_cache(path, cache, mode_name):
    if not cache:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name("embeddings_cache.tmp.npz")
    np.savez(tmp, ids=np.array(list(cache.keys())), vectors=np.vstack(list(cache.values())).astype("float32"), model_name=np.array(mode_name))
    os.replace(tmp, path)

def run_build(csv_path, image_dir, out_dir, encoder, batch_size=32, limit=None, save_every_batches=20, rebuild=False):
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    t0 = time.perf_counter()
    items, stats = load_corpus(csv_path, image_dir, limit)
    if not items:
        raise RuntimeError("Tidak ada gambar valid. Cek CSV dan folder gambar")
    print(f"[data] {csv_path} | baris ={stats['rows']} file_hilang={stats['file_missing']} siap = {len(items)}")

    cache_path = out_dir / "embeddings_cache.npz"
    cache = {} if rebuild else load_cache(cache_path, encoder.model_name)
    todo = [(i, p) for i, p in items if i not in cache]

    from tqdm import tqdm
    failed, batches = [], 0
    bar = tqdm(total=len(todo), desc="Image embedding", unit="img")
    for start in range(0, len(todo), batch_size):
        images, ids = [], []
        for image_id, path in todo[start:start + batch_size]:
            try:
                with Image.open(path) as im:
                    images.append(im.convert("RGB"))
                ids.append(image_id)
            except Exception as exc: 
                failed.append(f"{image_id}\t{path}\t{path}\t{type(exc).__name__}: {exc}")
        if images:
            for image_id, vec in zip(ids, encoder.encode_images(images, batch_size=batch_size)):
                cache[image_id] = vec
        bar.update(len(todo[start:start + batch_size]))
        batches += 1
        if batches % save_every_batches == 0:
            save_cache(cache_path, cache, encoder.model_name)
    bar.close()
    save_cache(cache_path, cache, encoder.model_name)

    final_ids = [i for i, _ in items if i in cache]
    embeddings = np.vstack([cache[i] for i in final_ids]).astype("float32")
    save_index(build_flat_ip_index(embeddings), final_ids, out_dir)
    if failed:
        (out_dir/"failed_images.txt").write_text("\n".join(failed), encoding="utf-8")

    summary = {
        "model_name": encoder.model_name, 
        "embedding_dim": int(embeddings.shape[1]),
        "num_images": len(final_ids),
        "num_failed_images": len(failed), 
        "index_type": "IndexFlatIP (cosine, L2-normalized)",
        "built_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "build_seconds": round(time.perf_counter() - t0, 1),
        "faiss_index_mb": round((out_dir / "faiss.index").stat().st_size/1024/1024, 2),
    }
    with open(out_dir/"clip_config.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print("[done]", json.dumps(summary, indent=2))
    return summary

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--csv", type=Path, default=None)
    p.add_argument("--limit", type=int, default=None)
    p.add_argument("--batch-size", type=int, default=32)
    p.add_argument("--rebuild", action="store_true")
    a = p.parse_args()

    from app.retrieval.clip import CLIPEncoder
    encoder = CLIPEncoder()
    print(f"[model] {encoder.model_name} | device = {encoder.device}")
    run_build(a.csv or find_dataset_csv(), DEFAULT_IMAGE_DIR, DEFAULT_OUT_DIR, encoder, batch_size=a.batch_size, limit=a.limit, rebuild=a.rebuild)

if __name__ == "__main__":
    main()