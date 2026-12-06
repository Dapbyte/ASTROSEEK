"""Skrip pembangunan indeks offline.

- ``app.indexing.build_bm25`` — membangun indeks BM25 dari metadata korpus
  (Anggota 3).
- ``app.indexing.build_clip_index`` — membangun indeks CLIP + FAISS (Anggota 1).
"""

__all__ = ["build_bm25", "build_clip_index"]
