
"""
Contoh pemakaian
----------------
    python app/prepare_corpus.py
    python app/prepare_corpus.py --no-hash --sample-size 500
    python app/prepare_corpus.py --raw Datasets/full_dataset.csv --out-dir Datasets
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import pandas as pd
from PIL import Image, UnidentifiedImageError

PIPELINE_VERSION = "1.0.0"

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_RAW_CSV = REPO_ROOT / "Datasets" / "full_dataset.csv"
DEFAULT_IMAGE_DIR = REPO_ROOT / "Datasets" / "Image"
DEFAULT_OUT_DIR = REPO_ROOT / "Datasets"

DEFAULT_SEED = 67
DEFAULT_SAMPLE_SIZE = 300
DEFAULT_MAX_CORPUS_SIZE = 10_000
MIN_RECOMMENDED_CORPUS = 1_000

#: Status lisensi yang boleh masuk korpus eksperimen. Item dengan status lain
#: tetap disimpan metadatanya di ``excluded_items.csv`` agar dapat diaudit.
ACCEPTED_LICENSE_STATUSES = {"default_license"}

#: Status unduhan yang menandakan berkas gambar tersedia secara lokal.
ACCEPTED_DOWNLOAD_STATUSES = {"downloaded"}

TEXT_FIELDS = ("title", "description", "object_name", "category", "distance", "image_credit")

#: Field default yang digabung menjadi teks dokumen. Anggota 3 (BM25) boleh
#: mengganti daftar ini; kontraknya cukup: satu string per dokumen.
INDEX_TEXT_FIELDS = ("title", "description", "object_name", "category")

#: Nama field yang wajib ada di CSV mentah.
REQUIRED_RAW_COLUMNS = (
    "image_id",
    "title",
    "description",
    "object_name",
    "category",
    "image_url",
    "source_url",
    "image_credit",
    "license_information",
    "license_status",
    "license_url",
    "download_status",
    "local_image_path",
)

#: Urutan kolom pada ``metadata.csv`` (stabil agar mudah dipakai anggota lain).
OUTPUT_COLUMNS = (
    "image_id",
    "title",
    "description",
    "object_name",
    "category",
    "distance",
    "image_url",
    "publication_image_url",
    "source_url",
    "image_credit",
    "license_information",
    "license_status",
    "license_reason",
    "license_url",
    "release_date",
    "download_status",
    "local_image_path",
)

MANIFEST_COLUMNS = (
    "image_id",
    "image_name",
    "image_path",
    "width",
    "height",
    "image_format",
    "file_size_bytes",
    "sha256",
    "title",
    "category",
    "source_url",
    "image_credit",
    "license_information",
    "license_url",
)

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

_UNSAFE_ID_CHARS = re.compile(r'[/\\:*?"<>|\x00-\x1f]')
_UNSAFE_PATH_CHARS = re.compile(r"[\x00-\x1f]")
_SOURCE_URL_PATTERN = re.compile(r"^https://(www\.)?eso\.org/public/images/[A-Za-z0-9._\-]+/?$")


# ---------------------------------------------------------------------------
# Struktur hasil
# ---------------------------------------------------------------------------
@dataclass
class CorpusBuild:
    """Hasil satu kali pembangunan korpus."""

    metadata: pd.DataFrame
    manifest: pd.DataFrame
    excluded: pd.DataFrame
    report: Dict[str, Any]
    outputs: Dict[str, Path] = field(default_factory=dict)


# ---------------------------------------------------------------------------
# Normalisasi metadata
# ---------------------------------------------------------------------------
def collapse_spaces(value: Any) -> str:
    """Rapikan spasi berlebih pada satu baris teks."""
    if value is None:
        return ""
    text = str(value).replace("\xa0", " ").strip()
    return " ".join(text.split())


def normalize_description(value: Any) -> str:
    """Bersihkan deskripsi: newline konsisten, tanpa spasi ganda, dan tanpa
    paragraf pertama yang hanya mengulang seluruh isi deskripsi."""
    if value is None:
        return ""
    text = str(value).replace("\xa0", " ")
    if not text.strip():
        return ""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = "\n".join(" ".join(line.split()) for line in text.split("\n")).strip()
    text = re.sub(r"\s+([,.;:!?])", r"\1", text)
    parts = [part.strip() for part in re.split(r"\n\s*\n", text) if part.strip()]
    if len(parts) >= 2:
        first = " ".join(parts[0].split())
        rest = " ".join(" ".join(parts[1:]).split())
        if first and first == rest:
            parts = parts[1:]
    return "\n\n".join(parts)


def normalize_metadata(df: pd.DataFrame) -> pd.DataFrame:
    """Normalisasi seluruh field teks dan buang spasi/newline yang tidak perlu."""
    df = df.copy()
    for column in df.columns:
        if df[column].dtype == object:
            df[column] = df[column].fillna("").astype(str).str.strip()
    if "description" in df.columns:
        df["description"] = df["description"].map(normalize_description)
    for column in TEXT_FIELDS:
        if column in df.columns and column != "description":
            df[column] = df[column].map(collapse_spaces)
    return df


# ---------------------------------------------------------------------------
# Validasi identitas dokumen
# ---------------------------------------------------------------------------
def is_safe_image_id(image_id: Any) -> bool:
    """True bila ``image_id`` aman dipakai sebagai identitas dan nama berkas.

    Aturan: tidak kosong, <= 100 karakter, tidak memuat pemisah path atau
    karakter terlarang Windows, bukan ``.``/``..``, dan tidak diawali titik.
    """
    return id_validation_errors(image_id) == ""


def id_validation_errors(image_id: Any) -> str:
    """Kembalikan alasan penolakan ``image_id`` (string kosong bila valid)."""
    if image_id is None or not str(image_id).strip():
        return "image_id kosong"
    text = str(image_id).strip()
    if len(text) > 100:
        return "image_id lebih dari 100 karakter"
    if text in {".", ".."} or text.startswith("."):
        return "image_id diawali titik"
    if ".." in text:
        return "image_id memuat '..'"
    if _UNSAFE_ID_CHARS.search(text):
        return "image_id memuat karakter terlarang"
    return ""


# ---------------------------------------------------------------------------
# Pemindaian berkas gambar
# ---------------------------------------------------------------------------
def sha256_file(path: Path, chunk_size: int = 1 << 20) -> str:
    """Hitung checksum SHA-256 sebuah berkas (dibaca per 1 MiB)."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(chunk_size), b""):
            digest.update(chunk)
    return digest.hexdigest()


