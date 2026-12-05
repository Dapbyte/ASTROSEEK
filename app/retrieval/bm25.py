"""Baseline lexical retrieval **BM25** untuk AstroSeek (tugas Anggota 3).

Modul ini mengimplementasikan seluruh jalur lexical retrieval secara mandiri
tanpa pustaka pihak ketiga pada inti algoritma:

1. **Prapemrosesan teks** yang konsisten antara dokumen dan kueri
   (:func:`preprocess`, :func:`normalize_text`, :func:`tokenize`).
2. **Indeks leksikal** (inverted index) yang memetakan ``image_id`` ke dokumen
   dan menyimpan frekuensi term serta panjang dokumen (:class:`BM25Index`).
3. **Peringkat BM25** (Okapi) dengan parameter ``k1`` dan ``b``.
4. **Fungsi pencarian** dengan kontrak keluaran yang sama seperti CLIP
   (:func:`search_bm25`)::

       [
           {"image_id": "eso1234a", "score": 8.42, "method": "bm25"},
           ...
       ]

Catatan penting yang perlu disampaikan ke anggota lain:

* Skor BM25 adalah **skor peringkat**, bukan probabilitas relevansi. Skalanya
  tidak sebanding dengan cosine similarity CLIP, sehingga perbandingan antar
  metode harus memakai metrik ranking (nDCG@K, MRR), bukan skor mentah.
* ``image_id`` adalah identitas dokumen yang stabil, bukan nomor baris CSV.

Rumus BM25 Okapi yang dipakai::

    score(D, Q) = Σ_q IDF(q) · ( f(q, D) · (k1 + 1) )
                             ─────────────────────────────────────
                             ( f(q, D) + k1 · (1 − b + b · |D| / avgdl) )

    IDF(q) = ln( 1 + (N − df(q) + 0.5) / (df(q) + 0.5) )

``IDF`` memakai bentuk yang dijepit ke nilai non-negatif secara alami
(``ln(1 + x) > 0`` untuk semua ``x > 0``) sehingga tidak ada bobot negatif.
"""

from __future__ import annotations

import argparse
import gzip
import json
import logging
import math
import re
import sys
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

logger = logging.getLogger("AstroSeek.bm25")

# ---------------------------------------------------------------------------
# Konfigurasi teks
# ---------------------------------------------------------------------------

#: Field metadata yang diindeks dan menggabungkan sinyal leksikal.
DEFAULT_TEXT_FIELDS: Tuple[str, ...] = ("title", "description", "object_name")

#: Bobot per field sebagai pengulangan token ("field boosting" sederhana).
#: Judul dan nama objek dianggap lebih informatif daripada deskripsi.
DEFAULT_FIELD_WEIGHTS: Dict[str, float] = {
    "title": 2.0,
    "object_name": 2.0,
    "description": 1.0,
}

#: Parameter default BM25 Okapi (umum dan lazim dipakai sebagai titik awal).
DEFAULT_K1: float = 1.5
DEFAULT_B: float = 0.75

#: Stopwords bahasa Inggris. Kata seperti "galaxy", "nebula", "star" TIDAK
#: dihapus karena merupakan istilah inti domain astronomi.
STOPWORDS = frozenset(
    """
    a an the and or but if then else when while for nor so yet
    of in on at to from by with without within into onto over under above below
    is are was were be been being am do does did doing done have has had having
    this that these those it its it's as at by he she they them their we you your
    i me my mine our ours us his her hers him
    will would shall should can could may might must
    not no nor only own same than too very
    s t d ll m o re ve y
    """.split()
)

#: Prefiks katalog astronomi yang lazim diikuti nomor, mis. "M 87",
#: "NGC 1234", "IC 443". Dipakai untuk menyatukan bentuk terpisah.
_CATALOG_PREFIXES = frozenset(
    {"m", "ngc", "ic", "eso", "sh2", "rcw", "hd", "hip", "pk", "pks", "3c", "abell"}
)

_URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
_EMAIL_RE = re.compile(r"\S+@\S+\.\S+")
_TOKEN_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
# Akhiran posesif bahasa Inggris (galaxy's -> galaxy) agar tidak menyisakan "s".
_POSSESSIVE_RE = re.compile(r"(?<=[a-z0-9])'s\b")

# Varian dash dan kutipan tipografis yang perlu dinormalkan lebih dulu.
_DASH_CHARS = "\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFE58\uFE63\uFF0D"
_QUOTE_CHARS = "\u2018\u2019\u201A\u201B\u2032\u2035"
_QUOTE_CHARS_D = "\u201C\u201D\u201E\u201F\u2033\u2036"


