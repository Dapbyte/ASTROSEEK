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
│   └── bm25/bm25_index.json          # indeks BM25 siap pakai
├── app/
│   ├── retrieval/bm25.py             # mesin BM25 + search_bm25() (Anggota 3)
│   ├── retrieval/clip.py             # text-to-image CLIP + FAISS (Anggota 1)
│   ├── indexing/build_bm25.py        # pembangun indeks BM25 (Anggota 3)
│   ├── indexing/build_clip_index.py  # pembangun indeks CLIP (Anggota 1)
│   └── indexing/benchmark_bm25.py    # benchmark latensi & memori (Anggota 3)
├── tests/
│   ├── test_bm25.py                  # unit test BM25 (Anggota 3)
│   ├── test_clip.py                  # unit test CLIP (Anggota 1)
│   └── fixtures/sample_metadata.csv  # sampel metadata untuk demo & uji
├── docs/bm25.md                      # dokumentasi BM25 & keputusan preprocessing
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

1. Download File dataset melalui Google Drive
2. Letakkan persis di `Datasets/full_dataset.csv` dan `Datasets/Image/`.
3. Jalankan pipeline korpus:

```bash
python app/prepare_corpus.py
```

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
| 1 | CLIP + FAISS | Implementasi tersedia |
| 2 | Arsitektur & korpus (scraper ESO) | Scraper tersedia |
| 3 | Indexing & baseline BM25 | Selesai (modul, indeks, tes, dokumentasi) |
| 4 | Antarmuka Streamlit & evaluasi | Belum ada di branch ini |

## Korpus, etika, dan lisensi

Korpus hanya memuat materi publik ESO yang izinnya jelas. Pengambilan data
mematuhi `robots.txt`, memakai request berurutan dengan jeda, serta menyimpan
sumber/kredit/lisensi setiap item. Dataset gambar dan metadata tidak di-commit
ke repositori; lihat `docs/bm25.md` dan notebook scraper untuk cara
membangunnya.