def probe_image(path: Path) -> Dict[str, Any]:
    """Buka dan dekode gambar untuk memastikan berkas tidak rusak/terpotong."""
    info: Dict[str, Any] = {
        "image_ok": False,
        "image_error": "",
        "image_format": "",
        "width": 0,
        "height": 0,
        "file_size_bytes": 0,
    }
    try:
        info["file_size_bytes"] = path.stat().st_size
    except OSError as exc:
        info["image_error"] = f"stat gagal: {exc}"[:300]
        return info
    if info["file_size_bytes"] <= 0:
        info["image_error"] = "berkas kosong (0 byte)"
        return info
    try:
        with Image.open(path) as image:
            image.load()  # dekode penuh: menangkap file terpotong
            info["image_format"] = (image.format or "").upper()
            info["width"], info["height"] = image.size
        info["image_ok"] = True
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        info["image_error"] = f"{type(exc).__name__}: {exc}"[:300]
    return info


def build_disk_index(image_dir: Path) -> Dict[str, str]:
    """Peta nama berkas (case-fold) -> nama berkas asli di disk."""
    index: Dict[str, str] = {}
    if not image_dir.is_dir():
        return index
    for entry in image_dir.iterdir():
        if entry.is_file() and entry.suffix.lower() in IMAGE_EXTENSIONS:
            index.setdefault(entry.name.casefold(), entry.name)
    return index


def resolve_image_path(
    raw_path: Any,
    image_id: str,
    image_dir: Path,
    disk_index: Dict[str, str],
) -> Tuple[Optional[Path], str, bool]:
    """Temukan berkas gambar untuk satu dokumen.

    Mengembalikan ``(path, status, case_corrected)`` dengan ``status`` salah
    satu dari ``ok``/``empty_path``/``unsafe_path``/``missing``.
    """
    text = str(raw_path or "").strip()
    if not text:
        return None, "empty_path", False
    if ".." in text or _UNSAFE_PATH_CHARS.search(text):
        return None, "unsafe_path", False

    candidate = Path(text)
    names = [candidate.name]
    if not candidate.suffix:
        names.extend(f"{candidate.name}{ext}" for ext in IMAGE_EXTENSIONS)

    for name in names:
        actual = disk_index.get(name.casefold())
        if actual is None:
            continue
        resolved = image_dir / actual
        return resolved, "ok", actual != name

    # Fallback: cari berkas bernama <image_id>.<ext> bila kolom path menunjuk
    # tempat lain (mis. path absolut dari mesin anggota lain).
    if image_id:
        for ext in IMAGE_EXTENSIONS:
            actual = disk_index.get(f"{image_id}{ext}".casefold())
            if actual:
                return image_dir / actual, "ok", True
    return None, "missing", False


