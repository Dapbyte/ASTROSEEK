"""Uji integrasi lintas komponen, fokus pada **sambungan BM25** (Anggota 3).

Membuktikan bahwa:

1. Indeks BM25 dapat dibangun dari lapisan data korpus Anggota 2 (``app.data``)
   sehingga memakai korpus yang sama dengan CLIP dan antarmuka.
2. Keluaran BM25 dan CLIP memakai kontrak yang sama dan dapat di-*enrich* oleh
   ``app.data.enrich_results`` dengan hasil konsisten.
3. Memakai paket ``app.retrieval`` untuk BM25 tidak memuat dependensi berat CLIP
   (torch/faiss).

Seluruh uji berjalan offline dan tidak memerlukan dataset 2 GB.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pandas as pd
import pytest

from app.data import enrich_results, metadata_store
from app.indexing import build_bm25
from app.retrieval.bm25 import BM25Index, search_bm25, set_index

REPO_ROOT = Path(__file__).resolve().parents[1]

#: Kolom wajib metadata.csv diambil langsung dari kontrak Anggota 2 agar tidak
#: terjadi drift antara uji dan lapisan data sebenarnya.
COLUMNS = list(metadata_store.REQUIRED_COLUMNS)

ROWS = [
    {
        "image_id": "eso1",
        "title": "Spiral galaxy NGC 1234",
        "description": "A face-on spiral galaxy with bright star-forming regions.",
        "object_name": "NGC 1234",
        "category": "Galaxy",
        "source_url": "https://www.eso.org/public/images/eso1/",
        "image_url": "https://cdn.eso.org/images/screen/eso1.jpg",
        "image_credit": "ESO",
        "license_information": "CC BY 4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "local_image_path": "Datasets/Image/eso1.jpg",
    },
    {
        "image_id": "eso2",
        "title": "Carina Nebula panorama",
        "description": "Pillars of gas and dust in the Carina Nebula.",
        "object_name": "Carina Nebula",
        "category": "Nebula",
        "source_url": "https://www.eso.org/public/images/eso2/",
        "image_url": "https://cdn.eso.org/images/screen/eso2.jpg",
        "image_credit": "ESO",
        "license_information": "CC BY 4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "local_image_path": "Datasets/Image/eso2.jpg",
    },
    {
        "image_id": "eso3",
        "title": "M87 black hole shadow",
        "description": "The supermassive black hole at the centre of galaxy M87.",
        "object_name": "M87",
        "category": "Black Hole",
        "source_url": "https://www.eso.org/public/images/eso3/",
        "image_url": "https://cdn.eso.org/images/screen/eso3.jpg",
        "image_credit": "ESO",
        "license_information": "CC BY 4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "local_image_path": "Datasets/Image/eso3.jpg",
    },
    {
        "image_id": "eso4",
        "title": "Pleiades open star cluster",
        "description": "Bright blue stars of the Pleiades open cluster.",
        "object_name": "Pleiades",
        "category": "Star Cluster",
        "source_url": "https://www.eso.org/public/images/eso4/",
        "image_url": "https://cdn.eso.org/images/screen/eso4.jpg",
        "image_credit": "ESO",
        "license_information": "CC BY 4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "local_image_path": "Datasets/Image/eso4.jpg",
    },
]


@pytest.fixture()
def corpus(tmp_path: Path) -> Path:
    """metadata.csv palsu yang memenuhi kontrak Anggota 2."""
    path = tmp_path / "metadata.csv"
    pd.DataFrame(ROWS, columns=COLUMNS).to_csv(path, index=False)
    return path


# ---------------------------------------------------------------------------
# 1. BM25 <-> lapisan data Anggota 2
# ---------------------------------------------------------------------------


def test_build_bm25_from_data_layer(corpus: Path, tmp_path: Path):
    out = tmp_path / "bm25_index.json"
    index = build_bm25.build_from_data_layer(corpus, out)

    assert out.exists()
    assert index.size == len(ROWS)
    # Indeks yang disimpan lalu dimuat ulang identik.
    reloaded = BM25Index.load(out)
    assert reloaded.search_dicts("spiral galaxy") == index.search_dicts("spiral galaxy")


def test_build_bm25_cli_from_data(corpus: Path, tmp_path: Path):
    out = tmp_path / "cli_index.json"
    code = build_bm25._main(["--from-data", "--metadata", str(corpus), "--out", str(out)])
    assert code == 0
    assert BM25Index.load(out).size == len(ROWS)


def test_search_bm25_enriches_with_corpus_metadata(corpus: Path, tmp_path: Path):
    index = build_bm25.build_from_data_layer(corpus, tmp_path / "bm25_index.json")
    set_index(index)
    try:
        raw = search_bm25("spiral galaxy", top_k=3)
    finally:
        set_index(None)

    assert raw, "kueri harus menghasilkan minimal satu dokumen"
    assert set(raw[0]) == {"image_id", "score", "method"}

    enriched = enrich_results(raw, path=corpus)
    best = enriched[0]
    assert best["found"] is True
    assert best["title"]
    assert best["license_information"] == "CC BY 4.0"
    assert best["method"] == "bm25"


# ---------------------------------------------------------------------------
# 2. Kontrak bersama BM25 & CLIP
# ---------------------------------------------------------------------------


def test_bm25_and_clip_share_contract_and_enrichment(corpus: Path, tmp_path: Path):
    index = build_bm25.build_from_data_layer(corpus, tmp_path / "bm25_index.json")
    bm25_hits = index.search_dicts("black hole", top_k=2)
    # Bentuk keluaran CLIP sesuai app/retrieval/clip.py (tanpa memuat torch/faiss).
    clip_hits = [{"image_id": "eso3", "score": 0.91, "method": "clip"}]

    assert set(bm25_hits[0]) == {"image_id", "score", "method"}
    assert set(clip_hits[0]) == {"image_id", "score", "method"}

    for hits in (bm25_hits, clip_hits):
        enriched = enrich_results(hits, path=corpus)
        assert [item["method"] for item in enriched] == [item["method"] for item in hits]
        assert all(item["found"] for item in enriched)


def test_enrich_results_marks_unknown_image_id(corpus: Path):
    enriched = enrich_results(
        [{"image_id": "tidak-ada", "score": 1.0, "method": "bm25"}], path=corpus
    )
    assert enriched[0]["found"] is False
    assert enriched[0]["has_image"] is False


# ---------------------------------------------------------------------------
# 3. Impor BM25 ringan (tidak menarik dependensi CLIP)
# ---------------------------------------------------------------------------


def test_bm25_import_does_not_pull_clip_dependencies():
    code = (
        "import sys\n"
        "from app.retrieval import bm25\n"
        "from app.retrieval import search_bm25\n"
        "assert 'faiss' not in sys.modules, 'faiss ikut terimpor'\n"
        "assert 'torch' not in sys.modules, 'torch ikut terimpor'\n"
        "print('ok')\n"
    )
    result = subprocess.run(
        [sys.executable, "-c", code],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    assert "ok" in result.stdout
