"""Bangun indeks leksikal BM25 dari metadata korpus (tugas Anggota 3).

Contoh pemakaian::

    # dari metadata hasil scraper Anggota 2
    python -m app.indexing.build_bm25 --metadata Datasets/metadata.csv

    # eksplisit
    python -m app.indexing.build_bm25 \
        --metadata Datasets/metadata.csv \
        --out indexes/bm25/bm25_index.json \
        --k1 1.5 --b 0.75 \
        --fields title description object_name

Skrip ini membaca CSV metadata (kolom mengikuti ``ALL_DATASET_COLUMNS`` scraper),
membangun indeks inverted beserta statistik IDF, lalu menyimpannya ke disk agar
tidak perlu dibangun ulang setiap kali aplikasi dijalankan.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path
from typing import Any, List, Mapping, Optional, Sequence

from app.retrieval.bm25 import (
    DEFAULT_B,
    DEFAULT_K1,
    DEFAULT_TEXT_FIELDS,
    BM25Index,
    build_index,
    default_index_path,
)

logger = logging.getLogger("AstroSeek.build_bm25")

#: Lokasi metadata yang dicoba bila ``--metadata`` tidak diberikan.
_CANDIDATE_METADATA = (
    "Datasets/metadata.csv",
    "Datasets/full_metadata.csv",
    "Datasets/test_metadata.csv",
    "Datasets/metadata_checkpoint.csv",
)


def discover_metadata(repo_root: Path) -> Optional[Path]:
    """Cari file metadata korpus pada lokasi yang lazim."""
    for relative in _CANDIDATE_METADATA:
        candidate = repo_root / relative
        if candidate.is_file():
            return candidate
    # fallback: file csv apa pun di Datasets/ yang mengandung "metadata"
    datasets = repo_root / "Datasets"
    if datasets.is_dir():
        matches = sorted(datasets.glob("*metadata*.csv"))
        if matches:
            return matches[0]
    return None


def read_records(metadata_path: Path) -> List[dict]:
    """Baca CSV metadata menjadi daftar dict, semua nilai sebagai string."""
    try:
        import pandas as pd
    except ImportError as exc:  # pragma: no cover - petunjuk dependensi
        raise SystemExit(
            "pandas dibutuhkan untuk membaca metadata. Pasang dengan: pip install -r requirements.txt"
        ) from exc

    frame = pd.read_csv(metadata_path, encoding="utf-8", dtype=str)
    return frame.to_dict("records")


def build_from_records(
    records: Sequence[Mapping[str, Any]],
    output_path: Path,
    *,
    text_fields: Sequence[str] = DEFAULT_TEXT_FIELDS,
    field_weights: Optional[Mapping[str, float]] = None,
    k1: float = DEFAULT_K1,
    b: float = DEFAULT_B,
    keep_empty: bool = True,
) -> BM25Index:
    """Bangun indeks dari daftar record metadata lalu simpan ke ``output_path``.

    Ini adalah titik sambung tunggal: baik CSV mentah maupun lapisan data
    Anggota 2 pada akhirnya memanggil fungsi ini, sehingga parameter dan format
    indeks selalu identik.
    """
    index = build_index(
        records,
        text_fields=text_fields,
        field_weights=field_weights,
        k1=k1,
        b=b,
        keep_empty=keep_empty,
    )
    output_path.parent.mkdir(parents=True, exist_ok=True)
    index.save(output_path)
    return index


def build_from_metadata(
    metadata_path: Path,
    output_path: Path,
    *,
    text_fields: Sequence[str] = DEFAULT_TEXT_FIELDS,
    field_weights: Optional[Mapping[str, float]] = None,
    k1: float = DEFAULT_K1,
    b: float = DEFAULT_B,
    keep_empty: bool = True,
) -> BM25Index:
    """Bangun dan simpan indeks dari sebuah file metadata (jalur CSV langsung)."""
    return build_from_records(
        read_records(metadata_path),
        output_path,
        text_fields=text_fields,
        field_weights=field_weights,
        k1=k1,
        b=b,
        keep_empty=keep_empty,
    )


def build_from_data_layer(
    metadata_path: Optional[Path] = None,
    output_path: Optional[Path] = None,
    *,
    text_fields: Sequence[str] = DEFAULT_TEXT_FIELDS,
    field_weights: Optional[Mapping[str, float]] = None,
    k1: float = DEFAULT_K1,
    b: float = DEFAULT_B,
    keep_empty: bool = True,
) -> BM25Index:
    """Bangun indeks dari lapisan data korpus Anggota 2 (``app.data``).

    Memakai ``app.data.load_metadata`` yang sudah memvalidasi kolom wajib dan
    menolak ``image_id`` ganda. Dengan begitu indeks BM25 dijamin dibangun dari
    korpus yang sama persis dengan yang dipakai CLIP dan antarmuka, bukan dari
    pembacaan CSV yang berbeda. Path default mengikuti
    ``app.data.metadata_store.DEFAULT_METADATA_PATH`` (``Datasets/metadata.csv``).
    """
    from app.data import load_metadata

    frame, _ = load_metadata(metadata_path)
    target = Path(output_path) if output_path else default_index_path()
    return build_from_records(
        frame.to_dict("records"),
        target,
        text_fields=text_fields,
        field_weights=field_weights,
        k1=k1,
        b=b,
        keep_empty=keep_empty,
    )


def _repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def _main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Bangun indeks BM25 AstroSeek.")
    parser.add_argument("--metadata", default=None, help="path CSV metadata korpus")
    parser.add_argument("--out", default=None, help="path indeks keluaran (default: indexes/bm25/bm25_index.json)")
    parser.add_argument(
        "--fields",
        nargs="+",
        default=list(DEFAULT_TEXT_FIELDS),
        help="field metadata yang diindeks (default: title description object_name)",
    )
    parser.add_argument("--k1", type=float, default=DEFAULT_K1)
    parser.add_argument("--b", type=float, default=DEFAULT_B)
    parser.add_argument(
        "--from-data",
        action="store_true",
        help="bangun dari lapisan data app.data (validasi korpus Anggota 2); "
        "pakai ini agar indeks identik dengan korpus CLIP/UI",
    )
    parser.add_argument(
        "--drop-empty",
        action="store_true",
        help="lewati dokumen tanpa token (default: tetap disimpan agar image_id tidak hilang)",
    )
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)-8s | %(message)s")

    repo_root = _repo_root()
    output_path = Path(args.out) if args.out else default_index_path()

    if args.from_data:
        logger.info("Sumber   : lapisan data app.data (Anggota 2)")
        logger.info("Indeks   : %s", output_path)
        index = build_from_data_layer(
            Path(args.metadata) if args.metadata else None,
            output_path,
            text_fields=args.fields,
            k1=args.k1,
            b=args.b,
            keep_empty=not args.drop_empty,
        )
    else:
        metadata_path = Path(args.metadata) if args.metadata else discover_metadata(repo_root)
        if metadata_path is None or not metadata_path.is_file():
            raise SystemExit(
                "Metadata korpus tidak ditemukan. Jalankan pipeline korpus Anggota 2 "
                "(`python app/prepare_corpus.py`) atau tentukan path dengan --metadata. "
                "Gunakan --from-data untuk membangun lewat lapisan app.data."
            )
        logger.info("Metadata : %s", metadata_path)
        logger.info("Indeks   : %s", output_path)
        index = build_from_metadata(
            metadata_path,
            output_path,
            text_fields=args.fields,
            k1=args.k1,
            b=args.b,
            keep_empty=not args.drop_empty,
        )

    summary = {
        "documents": index.size,
        "vocabulary": index.vocabulary_size,
        "avg_doc_length": round(index.avgdl, 3),
        "k1": index.k1,
        "b": index.b,
        "text_fields": list(index.text_fields),
        "skipped_records": index.skipped_records,
        "duplicate_records": index.duplicate_records,
        "index_path": str(output_path),
    }
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(_main())