def scan_images(
    df: pd.DataFrame,
    image_dir: Path,
    compute_hash: bool = True,
    progress_every: int = 1000,
    verbose: bool = True,
) -> pd.DataFrame:
    """Pindai semua berkas gambar dan kembalikan tabel diagnostik per baris."""
    disk_index = build_disk_index(image_dir)
    if verbose:
        print(f"[scan] {len(disk_index)} berkas gambar ditemukan di {image_dir}")

    records: List[Dict[str, Any]] = []
    started = time.perf_counter()
    for position, row in enumerate(df.itertuples(index=False), start=1):
        image_id = str(getattr(row, "image_id", "") or "").strip()
        path, status, case_corrected = resolve_image_path(
            getattr(row, "local_image_path", ""), image_id, image_dir, disk_index
        )
        record: Dict[str, Any] = {
            "resolved_path": str(path) if path else "",
            "path_status": status,
            "path_case_corrected": case_corrected,
            "image_ok": False,
            "image_error": "",
            "image_format": "",
            "width": 0,
            "height": 0,
            "file_size_bytes": 0,
            "sha256": "",
        }
        if path is not None:
            record.update(probe_image(path))
            if record["image_ok"] and compute_hash:
                try:
                    record["sha256"] = sha256_file(path)
                except OSError as exc:
                    record["sha256"] = ""
                    record["image_error"] = f"hash gagal: {exc}"[:300]
        else:
            record["image_error"] = f"berkas tidak ditemukan ({status})"

        records.append(record)
        if verbose and position % progress_every == 0:
            elapsed = time.perf_counter() - started
            print(f"[scan] {position}/{len(df)} berkas ({elapsed:.1f}s)")

    scan = pd.DataFrame.from_records(records)
    return pd.concat([df.reset_index(drop=True), scan], axis=1)


# ---------------------------------------------------------------------------
# Pembangunan korpus
# ---------------------------------------------------------------------------
def _preference_key(row: pd.Series) -> Tuple[int, int, str]:
    """Kunci deterministik untuk memilih satu wakil dari duplikat.

    Prioritas: dokumen yang nama berkasnya persis sama dengan ``image_id``,
    lalu ``image_id`` terpendek (biasanya slug asli), lalu alfabetis.
    """
    image_id = str(row.get("image_id", "") or "")
    file_stem = Path(str(row.get("local_image_path", "") or "")).stem
    exact = 0 if file_stem == image_id else 1
    return (exact, len(image_id), image_id.casefold())


