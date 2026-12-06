import json
from functools import lru_cache
from pathlib import Path

import numpy as np

from app.retrieval.vector_search import l2_normalize, load_index, search_index

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_INDEX_DIR = REPO_ROOT / "indexes" / "clip"
DEFAULT_MODEL_NAME = "openai/clip-vit-base-patch32"

class CLIPEncoder:
    def __init__(self, model_name=DEFAULT_MODEL_NAME, device=None):
        import torch
        from transformers import CLIPModel, CLIPProcessor

        self._torch = torch
        self.model_name = model_name
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        self.model = CLIPModel.from_pretrained(model_name).to(self.device).eval()
        self.processor = CLIPProcessor.from_pretrained(model_name)

    def encode_texts(self, texts, batch_size=64):
        if not texts:
            return np.empty((0, 512), dtype="float32")
        out = []
        with self._torch.inference_mode():
            for i in range(0, len(texts), batch_size):
                inputs = self.processor(
                    text=list(texts[i:i + batch_size]), return_tensors="pt", padding=True, truncation=True, max_length=77,
                )
                inputs = {k: v.to(self.device) for k, v in inputs.items()}
                out.append(self.model.get_text_features(**inputs).float().cpu().numpy())
        return l2_normalize(np.vstack(out))

    def encode_images(self, images, batch_size = 32):
        if not images:
            return np.empty((0, 512), dtype="float32")
        
        out = []
        with self._torch.inference_mode():
            for i in range(0, len(images), batch_size):
                inputs = self.processor(images=list(images[i:i + batch_size]), return_tensors="pt")
                inputs = {k: v.to(self.device) for k, v in inputs.items()}
                out.append(self.model.get_image_features(**inputs).float().cpu().numpy())
        return l2_normalize(np.vstack(out))

class ClipSearcher:
    def __init__(self, index_dir=DEFAULT_INDEX_DIR, encoder = None, prompt_template="{}"):
        self.index_dir = Path(index_dir)
        self.index, self.images_ids = load_index(self.index_dir)
        self._encoder = encoder
        self.prompt_template = prompt_template

    @property
    def config(self):
        path = self.index_dir/"clip_config.json"
        return json.load(open(path, encoding="utf-8")) if path.exists() else {}

    @property
    def encoder(self):
        if self._encoder is None:
            self._encoder = CLIPEncoder(self.config.get("model_name", DEFAULT_MODEL_NAME))
        return self._encoder

    def search(self, query, top_k=10):
        query = (query or "").strip()
        if not query:
            return []
        vec = self.encoder.encode_texts([self.prompt_template.format(query)])
        hits = search_index(self.index, self.images_ids, vec, top_k)
        return [{"image_id": i, "score": s, "method": "clip"} for i, s in hits]

@lru_cache(maxsize=1)
def _default_searcher():
    return ClipSearcher()

def search_clip(query, top_k=10):
    #Buat kakak anggota 3 dan 4 alias UI dan eval
    return _default_searcher().search(query, top_k)
