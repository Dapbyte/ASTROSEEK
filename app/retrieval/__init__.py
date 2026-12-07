"""Mesin retrieval AstroSeek.

- ``app.retrieval.bm25`` — baseline leksikal BM25 (Anggota 3).
- ``app.retrieval.clip`` — text-to-image CLIP + FAISS (Anggota 1).

Kedua metode mengembalikan struktur hasil yang sama
(``{"image_id", "score", "method"}``) sehingga antarmuka dan evaluasi dapat
memperlakukannya seragam. ``search_bm25`` dan ``search_clip`` diekspor malas
(*lazy*) agar memakai BM25 tidak perlu memuat dependensi berat CLIP
(torch/faiss) sampai benar-benar dipanggil.
"""

from typing import Any

__all__ = ["bm25", "clip", "search_bm25", "search_clip", "BM25Index"]

#: Nama dari modul BM25 yang boleh diakses langsung lewat paket ini.
_BM25_EXPORTS = {"search_bm25", "BM25Index", "build_index", "preprocess"}


def __getattr__(name: str) -> Any:  # pragma: no cover - dipakai secara implisit
    if name in _BM25_EXPORTS:
        from . import bm25

        return getattr(bm25, name)
    if name == "search_clip":
        from . import clip

        return clip.search_clip
    raise AttributeError(f"module {__name__!r} tidak punya atribut {name!r}")