def build_corpus(
    raw: pd.DataFrame,
    image_dir: Path,
    seed: int = DEFAULT_SEED,
    sample_size: int = DEFAULT_SAMPLE_SIZE,
    max_corpus_size: int = DEFAULT_MAX_CORPUS_SIZE,
    compute_hash: bool = True,
    verbose: bool = True,
) -> CorpusBuild:
    """Bangun korpus bersih beserta manifest, daftar eksklusi, dan laporan."""
    if raw.empty:
        raise ValueError("CSV mentah tidak berisi baris apa pun.")

    missing = [column for column in REQUIRED_RAW_COLUMNS if column not in raw.columns]
    if missing:
        raise ValueError(
            "Kolom wajib tidak ditemukan di CSV mentah: " + ", ".join(sorted(missing))
        )

    df = normalize_metadata(raw)
    df = df.reset_index(drop=True)

    scan = scan_images(df, image_dir, compute_hash=compute_hash, verbose=verbose)
    scan["exclusion_reason"] = ""
    scan["exclusion_detail"] = ""

    def exclude(mask: pd.Series, reason: str) -> None:
        target = mask & (scan["exclusion_reason"] == "")
        scan.loc[target, "exclusion_reason"] = reason

    # 1. Identitas dokumen
    id_errors = scan["image_id"].map(id_validation_errors)
    exclude(id_errors != "", "invalid_image_id")
    scan.loc[scan["exclusion_reason"] == "invalid_image_id", "exclusion_detail"] = id_errors

    # 2. Duplikasi image_id persis
    duplicate_ids = scan["image_id"].duplicated(keep=False) & (scan["exclusion_reason"] == "")
    if duplicate_ids.any():
        for _, group in scan[duplicate_ids].groupby("image_id", sort=False):
            ordered = sorted(group.index, key=lambda idx: _preference_key(scan.loc[idx]))
            for idx in ordered[1:]:
                scan.at[idx, "exclusion_reason"] = "duplicate_image_id"
                scan.at[idx, "exclusion_detail"] = f"image_id ganda: {scan.at[idx, 'image_id']}"

    # 3. Status lisensi dan 4. status unduhan (lisensi diperiksa lebih dulu agar
    # alasan eksklusi mencerminkan keputusan etis, bukan sekadar status teknis)
    exclude(~scan["license_status"].isin(ACCEPTED_LICENSE_STATUSES), "license_not_accepted")
    scan.loc[scan["exclusion_reason"] == "license_not_accepted", "exclusion_detail"] = (
        "license_status="
        + scan.loc[scan["exclusion_reason"] == "license_not_accepted", "license_status"]
    )
    exclude(~scan["download_status"].isin(ACCEPTED_DOWNLOAD_STATUSES), "download_not_successful")
    scan.loc[scan["exclusion_reason"] == "download_not_successful", "exclusion_detail"] = (
        "download_status="
        + scan.loc[scan["exclusion_reason"] == "download_not_successful", "download_status"]
    )

    # 5. Berkas gambar
    exclude(scan["path_status"] == "empty_path", "missing_image_path")
    exclude(scan["path_status"] == "unsafe_path", "unsafe_image_path")
    exclude(scan["path_status"] == "missing", "missing_image_file")
    exclude(~scan["image_ok"] & (scan["exclusion_reason"] == ""), "unreadable_image")
    scan.loc[scan["exclusion_reason"] == "unreadable_image", "exclusion_detail"] = scan.loc[
        scan["exclusion_reason"] == "unreadable_image", "image_error"
    ]

    # 6. Dua image_id yang menunjuk berkas sama (tabrakan case-insensitive)
    remaining = scan["exclusion_reason"] == ""
    path_key = scan["resolved_path"].str.casefold()
    duplicated_paths = path_key.duplicated(keep=False) & remaining
    if duplicated_paths.any():
        for _, group in scan[duplicated_paths].groupby(path_key[duplicated_paths], sort=False):
            ordered = sorted(group.index, key=lambda idx: _preference_key(scan.loc[idx]))
            for idx in ordered[1:]:
                scan.at[idx, "exclusion_reason"] = "duplicate_image_path"
                scan.at[idx, "exclusion_detail"] = (
                    f"berkas sama dengan image_id {scan.at[ordered[0], 'image_id']}"
                )

    # 7. Duplikasi isi gambar (checksum identik)
    if compute_hash:
        remaining = scan["exclusion_reason"] == ""
        hashed = remaining & (scan["sha256"] != "")
        duplicate_content = scan["sha256"].duplicated(keep=False) & hashed
        if duplicate_content.any():
            for _, group in scan[duplicate_content].groupby("sha256", sort=False):
                ordered = sorted(group.index, key=lambda idx: _preference_key(scan.loc[idx]))
                for idx in ordered[1:]:
                    scan.at[idx, "exclusion_reason"] = "duplicate_image_content"
                    scan.at[idx, "exclusion_detail"] = (
                        f"isi gambar identik dengan image_id {scan.at[ordered[0], 'image_id']}"
                    )

    # 8. Metadata teks kosong
    empty_text = (scan["title"] == "") & (scan["description"] == "") & (scan["object_name"] == "")
    exclude(empty_text, "empty_text_metadata")

    eligible = scan[scan["exclusion_reason"] == ""].copy()
    eligible = eligible.sort_values(
        by="image_id", key=lambda series: series.str.casefold()
    ).reset_index(drop=True)

    # 9. Batas ukuran korpus (sampling deterministik)
    sampling_applied = False
    if max_corpus_size and len(eligible) > max_corpus_size:
        eligible = (
            eligible.sample(n=max_corpus_size, random_state=seed)
            .sort_values(by="image_id", key=lambda series: series.str.casefold())
            .reset_index(drop=True)
        )
        sampling_applied = True

    eligible["local_image_path"] = [
        Path(str(row.local_image_path))
        .with_name(Path(str(row.resolved_path)).name)
        .as_posix()
        for row in eligible.itertuples(index=False)
    ]

    metadata = eligible.loc[:, [column for column in OUTPUT_COLUMNS]].reset_index(drop=True)
    manifest = _build_manifest(eligible)
    excluded = _build_excluded(scan)

    report = _build_report(
        raw=raw,
        scan=scan,
        eligible=eligible,
        metadata=metadata,
        image_dir=image_dir,
        seed=seed,
        sample_size=sample_size,
        max_corpus_size=max_corpus_size,
        sampling_applied=sampling_applied,
        compute_hash=compute_hash,
    )

    if verbose:
        _print_summary(report)

    return CorpusBuild(metadata=metadata, manifest=manifest, excluded=excluded, report=report)


