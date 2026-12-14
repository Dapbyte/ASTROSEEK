# AstroSeek

Pencarian gambar astronomi berbasis korpus dan metadata publik
[European Southern Observatory (ESO)](https://www.eso.org/public/).

Pengguna memasukkan kueri teks, memilih metode pencarian, lalu memperoleh daftar
gambar yang terurut berdasarkan skor relevansi. Sistem menyediakan dua metode
yang dibandingkan dengan protokol evaluasi yang sama:

| Metode | Pendekatan | Pemilik |
|---|---|---|
| **BM25** | Lexical retrieval atas metadata (judul, deskripsi, nama objek). | Anggota 3 |
| **CLIP + FAISS** | Semantic text-to-image retrieval. | Anggota 1 |

## Struktur repositori

```text
AstroSeek/
├── Scrapper/                         # Scraper ESO (Anggota 2)
├── Datasets/                         # metadata.csv + Image/ (tidak di-commit)
├── indexes/
│   ├── bm25/bm25_index.json          # indeks BM25 siap pakai
│   └── clip/                         # indeks FAISS + embeddings CLIP (tidak di-commit)
├── app/
│   ├── api/                          # FastAPI app & endpoint /api/search, /api/images, /api/health
│   ├── services/                     # dispatcher pencarian, cache thumbnail, metadata store
│   ├── retrieval/bm25.py             # mesin BM25 + search_bm25() (Anggota 3)
│   ├── retrieval/clip.py             # text-to-image CLIP + FAISS (Anggota 1)
│   ├── indexing/build_bm25.py        # pembangun indeks BM25 (Anggota 3)
│   ├── indexing/build_clip_index.py  # pembangun indeks CLIP (Anggota 1)
│   ├── indexing/benchmark_bm25.py    # benchmark latensi & memori (Anggota 3)
│   └── evaluation/                   # metrik, runner evaluasi (--seed), & generator grafik
├── frontend/                         # antarmuka React + Vite + TypeScript (Anggota 4)
├── evaluation/
│   ├── queries.csv                   # 25 kueri uji seimbang
│   ├── pool_candidates.csv           # kandidat pooling BM25 + CLIP
│   ├── qrels.csv                     # 464 relevance judgment (skala 0/1/2)
│   └── results/                      # evaluation_summary.json & grafik perbandingan PNG
├── scripts/                          # skrip bantu start_demo.ps1 (lokal & Quick Tunnel)
├── tests/                            # unit & integration tests (data, BM25, CLIP, API, evaluasi)
├── docs/                             # dokumentasi korpus, BM25, & spesifikasi modular (specs/)
├── ASTROSEEK_SDD.md                  # peta spesifikasi desain sistem
├── requirements.txt
└── .github/workflows/ci.yml
```

## Persiapan

```bash
python -m pip install -r requirements.txt
```

## Menyiapkan data

Gambar dan CSV mentah **tidak disimpan di Git** (ukurannya ±2 GB)

## Memakai dataset yang sudah ada 

1. Ekstrak arsip `Datasets_astroseek.zip` (atau unduh dari Google Drive tim) ke folder `Datasets/` sehingga tersedia `Datasets/full_dataset.csv` dan `Datasets/Image/`.
2. Jalankan pipeline validasi korpus:

```bash
python app/prepare_corpus.py
```

Hasilnya berupa `Datasets/metadata.csv` (8.149 dokumen tervalidasi), `Datasets/manifest.csv`, `Datasets/excluded_items.csv`, dan `Datasets/validation_report.json`. Rincian skema ada di [`docs/CORPUS_SCHEMA.md`](docs/CORPUS_SCHEMA.md) dan [`docs/DATA_CARD.md`](docs/DATA_CARD.md).

## BM25 (baseline leksikal — Anggota 3)

Dokumentasi lengkap: [`docs/bm25.md`](docs/bm25.md).

```bash
# bangun indeks dari metadata korpus (hasil scraper Anggota 2)
python -m app.indexing.build_bm25 --metadata Datasets/metadata.csv

# uji cepat sebuah kueri
python -m app.retrieval.bm25 "spiral galaxy" --top-k 5

# ukur latensi & kebutuhan memori indeks
python -m app.indexing.benchmark_bm25 --repeats 5

# jalankan unit test
python -m pytest tests/test_bm25.py -v
```

Fungsi untuk antarmuka (kontrak sama dengan CLIP):

```python
from app.retrieval.bm25 import search_bm25

search_bm25("carina nebula", top_k=10)
# [{"image_id": "eso0002b", "score": 7.572068, "method": "bm25"}, ...]
```

> Skor BM25 adalah **skor peringkat**, bukan probabilitas relevansi. Jangan
> membandingkan nilai mentahnya dengan cosine similarity CLIP.

## Status per anggota

| Anggota | Peran | Status |
|---|---|---|
| 1 | CLIP + FAISS | Selesai (modul, indeks penuh 8.149 gambar, uji & benchmark `clip_check.py`) |
| 2 | Arsitektur & korpus (scraper ESO) | Selesai (`prepare_corpus.py`, 8.149 dokumen tervalidasi, `DATA_CARD.md`) |
| 3 | Indexing & baseline BM25 | Selesai (modul, indeks penuh, tes, dokumentasi) |
| 4 | Antarmuka React + Vite + FastAPI & evaluasi | Selesai (API FastAPI, UI React + perbandingan dinamis BM25 vs CLIP, benchmark 25 kueri + 464 qrels, grafik komparasi, error analysis, `scripts/start_demo.ps1`) |

## Menjalankan Aplikasi Web (Lokal & Demo Quick Tunnel)

```powershell
# 1. Mode cepat via skrip demo (mengaktifkan cache CLIP offline, --workers 1, dan opsional Quick Tunnel)
.\scripts\start_demo.ps1 -Mode local
.\scripts\start_demo.ps1 -Mode tunnel -WarmupClip

# Atau jalankan manual:
python -m uvicorn app.api.main:app --host 127.0.0.1 --port 8000 --workers 1

# 2. Jalankan frontend React + Vite di terminal terpisah
cd frontend
npm install
npm run dev
```

Untuk demo publik 0 biaya via Vercel, jalankan `cloudflared tunnel --url http://127.0.0.1:8000` lalu arahkan `VITE_API_BASE_URL` dan `VITE_ASSET_BASE_URL` ke URL HTTPS Quick Tunnel tersebut (atau buka URL Vercel dengan parameter `?tunnel=https://<id>.trycloudflare.com`).

## Evaluasi BM25 vs CLIP

| Metode | nDCG@5 | nDCG@10 | MRR | MAP | P@10 | Latensi Mean | Ukuran Indeks |
|---|---:|---:|---:|---:|---:|---:|---:|
| **BM25** | `0.8897` | `0.8724` | `1.0000` | `0.6503` | `0.9360` | `0.75 ms` | `4,39 MB` |
| **CLIP + FAISS** | `0.5733` | `0.5916` | `0.7624` | `0.3714` | `0.7040` | `24.69 ms` | `15,92 MB` |

![Grafik Perbandingan BM25 vs CLIP](evaluation/results/bm25_vs_clip_comparison.png)

```powershell
# Hasilkan kandidat pooling BM25 + CLIP
python -m app.evaluation.evaluate --methods bm25 clip --top-k 10 --seed 67 --pool-out evaluation/pool_candidates.csv

# Hitung nDCG@5, nDCG@10, MRR, MAP, Precision@K, dan latensi
python -m app.evaluation.evaluate --methods bm25 clip --top-k 10 --k-values 5 10 --seed 67

# Hasilkan grafik perbandingan BM25 vs CLIP
python -m app.evaluation.plot_results
```

## Spesifikasi & Dokumentasi Desain

Peta lengkap spesifikasi produk, UI dark theme, kontrak API/data, protokol evaluasi, dan rencana deployment nol biaya tersedia pada [`ASTROSEEK_SDD.md`](ASTROSEEK_SDD.md) dan modul-modulnya di [`docs/specs/`](docs/specs/).

## Korpus, etika, dan lisensi

Korpus hanya memuat materi publik ESO yang izinnya jelas. Pengambilan data
mematuhi `robots.txt`, memakai request berurutan dengan jeda, serta menyimpan
sumber/kredit/lisensi setiap item. Dataset gambar dan metadata tidak di-commit
ke repositori; lihat `docs/bm25.md` dan notebook scraper untuk cara
membangunnya.
