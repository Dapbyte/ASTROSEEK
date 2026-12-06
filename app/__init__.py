"""AstroSeek application package.

Komponen retrieval (BM25 dan CLIP) dikembangkan oleh anggota yang berbeda dan
disatukan pada antarmuka. Paket ini sengaja dibuat ringan agar setiap modul dapat
diimpor tanpa dependensi berat.
"""

__all__ = ["retrieval", "indexing"]