def _build_manifest(eligible: pd.DataFrame) -> pd.DataFrame:
    manifest = pd.DataFrame(
        {
            "image_id": eligible["image_id"],
            "image_name": eligible["resolved_path"].map(lambda p: Path(str(p)).name),
            "image_path": [Path(str(path)).as_posix() for path in eligible["local_image_path"]],
            "width": eligible["width"].astype(int),
            "height": eligible["height"].astype(int),
            "image_format": eligible["image_format"],
            "file_size_bytes": eligible["file_size_bytes"].astype(int),
            "sha256": eligible["sha256"],
            "title": eligible["title"],
            "category": eligible["category"],
            "source_url": eligible["source_url"],
            "image_credit": eligible["image_credit"],
            "license_information": eligible["license_information"],
            "license_url": eligible["license_url"],
        }
    )
    return manifest.loc[:, list(MANIFEST_COLUMNS)]


def _build_excluded(scan: pd.DataFrame) -> pd.DataFrame:
    """Semua baris yang tidak masuk korpus, lengkap dengan metadata aslinya."""
    excluded = scan[scan["exclusion_reason"] != ""].copy()
    excluded = excluded.sort_values(
        by=["exclusion_reason", "image_id"],
        key=lambda series: series.astype(str).str.casefold(),
    ).reset_index(drop=True)
    columns = [
        column
        for column in list(OUTPUT_COLUMNS) + ["exclusion_reason", "exclusion_detail"]
        if column in excluded.columns
    ]
    return excluded.loc[:, columns]