def _is_missing(value: Any) -> bool:
    """Deteksi nilai kosong/NaN, termasuk ``None``, ``float('nan')``,
    ``numpy.nan``, ``pandas.NA`` dan ``pandas.NaT``.

    Dibuat tanpa mengimpor numpy/pandas agar inti retrieval tetap bebas
    dependensi pihak ketiga.
    """
    if value is None:
        return True
    if isinstance(value, float) and math.isnan(value):
        return True
    if type(value).__name__ in {"NAType", "NaTType"}:
        return True
    try:
        result = value != value  # NaN/NaT tidak sama dengan dirinya sendiri
    except Exception:
        return False
    if isinstance(result, bool):
        return result
    try:
        return bool(result)
    except Exception:
        # pandas.NA: perbandingan mengembalikan <NA> yang tidak bisa di-bool.
        return True


# ---------------------------------------------------------------------------
# Prapemrosesan
# ---------------------------------------------------------------------------


def normalize_text(text: Any) -> str:
    """Lowercase, normalisasi Unicode, hapus URL/email, dan seragamkan tanda baca.

    Semua keputusan yang memengaruhi pencocokan term dikumpulkan di sini agar
    dokumen dan kueri diperlakukan identik.
    """
    if _is_missing(text):
        return ""

    value = unicodedata.normalize("NFKC", str(text)).lower()
    value = _URL_RE.sub(" ", value)
    value = _EMAIL_RE.sub(" ", value)
    value = value.translate({ord(ch): "-" for ch in _DASH_CHARS})
    value = value.translate({ord(ch): "'" for ch in _QUOTE_CHARS})
    value = value.translate({ord(ch): '"' for ch in _QUOTE_CHARS_D})
    value = _POSSESSIVE_RE.sub("", value)
    return value


def tokenize(text: Any) -> List[str]:
    """Tokenisasi ``text`` menjadi term alfanumerik (hiphen dipertahankan).

    Contoh:
        >>> tokenize("K2-18b & M 87, in NGC 1234!")
        ['k2-18b', 'm', '87', 'in', 'ngc', '1234']
    """
    return _TOKEN_RE.findall(normalize_text(text))


def _merge_catalog_tokens(tokens: Sequence[str]) -> List[str]:
    """Gabungkan prefiks katalog dan angka yang ditulis terpisah.

    Menangani dua gaya penulisan:

    * Terpisah spasi: ``["m", "87"] -> ["m87"]``, ``["ngc", "1234"] ->
      ["ngc1234"]``.
    * Terpisah hyphen: ``["m-87"] -> ["m87"]``, ``["ngc-1234"] ->
      ["ngc1234"]``.

    Bentuk gabungan ditambahkan tanpa menghapus token asli agar pencarian tetap
    toleran terhadap kedua gaya penulisan.
    """
    merged: List[str] = []
    for i, current in enumerate(tokens):
        if current in _CATALOG_PREFIXES and i + 1 < len(tokens) and tokens[i + 1].isdigit():
            merged.append(current + tokens[i + 1])
        if "-" in current:
            head, _, tail = current.partition("-")
            if head in _CATALOG_PREFIXES and tail.isdigit():
                merged.append(head + tail)
    return merged


def preprocess(text: Any, *, remove_stopwords: bool = True) -> List[str]:
    """Pipeline prapemrosesan lengkap yang konsisten untuk dokumen dan kueri.

    Tahapan (didokumentasikan juga di ``docs/bm25.md``):

    1. Normalisasi :func:`normalize_text` (termasuk membuang akhiran posesif
       `'s` sehingga "galaxy's" tidak menyisakan "s").
    2. Tokenisasi :func:`tokenize`.
    3. Penyatuan prefiks katalog + nomor (:func:`_merge_catalog_tokens`).
    4. Pembuangan stopwords bahasa Inggris.
    5. Pembuangan token satu karakter yang bukan angka (mis. sisa huruf noise).

    Token yang memuat angka (mis. ``m87``, ``k2-18b``, ``1234``) selalu
    dipertahankan agar nama objek penting tidak terhapus. Catatan keterbatasan:
    kelas spektral satu huruf (O/B/A/F/G/K) juga ikut dibuang; hal ini
    didokumentasikan di ``docs/bm25.md`` dan dapat ditinjau ulang.
    """
    tokens = tokenize(text)
    if not tokens:
        return []

    tokens = list(tokens) + _merge_catalog_tokens(tokens)

    if remove_stopwords:
        tokens = [t for t in tokens if t not in STOPWORDS]

    tokens = [t for t in tokens if (len(t) > 1 or t.isdigit())]
    return tokens


