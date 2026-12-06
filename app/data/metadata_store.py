"""
Kontrak utama
-------------
``image_id``       Kunci unik dokumen. Sama di metadata, nama berkas gambar,
                   indeks BM25, embedding CLIP, dan relevance judgment.
``metadata.csv``   Satu baris per dokumen; kolom teks siap diindeks.
``local_image_path`` Path relatif terhadap root repo (portabel antar-mesin).
``get_metadata``   Ambil metadata satu dokumen berdasarkan ``image_id``.
``get_image_path`` Path absolut berkas gambar (untuk ``st.image``/PIL).
``documents``      Daftar ``{image_id, text}`` untuk indeks BM25.
``iter_images``    Iterator ``(image_id, path)`` untuk ekstraksi embedding CLIP.
``enrich_results`` Tempelkan metadata ke hasil retrieval untuk ditampilkan UI.

Contoh
------
    >>> from app.data import get_metadata, documents
    >>> meta = get_metadata("eso2208-eht-mwa")
    >>> meta["title"]
    'First image of our black hole'

Semua path dapat dioverride lewat environment variable ``ASTROSEEK_METADATA``
dan ``ASTROSEEK_IMAGE_DIR``, atau lewat argumen ``path=``/``image_dir=``.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, Iterable, Iterator, List, Optional, Sequence, Tuple

import pandas as pd

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_METADATA_PATH = REPO_ROOT / "Datasets" / "metadata.csv"
DEFAULT_IMAGE_DIR = REPO_ROOT / "Datasets" / "Image"

METADATA_ENV_VAR = "ASTROSEEK_METADATA"
IMAGE_DIR_ENV_VAR = "ASTROSEEK_IMAGE_DIR"

#: Kolom yang wajib ada agar korpus bisa dipakai komponen lain.
REQUIRED_COLUMNS = (
    "image_id",
    "title",
    "description",
    "object_name",
    "category",
    "source_url",
    "image_url",
    "image_credit",
    "license_information",
    "license_url",
    "local_image_path",
)

#: Field default yang digabung menjadi teks dokumen untuk BM25. Anggota 3 boleh
#: memilih subset lain; fungsi ``documents(fields=...)`` menerima daftar field.
INDEX_TEXT_FIELDS = ("title", "description", "object_name", "category")

#: Field yang aman ditampilkan di antarmuka.
PUBLIC_FIELDS = (
    "image_id",
    "title",
    "description",
    "object_name",
    "category",
    "distance",
    "release_date",
    "source_url",
    "image_url",
    "image_credit",
    "license_information",
    "license_url",
)


class CorpusNotReadyError(RuntimeError):
    """Korpus belum dibangun atau lokasi file salah."""


# ---------------------------------------------------------------------------
# Lokasi berkas
# ---------------------------------------------------------------------------
def resolve_metadata_path(path: Optional[os.PathLike | str] = None) -> Path:
    """Tentukan path ``metadata.csv`` dan pastikan berkasnya ada."""
    candidate = Path(path or os.getenv(METADATA_ENV_VAR) or DEFAULT_METADATA_PATH)
    if not candidate.is_file():
        raise CorpusNotReadyError(
            f"metadata.csv tidak ditemukan di {candidate}. "
            "Jalankan `python app/prepare_corpus.py` lebih dulu, atau set "
            f"environment variable {METADATA_ENV_VAR}."
        )
    return candidate.resolve()


def resolve_image_dir(image_dir: Optional[os.PathLike | str] = None) -> Path:
    """Tentukan direktori gambar dan pastikan foldernya ada."""
    candidate = Path(image_dir or os.getenv(IMAGE_DIR_ENV_VAR) or DEFAULT_IMAGE_DIR)
    if not candidate.is_dir():
        raise CorpusNotReadyError(
            f"Direktori gambar tidak ditemukan di {candidate}. "
            f"Salin folder gambar atau set environment variable {IMAGE_DIR_ENV_VAR}."
        )
    return candidate.resolve()


# ---------------------------------------------------------------------------
# Pemuatan metadata (di-cache per (path, mtime, size))
# ---------------------------------------------------------------------------
@lru_cache(maxsize=4)
def _load_corpus(
    path_str: str, mtime_ns: int, size: int
) -> Tuple[pd.DataFrame, Dict[str, Dict[str, str]]]:
    df = pd.read_csv(path_str, dtype=str, keep_default_na=False, encoding="utf-8")
    missing = [column for column in REQUIRED_COLUMNS if column not in df.columns]
    if missing:
        raise CorpusNotReadyError(
            "metadata.csv tidak lengkap; kolom hilang: " + ", ".join(sorted(missing))
        )
    if df["image_id"].duplicated().any():
        duplicated = df.loc[df["image_id"].duplicated(), "image_id"].head(5).tolist()
        raise CorpusNotReadyError(f"metadata.csv memuat image_id ganda: {duplicated}")
    for column in df.columns:
        df[column] = df[column].fillna("").astype(str)
    index: Dict[str, Dict[str, str]] = {
        row["image_id"]: row for row in df.to_dict(orient="records")
    }
    return df, index


def load_metadata(
    path: Optional[os.PathLike | str] = None,
) -> Tuple[pd.DataFrame, Dict[str, Dict[str, str]]]:
    """Muat korpus (DataFrame + indeks per ``image_id``) dengan cache file-aware."""
    metadata_path = resolve_metadata_path(path)
    stat = metadata_path.stat()
    return _load_corpus(str(metadata_path), stat.st_mtime_ns, stat.st_size)


def _records(path: Optional[os.PathLike | str] = None) -> Dict[str, Dict[str, str]]:
    return load_metadata(path)[1]


# ---------------------------------------------------------------------------
# Akses per dokumen
# ---------------------------------------------------------------------------
def _with_absolute_image_path(
    row: Dict[str, str], image_dir: Optional[os.PathLike | str] = None
) -> Dict[str, str]:
    """Salin satu baris metadata dan tambahkan ``image_path`` absolut."""
    record = dict(row)
    raw = str(record.get("local_image_path", "") or "").strip()
    resolved = ""
    if raw:
        candidate = Path(raw)
        if not candidate.is_absolute():
            candidate = REPO_ROOT / candidate
        if candidate.is_file():
            resolved = str(candidate.resolve())
        else:
            fallback = Path(image_dir or os.getenv(IMAGE_DIR_ENV_VAR) or DEFAULT_IMAGE_DIR)
            alternative = fallback / Path(raw).name
            if alternative.is_file():
                resolved = str(alternative.resolve())
    record["image_path"] = resolved
    record["has_image"] = "True" if resolved else "False"
    return record


def get_metadata(
    image_id: str,
    path: Optional[os.PathLike | str] = None,
    image_dir: Optional[os.PathLike | str] = None,
) -> Optional[Dict[str, str]]:
    """Metadata satu dokumen, atau ``None`` bila ``image_id`` tidak dikenal."""
    if image_id is None:
        return None
    row = _records(path).get(str(image_id).strip())
    if row is None:
        return None
    return _with_absolute_image_path(row, image_dir)


def get_many(
    image_ids: Sequence[str],
    path: Optional[os.PathLike | str] = None,
    image_dir: Optional[os.PathLike | str] = None,
) -> List[Optional[Dict[str, str]]]:
    """Metadata untuk beberapa id, urutan masukan dipertahankan.

    Id yang tidak ditemukan menghasilkan ``None`` pada posisi tersebut —
    pemanggil bisa menampilkan peringatan tanpa kehilangan urutan ranking.
    """
    records = _records(path)
    results: List[Optional[Dict[str, str]]] = []
    for image_id in image_ids:
        row = records.get(str(image_id).strip()) if image_id is not None else None
        results.append(_with_absolute_image_path(row, image_dir) if row else None)
    return results


def get_image_path(
    image_id: str,
    path: Optional[os.PathLike | str] = None,
    image_dir: Optional[os.PathLike | str] = None,
    strict: bool = True,
) -> Optional[str]:
    """Path absolut berkas gambar untuk ``image_id``.

    ``strict=True`` melempar ``FileNotFoundError`` bila metadata ditemukan
    tetapi berkas gambarnya hilang (indikasi korpus tidak sinkron).
    """
    record = get_metadata(image_id, path, image_dir)
    if record is None:
        raise KeyError(f"image_id tidak ada di korpus: {image_id!r}")
    if not record["image_path"] and strict:
        raise FileNotFoundError(f"berkas gambar untuk {image_id!r} tidak ditemukan")
    return record["image_path"] or None


# ---------------------------------------------------------------------------
# Penyediaan teks dan gambar untuk retrieval
# ---------------------------------------------------------------------------
def build_document_text(
    row: Dict[str, Any], fields: Iterable[str] = INDEX_TEXT_FIELDS
) -> str:
    """Gabungkan field teks terpilih menjadi satu string dokumen.

    Nilai kosong dilewati; teks tidak diubah hurufnya (preprocessing lanjutan
    seperti tokenisasi/stopword adalah tanggung jawab pemilik metode BM25).
    """
    parts: List[str] = []
    for field_name in fields:
        value = row.get(field_name, "")
        if value is None:
            continue
        text = " ".join(str(value).split())
        if text:
            parts.append(text)
    return " \n".join(parts).strip()


def documents(
    path: Optional[os.PathLike | str] = None,
    fields: Iterable[str] = INDEX_TEXT_FIELDS,
) -> List[Dict[str, Any]]:
    """Daftar dokumen siap-indeks: ``[{"image_id": ..., "text": ...}, ...]``.

    Urutan mengikuti urutan baris ``metadata.csv`` (sudah diurutkan berdasarkan
    ``image_id`` oleh pipeline) agar indeks yang dibangun deterministik.
    """
    df, _ = load_metadata(path)
    return [
        {
            "image_id": row["image_id"],
            "text": build_document_text(row, fields),
            "title": row.get("title", ""),
            "object_name": row.get("object_name", ""),
            "category": row.get("category", ""),
            "source_url": row.get("source_url", ""),
        }
        for row in df.to_dict(orient="records")
    ]


def iter_images(
    path: Optional[os.PathLike | str] = None,
    image_dir: Optional[os.PathLike | str] = None,
    strict: bool = False,
) -> Iterator[Tuple[str, str]]:
    """Iterator ``(image_id, path_absolut)`` untuk ekstraksi embedding CLIP.

    Dengan ``strict=False`` dokumen yang gambarnya hilang dilewati, sehingga
    satu berkas rusak tidak menggagalkan seluruh proses embedding.
    """
    df, _ = load_metadata(path)
    for row in df.to_dict(orient="records"):
        record = _with_absolute_image_path(row, image_dir)
        if not record["image_path"]:
            if strict:
                raise FileNotFoundError(
                    f"berkas gambar untuk {record['image_id']!r} tidak ditemukan"
                )
            continue
        yield record["image_id"], record["image_path"]


# ---------------------------------------------------------------------------
# Integrasi hasil retrieval -> tampilan
# ---------------------------------------------------------------------------
def enrich_results(
    results: Iterable[Dict[str, Any]],
    path: Optional[os.PathLike | str] = None,
    image_dir: Optional[os.PathLike | str] = None,
) -> List[Dict[str, Any]]:
    """Tempelkan metadata ke hasil retrieval dari BM25 maupun CLIP.

    Masukan: ``[{"image_id": ..., "score": ..., "method": ...}, ...]``.
    Keluaran mempertahankan urutan dan skor asli, menambahkan field publik
    serta ``found``/``has_image`` agar UI bisa menandai hasil yang bermasalah.
    """
    results = list(results)
    ids = [str(item.get("image_id", "")).strip() for item in results]
    metadata_rows = get_many(ids, path=path, image_dir=image_dir)

    enriched: List[Dict[str, Any]] = []
    for item, meta in zip(results, metadata_rows):
        merged: Dict[str, Any] = {
            "image_id": item.get("image_id"),
            "score": item.get("score"),
            "method": item.get("method"),
            "rank": item.get("rank"),
        }
        if meta is None:
            merged.update({"found": False, "has_image": False, "image_path": ""})
        else:
            merged.update({key: meta.get(key, "") for key in PUBLIC_FIELDS})
            merged.update(
                {
                    "found": True,
                    "image_path": meta.get("image_path", ""),
                    "has_image": meta.get("has_image") == "True",
                }
            )
        enriched.append(merged)
    return enriched


# ---------------------------------------------------------------------------
# Diagnostik
# ---------------------------------------------------------------------------
def corpus_stats(path: Optional[os.PathLike | str] = None) -> Dict[str, Any]:
    """Ringkasan korpus: jumlah dokumen, kategori, dan kelengkapan gambar."""
    df, _ = load_metadata(path)
    image_ok = 0
    for row in df.to_dict(orient="records"):
        if _with_absolute_image_path(row)["image_path"]:
            image_ok += 1
    categories = df["category"].fillna("").value_counts().to_dict()
    return {
        "documents": int(len(df)),
        "unique_image_ids": int(df["image_id"].nunique()),
        "images_found": image_ok,
        "images_missing": int(len(df) - image_ok),
        "empty_object_name": int((df["object_name"] == "").sum()),
        "empty_category": int((df["category"] == "").sum()),
        "categories": categories,
    }


def validate_corpus(
    path: Optional[os.PathLike | str] = None,
    image_dir: Optional[os.PathLike | str] = None,
) -> Dict[str, Any]:
    """Periksa konsistensi metadata vs berkas gambar; kembalikan temuan."""
    df, _ = load_metadata(path)
    missing_ids: List[str] = []
    missing_files: List[str] = []
    duplicated = df.loc[df["image_id"].duplicated(), "image_id"].tolist()
    for row in df.to_dict(orient="records"):
        if not row["image_id"].strip():
            missing_ids.append(row.get("source_url", ""))
            continue
        if not _with_absolute_image_path(row, image_dir)["image_path"]:
            missing_files.append(row["image_id"])
    return {
        "documents": int(len(df)),
        "duplicated_image_ids": duplicated,
        "rows_without_image_id": len(missing_ids),
        "missing_image_files": missing_files,
        "ok": not duplicated and not missing_ids and not missing_files,
    }


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Periksa korpus AstroSeek.")
    parser.add_argument("--metadata", type=Path, default=None)
    parser.add_argument("--image-dir", type=Path, default=None)
    parser.add_argument("--json", action="store_true", help="Cetak JSON mentah.")
    args = parser.parse_args(argv)

    stats = corpus_stats(args.metadata)
    validation = validate_corpus(args.metadata, args.image_dir)
    payload = {"stats": stats, "validation": validation}

    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0 if validation["ok"] else 1

    print(f"Dokumen          : {stats['documents']}")
    print(f"image_id unik    : {stats['unique_image_ids']}")
    print(f"Gambar ditemukan : {stats['images_found']}")
    print(f"Gambar hilang    : {stats['images_missing']}")
    print(f"Status validasi  : {'OK' if validation['ok'] else 'ADA MASALAH'}")
    if validation["missing_image_files"]:
        print("Contoh gambar hilang:", validation["missing_image_files"][:5])
    return 0 if validation["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