def _build_report(
    raw: pd.DataFrame,
    scan: pd.DataFrame,
    eligible: pd.DataFrame,
    metadata: pd.DataFrame,
    image_dir: Path,
    seed: int,
    sample_size: int,
    max_corpus_size: int,
    sampling_applied: bool,
    compute_hash: bool,
) -> Dict[str, Any]:
    reasons = Counter(scan.loc[scan["exclusion_reason"] != "", "exclusion_reason"])
    formats = Counter(eligible["image_format"].fillna("").loc[lambda s: s != ""])
    warnings: List[str] = []

    if len(eligible) < MIN_RECOMMENDED_CORPUS:
        warnings.append(
            f"Korpus hanya {len(eligible)} dokumen, di bawah rekomendasi minimum "
            f"{MIN_RECOMMENDED_CORPUS}."
        )
    if reasons.get("duplicate_image_path"):
        warnings.append(
            "Ada image_id berbeda yang menunjuk berkas gambar yang sama; "
            "satu di antaranya dikeluarkan (lihat excluded_items.csv)."
        )
    if reasons.get("unreadable_image"):
        warnings.append("Ada berkas gambar yang gagal didekode dan dikeluarkan dari korpus.")

    missing_urls = int((eligible["source_url"] == "").sum())
    if missing_urls:
        warnings.append(f"{missing_urls} dokumen tidak memiliki source_url.")
    no_credit = int((eligible["image_credit"] == "").sum())
    if no_credit:
        warnings.append(
            f"{no_credit} dokumen tanpa kredit gambar; atribusi perlu dilengkapi "
            "saat ditampilkan."
        )
    invalid_urls = int((~eligible["source_url"].str.match(_SOURCE_URL_PATTERN)).sum())
    if invalid_urls:
        warnings.append(f"{invalid_urls} source_url tidak cocok pola halaman ESO.")

    duplicate_text = int(metadata.duplicated(subset=["title", "description"]).sum())
    if duplicate_text:
        warnings.append(
            f"{duplicate_text} dokumen berbagi judul+deskripsi identik (biasanya variasi "
            "gambar dari rilis yang sama); BM25 berpotensi menampilkan hasil nyaris kembar."
        )

    total_bytes = int(eligible["file_size_bytes"].sum()) if len(eligible) else 0

    return {
        "pipeline_version": PIPELINE_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "config": {
            "seed": seed,
            "sample_size": sample_size,
            "max_corpus_size": max_corpus_size,
            "accepted_license_statuses": sorted(ACCEPTED_LICENSE_STATUSES),
            "accepted_download_statuses": sorted(ACCEPTED_DOWNLOAD_STATUSES),
            "checksum_computed": compute_hash,
            "index_text_fields": list(INDEX_TEXT_FIELDS),
        },
        "inputs": {
            "image_dir": str(image_dir),
            "raw_rows": int(len(raw)),
            "raw_columns": list(raw.columns),
            "raw_license_status_counts": {
                str(key): int(value)
                for key, value in raw["license_status"].fillna("").value_counts().items()
            },
            "raw_download_status_counts": {
                str(key): int(value)
                for key, value in raw["download_status"].fillna("").value_counts().items()
            },
        },
        "corpus": {
            "documents": int(len(metadata)),
            "unique_image_ids": int(metadata["image_id"].nunique()),
            "sampling_applied": sampling_applied,
            "sample_rows_written": int(min(sample_size, len(metadata))),
            "total_image_bytes": total_bytes,
            "total_image_megabytes": round(total_bytes / (1024 * 1024), 2),
            "formats": dict(formats),
            "width": {
                "min": int(eligible["width"].min()) if len(eligible) else 0,
                "median": float(eligible["width"].median()) if len(eligible) else 0.0,
                "max": int(eligible["width"].max()) if len(eligible) else 0,
            },
            "height": {
                "min": int(eligible["height"].min()) if len(eligible) else 0,
                "median": float(eligible["height"].median()) if len(eligible) else 0.0,
                "max": int(eligible["height"].max()) if len(eligible) else 0,
            },
            "category_counts": {
                str(key): int(value)
                for key, value in metadata["category"].fillna("").value_counts().items()
            },
            "empty_field_counts": {
                column: int((metadata[column] == "").sum())
                for column in ("object_name", "category", "distance", "image_credit", "image_url")
                if column in metadata.columns
            },
            "description_length": {
                "min": int(metadata["description"].str.len().min()) if len(metadata) else 0,
                "median": float(metadata["description"].str.len().median())
                if len(metadata)
                else 0.0,
                "max": int(metadata["description"].str.len().max()) if len(metadata) else 0,
            },
        },
        "exclusions": {
            "total": int(len(scan) - len(eligible)),
            "by_reason": dict(sorted(reasons.items(), key=lambda item: (-item[1], item[0]))),
            "license_status_kept_in_metadata": int(
                (scan["exclusion_reason"] == "license_not_accepted").sum()
            ),
        },
        "quality_checks": {
            "invalid_image_ids": int(reasons.get("invalid_image_id", 0)),
            "duplicate_image_ids": int(reasons.get("duplicate_image_id", 0)),
            "duplicate_image_paths": int(reasons.get("duplicate_image_path", 0)),
            "duplicate_image_contents": int(reasons.get("duplicate_image_content", 0)),
            "missing_image_files": int(reasons.get("missing_image_file", 0)),
            "unreadable_images": int(reasons.get("unreadable_image", 0)),
            "unsafe_image_paths": int(reasons.get("unsafe_image_path", 0)),
            "empty_text_metadata": int(reasons.get("empty_text_metadata", 0)),
            "case_corrected_paths": int(eligible["path_case_corrected"].sum()),
            "invalid_source_urls_in_corpus": invalid_urls,
            "duplicate_text_pairs": int(
                metadata.duplicated(subset=["title", "description"]).sum()
            ),
            "duplicate_sha256_in_corpus": int(
                eligible.loc[
                    (eligible["sha256"] != "") & (eligible["sha256"].duplicated(keep=False)),
                    "image_id",
                ].shape[0]
            )
            if compute_hash
            else 0,
        },
        "warnings": warnings,
    }


