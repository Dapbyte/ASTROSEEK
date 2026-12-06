import json
from pathlib import Path

import faiss
import numpy as np

INDEX_FILENAME = "faiss.index"
MAPPING_FILENAME = "image_id_mapping.json"

def l2_normalize(vectors):
    vectors = np.ascontiguousarray(vectors, dtype="float32") # ini biar penyimpanan array di memori beruurtan
    if vectors.ndim == 1: #
        vectors = vectors.reshape(1, -1)
        # ini klaau ukuran vektornya 1D kita ubah jadi 2D karena FAISS butuh itu
    norms = np.linalg.norm(vectors, axis = 1, keepdims= True) # Norma L2 dari tiap embedding
    norms[norms == 0] = 1.0
    return vectors/norms

def build_flat_ip_index(embeddings):
    normalized = l2_normalize(embeddings)
    index = faiss.IndexFlatIP(normalized.shape[1]) # membuat index penyimpanan faiss 
    index.add(normalized)
    return index

def save_index(index, image_ids, index_dir):
    index_dir = Path(index_dir)
    index_dir.mkdir(parents=True, exist_ok=True)
    if index.ntotal != len(image_ids):
        raise ValueError(f"{index.ntotal} vektor != {len(image_ids)} image_id")
    faiss.write_index(index, str(index_dir / INDEX_FILENAME))
    with open(index_dir/MAPPING_FILENAME, "w", encoding="utf-8") as f:
        json.dump(list(image_ids), f)

def load_index(index_dir):
    index_dir = Path(index_dir)
    if not (index_dir / INDEX_FILENAME).exists():
        raise FileNotFoundError(
            f"Index belum ada di {index_dir}. Jalankna python -m app.indexing.build_clip_index"
        )
    index = faiss.read_index(str(index_dir / INDEX_FILENAME))
    with open(index_dir/MAPPING_FILENAME, "r", encoding="utf-8") as f:
        image_ids = json.load(f)
    if index.ntotal !=len(image_ids):
        raise ValueError("Index dan mapping tidak sinkron")
    return index, image_ids

def search_index(index, image_ids, query_vector, top_k = 10):
    if top_k <=0 or index.ntotal == 0:
        return []
    k = min(int(top_k), index.ntotal)
    scores, positions = index.search(l2_normalize(query_vector), k)
    return [
        (image_ids[int(p)], float(s)) for p, s in zip(positions[0], scores[0]) if p!=-1
    ]    
    