def document_tokens(
    record: Mapping[str, Any],
    text_fields: Sequence[str] = DEFAULT_TEXT_FIELDS,
    field_weights: Optional[Mapping[str, float]] = None,
) -> List[str]:
    """Bangun token dokumen dari beberapa field metadata.

    Setiap field diprapemrosesan terpisah lalu diulang sesuai bobotnya
    ("field boosting"). Pengulangan judul/nama objek membuat term penting lebih
    berpengaruh tanpa mengubah rumus BM25.

    Bobot dibulatkan ke bilangan bulat terdekat dan **wajib > 0**; bobot ``0``
    (atau negatif) mengecualikan field tersebut dari indeks. ``field_weights``
    bernilai ``None`` memakai :data:`DEFAULT_FIELD_WEIGHTS`.
    """
    weights = DEFAULT_FIELD_WEIGHTS if field_weights is None else field_weights
    tokens: List[str] = []
    for name in text_fields:
        raw = record.get(name)
        if _is_missing(raw):
            continue
        field_tokens = preprocess(raw)
        if not field_tokens:
            continue
        repeat = int(round(weights.get(name, 1.0)))
        if repeat <= 0:
            continue
        tokens.extend(field_tokens * repeat)
    return tokens


# ---------------------------------------------------------------------------
# Indeks BM25
# ---------------------------------------------------------------------------


@dataclass
class SearchResult:
    """Satu hasil retrieval. ``score`` adalah skor ranking, bukan probabilitas."""

    image_id: str
    score: float
    method: str = "bm25"

    def as_dict(self) -> Dict[str, Any]:
        return {"image_id": self.image_id, "score": self.score, "method": self.method}


