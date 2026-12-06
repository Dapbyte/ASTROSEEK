"""Akses data korpus AstroSeek (metadata + berkas gambar).

Impor publik diselesaikan secara lazy agar ``python -m app.data.metadata_store``
tidak memuat modul dua kali:

    from app.data import get_metadata, documents, metadata_store
"""

from typing import Any

__all__ = [
    "CorpusNotReadyError",
    "DEFAULT_IMAGE_DIR",
    "DEFAULT_METADATA_PATH",
    "INDEX_TEXT_FIELDS",
    "build_document_text",
    "corpus_stats",
    "documents",
    "enrich_results",
    "get_image_path",
    "get_many",
    "get_metadata",
    "iter_images",
    "load_metadata",
    "resolve_image_dir",
    "resolve_metadata_path",
    "validate_corpus",
]


def __getattr__(name: str) -> Any:
    if name in __all__:
        from . import metadata_store

        return getattr(metadata_store, name)
    raise AttributeError(f"module {__name__!r} tidak punya atribut {name!r}")