def _print_summary(report: Dict[str, Any]) -> None:
    corpus = report["corpus"]
    print("\n=== Ringkasan korpus ===")
    print(f"Baris mentah          : {report['inputs']['raw_rows']}")
    print(f"Dokumen final         : {corpus['documents']}")
    print(f"image_id unik         : {corpus['unique_image_ids']}")
    print(f"Total ukuran gambar   : {corpus['total_image_megabytes']} MB")
    print(f"Sampling diterapkan   : {corpus['sampling_applied']}")
    print("Dikeluarkan per alasan:")
    for reason, count in report["exclusions"]["by_reason"].items():
        print(f"  - {reason:<26} {count}")
    if report["warnings"]:
        print("Peringatan:")
        for warning in report["warnings"]:
            print(f"  ! {warning}")


# ---------------------------------------------------------------------------
# Penulisan keluaran
# ---------------------------------------------------------------------------
def _atomic_write_csv(df: pd.DataFrame, path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    df.to_csv(tmp, index=False, encoding="utf-8", lineterminator="\n")
    tmp.replace(path)
    return path


def _atomic_write_json(payload: Dict[str, Any], path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)
    return path


def write_outputs(
    build: CorpusBuild, out_dir: Path, sample_size: int, seed: int
) -> Dict[str, Path]:
    """Tulis metadata.csv, manifest.csv, sample, eksklusi, dan laporan validasi."""
    out_dir.mkdir(parents=True, exist_ok=True)
    outputs = {
        "metadata": _atomic_write_csv(build.metadata, out_dir / "metadata.csv"),
        "manifest": _atomic_write_csv(build.manifest, out_dir / "manifest.csv"),
        "excluded": _atomic_write_csv(build.excluded, out_dir / "excluded_items.csv"),
        "report": _atomic_write_json(build.report, out_dir / "validation_report.json"),
    }
    if len(build.metadata):
        sample = (
            build.metadata.sample(n=min(sample_size, len(build.metadata)), random_state=seed)
            .sort_values(by="image_id", key=lambda series: series.str.casefold())
            .reset_index(drop=True)
        )
        outputs["sample"] = _atomic_write_csv(sample, out_dir / "metadata_sample.csv")
    return outputs


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def parse_args(argv: Optional[Sequence[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Bangun korpus AstroSeek yang tervalidasi dari CSV hasil scraping ESO."
    )
    parser.add_argument("--raw", type=Path, default=DEFAULT_RAW_CSV, help="CSV mentah scraper.")
    parser.add_argument(
        "--image-dir", type=Path, default=DEFAULT_IMAGE_DIR, help="Direktori gambar."
    )
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR, help="Direktori keluaran.")
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED, help="Random seed sampling.")
    parser.add_argument(
        "--sample-size", type=int, default=DEFAULT_SAMPLE_SIZE, help="Ukuran sampel dev."
    )
    parser.add_argument(
        "--max-corpus",
        type=int,
        default=DEFAULT_MAX_CORPUS_SIZE,
        help="Batas maksimum dokumen korpus (0 = tanpa batas).",
    )
    parser.add_argument("--no-hash", action="store_true", help="Lewati perhitungan SHA-256.")
    parser.add_argument("--quiet", action="store_true", help="Kurangi keluaran konsol.")
    return parser.parse_args(argv)


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = parse_args(argv)
    if not args.raw.is_file():
        print(f"[error] CSV mentah tidak ditemukan: {args.raw}", file=sys.stderr)
        return 2
    if not args.image_dir.is_dir():
        print(f"[error] Direktori gambar tidak ditemukan: {args.image_dir}", file=sys.stderr)
        return 2

    size_mb = args.raw.stat().st_size / 1024 / 1024
    print(f"[load] {args.raw} ({size_mb:.2f} MB)")
    raw = pd.read_csv(args.raw, dtype=str, keep_default_na=False, encoding="utf-8")

    build = build_corpus(
        raw=raw,
        image_dir=args.image_dir,
        seed=args.seed,
        sample_size=args.sample_size,
        max_corpus_size=args.max_corpus,
        compute_hash=not args.no_hash,
        verbose=not args.quiet,
    )
    outputs = write_outputs(build, args.out_dir, args.sample_size, args.seed)
    build.outputs = outputs

    print("\n=== Berkas keluaran ===")
    for name, path in outputs.items():
        print(f"{name:<10} {path} ({path.stat().st_size / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