@dataclass
class BM25Index:
    """Indeks leksikal + parameter BM25 yang dapat disimpan ke disk.

    Representasi internal memakai indeks dokumen bilangan bulat ``0..N-1`` yang
    dipetakan ke ``image_id`` melalui :attr:`doc_ids`.
    """

    k1: float = DEFAULT_K1
    b: float = DEFAULT_B
    text_fields: Tuple[str, ...] = DEFAULT_TEXT_FIELDS
    field_weights: Dict[str, float] = field(default_factory=lambda: dict(DEFAULT_FIELD_WEIGHTS))

    # Isi indeks (dibangun oleh :func:`build_index`).
    doc_ids: List[str] = field(default_factory=list)
    doc_lengths: List[int] = field(default_factory=list)
    avgdl: float = 0.0
    postings: Dict[str, Dict[int, int]] = field(default_factory=dict)
    doc_freq: Dict[str, int] = field(default_factory=dict)
    idf: Dict[str, float] = field(default_factory=dict)
    skipped_records: int = 0
    duplicate_records: int = 0

    # ------------------------------------------------------------------
    # Properti turunan
    # ------------------------------------------------------------------
    @property
    def size(self) -> int:
        """Jumlah dokumen di indeks."""
        return len(self.doc_ids)

    @property
    def vocabulary_size(self) -> int:
        return len(self.postings)

    # ------------------------------------------------------------------
    # Pencarian
    # ------------------------------------------------------------------
    def score_query(self, query: str) -> Dict[int, float]:
        """Hitung skor BM25 untuk setiap dokumen yang mengandung term kueri.

        Sesuai rumus :math:`Σ_q`, setiap **term unik** kueri dijumlahkan sekali;
        pengulangan kata pada kueri tidak menggandakan skor.
        """
        tokens = preprocess(query)
        scores: Dict[int, float] = {}
        if not tokens:
            return scores

        k1, b, avgdl = self.k1, self.b, self.avgdl
        if avgdl <= 0:
            return scores

        unique_terms = dict.fromkeys(tokens)
        for term in unique_terms:
            posting = self.postings.get(term)
            if not posting:
                continue
            idf = self.idf.get(term, 0.0)
            if idf <= 0:
                continue
            for doc_idx, tf in posting.items():
                length_norm = 1.0 - b + b * (self.doc_lengths[doc_idx] / avgdl)
                numerator = tf * (k1 + 1.0)
                denominator = tf + k1 * length_norm
                scores[doc_idx] = scores.get(doc_idx, 0.0) + idf * (numerator / denominator)
        return scores

    def search(self, query: str, top_k: int = 10) -> List[SearchResult]:
        """Kembalikan ``top_k`` dokumen teratas untuk ``query``.

        Peringkat deterministik: skor menurun, lalu ``image_id`` menaik sebagai
        pemecah seri.
        """
        if top_k <= 0:
            return []
        scores = self.score_query(query)
        if not scores:
            return []
        ordered = sorted(scores.items(), key=lambda item: (-item[1], self.doc_ids[item[0]]))
        return [
            SearchResult(image_id=self.doc_ids[idx], score=round(score, 6))
            for idx, score in ordered[:top_k]
        ]

    def search_dicts(self, query: str, top_k: int = 10) -> List[Dict[str, Any]]:
        """Bentuk :meth:`search` sebagai daftar dict sesuai kontrak integrasi."""
        return [r.as_dict() for r in self.search(query, top_k)]

    # ------------------------------------------------------------------
    # Persistensi
    # ------------------------------------------------------------------
    def to_dict(self) -> Dict[str, Any]:
        return {
            "version": 1,
            "k1": self.k1,
            "b": self.b,
            "text_fields": list(self.text_fields),
            "field_weights": dict(self.field_weights),
            "doc_ids": list(self.doc_ids),
            "doc_lengths": list(self.doc_lengths),
            "avgdl": self.avgdl,
            "postings": {term: {str(i): tf for i, tf in posting.items()} for term, posting in self.postings.items()},
            "doc_freq": dict(self.doc_freq),
            "idf": dict(self.idf),
            "skipped_records": self.skipped_records,
            "duplicate_records": self.duplicate_records,
        }

    def save(self, path: Path | str) -> Path:
        """Simpan indeks sebagai JSON (atau ``*.json.gz`` bila diakhiri ``.gz``)."""
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(self.to_dict(), ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if path.suffix == ".gz":
            with gzip.open(path, "wb") as handle:
                handle.write(payload)
        else:
            path.write_bytes(payload)
        return path

    @classmethod
    def from_dict(cls, data: Mapping[str, Any]) -> "BM25Index":
        postings = {
            str(term): {int(idx): int(tf) for idx, tf in posting.items()}
            for term, posting in data.get("postings", {}).items()
        }
        return cls(
            k1=float(data.get("k1", DEFAULT_K1)),
            b=float(data.get("b", DEFAULT_B)),
            text_fields=tuple(data.get("text_fields", DEFAULT_TEXT_FIELDS)),
            field_weights=dict(data.get("field_weights", DEFAULT_FIELD_WEIGHTS)),
            doc_ids=[str(x) for x in data.get("doc_ids", [])],
            doc_lengths=[int(x) for x in data.get("doc_lengths", [])],
            avgdl=float(data.get("avgdl", 0.0)),
            postings=postings,
            doc_freq={str(k): int(v) for k, v in data.get("doc_freq", {}).items()},
            idf={str(k): float(v) for k, v in data.get("idf", {}).items()},
            skipped_records=int(data.get("skipped_records", 0)),
            duplicate_records=int(data.get("duplicate_records", 0)),
        )

    @classmethod
    def load(cls, path: Path | str) -> "BM25Index":
        path = Path(path)
        if not path.exists():
            raise FileNotFoundError(f"Indeks BM25 tidak ditemukan: {path}")
        if path.suffix == ".gz":
            with gzip.open(path, "rb") as handle:
                data = json.loads(handle.read().decode("utf-8"))
        else:
            data = json.loads(path.read_text(encoding="utf-8"))
        return cls.from_dict(data)


def build_index(
    records: Iterable[Mapping[str, Any]],
    *,
    text_fields: Sequence[str] = DEFAULT_TEXT_FIELDS,
    field_weights: Optional[Mapping[str, float]] = None,
    k1: float = DEFAULT_K1,
    b: float = DEFAULT_B,
    id_field: str = "image_id",
    keep_empty: bool = True,
) -> BM25Index:
    """Bangun :class:`BM25Index` dari baris metadata korpus.

    Args:
        records: iterable baris metadata (mis. ``DataFrame.to_dict("records")``).
        text_fields: field yang diindeks.
        field_weights: bobot per field (pengulangan token).
        k1, b: parameter BM25 Okapi.
        id_field: nama kolom identitas dokumen.
        keep_empty: bila ``True`` (default), dokumen tanpa token tetap dimasukkan
            agar ``image_id`` tidak hilang dari pemetaan; bila ``False`` dokumen
            tersebut dilewati dan dicatat di :attr:`BM25Index.skipped_records`.

    Records tanpa ``image_id`` selalu dilewati.
    """
    doc_ids: List[str] = []
    doc_lengths: List[int] = []
    postings: Dict[str, Dict[int, int]] = {}
    seen_ids: set[str] = set()
    duplicate_ids = 0
    skipped = 0

    for record in records:
        raw_id = record.get(id_field)
        if _is_missing(raw_id):
            skipped += 1
            continue
        image_id = str(raw_id).strip()
        if not image_id:
            skipped += 1
            continue
        if image_id in seen_ids:
            duplicate_ids += 1
            continue
        seen_ids.add(image_id)

        tokens = document_tokens(record, text_fields, field_weights)
        if not tokens and not keep_empty:
            skipped += 1
            continue

        doc_idx = len(doc_ids)
        doc_ids.append(image_id)
        doc_lengths.append(len(tokens))

        term_counts: Dict[str, int] = {}
        for term in tokens:
            term_counts[term] = term_counts.get(term, 0) + 1
        for term, tf in term_counts.items():
            postings.setdefault(term, {})[doc_idx] = tf

    if duplicate_ids:
        logger.warning("Melewati %d image_id duplikat saat membangun indeks.", duplicate_ids)

    total_docs = len(doc_ids)
    avgdl = (sum(doc_lengths) / total_docs) if total_docs else 0.0
    doc_freq = {term: len(posting) for term, posting in postings.items()}
    idf = {
        term: math.log(1.0 + (total_docs - df + 0.5) / (df + 0.5))
        for term, df in doc_freq.items()
    }

    return BM25Index(
        k1=float(k1),
        b=float(b),
        text_fields=tuple(text_fields),
        field_weights=dict(DEFAULT_FIELD_WEIGHTS if field_weights is None else field_weights),
        doc_ids=doc_ids,
        doc_lengths=doc_lengths,
        avgdl=avgdl,
        postings=postings,
        doc_freq=doc_freq,
        idf=idf,
        skipped_records=skipped,
        duplicate_records=duplicate_ids,
    )


# ---------------------------------------------------------------------------
# Kontrak integrasi: search_bm25()
# ---------------------------------------------------------------------------

_INDEX_SINGLETON: Optional[BM25Index] = None


def default_index_path() -> Path:
    """Lokasi indeks default.

    Urutan: env ``ASTROSEEK_BM25_INDEX`` kemudian ``indexes/bm25/bm25_index.json``
    relatif terhadap root repositori.
    """
    import os

    override = os.getenv("ASTROSEEK_BM25_INDEX", "").strip()
    if override:
        return Path(override)
    repo_root = Path(__file__).resolve().parents[2]
    return repo_root / "indexes" / "bm25" / "bm25_index.json"


def get_index(path: Path | str | None = None) -> BM25Index:
    """Muat (dan cache) indeks BM25 default."""
    global _INDEX_SINGLETON
    if path is not None:
        return BM25Index.load(path)
    if _INDEX_SINGLETON is None:
        _INDEX_SINGLETON = BM25Index.load(default_index_path())
    return _INDEX_SINGLETON


def set_index(index: Optional[BM25Index]) -> None:
    """Ganti indeks global (dipakai pengujian dan integrasi antarmuka)."""
    global _INDEX_SINGLETON
    _INDEX_SINGLETON = index


def search_bm25(query: str, top_k: int = 10) -> List[Dict[str, Any]]:
    """Fungsi retrieval BM25 sesuai kontrak integrasi antarmuka.

    Mengembalikan daftar dict ``{"image_id", "score", "method"}`` terurut
    menurun. ``score`` adalah skor ranking BM25, **bukan** probabilitas.
    """
    index = get_index()
    return index.search_dicts(query, top_k=top_k)


# ---------------------------------------------------------------------------
# CLI: uji cepat sebuah kueri terhadap indeks tersimpan
# ---------------------------------------------------------------------------


def _main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Cari dengan indeks BM25 AstroSeek.")
    parser.add_argument("query", help="kueri teks")
    parser.add_argument("--index", default=None, help="path indeks (default: indexes/bm25/bm25_index.json)")
    parser.add_argument("--top-k", type=int, default=10)
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(message)s")
    index = BM25Index.load(args.index or default_index_path())
    results = index.search(args.query, top_k=args.top_k)
    if not results:
        print(f"Tidak ada hasil untuk: {args.query!r}")
        return 0
    print(f"Kueri: {args.query!r} | dokumen: {index.size} | top-{len(results)}")
    for rank, result in enumerate(results, start=1):
        print(f"{rank:>2}. {result.image_id:<14} score={result.score:.4f}")
    return 0


if __name__ == "__main__":
    sys.exit(_main())
