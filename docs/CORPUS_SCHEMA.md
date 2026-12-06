# Kontrak Data Korpus AstroSeek

Dokumen ini adalah **kesepakatan data** antara empat komponen sistem: korpus (Anggota 2),
BM25 (Anggota 3), CLIP + FAISS (Anggota 1), dan antarmuka/evaluasi (Anggota 4).
Selama kontrak ini dipatuhi, komponen dapat dikerjakan paralel tanpa saling menunggu.

---

## 1. Prinsip dasar

1. **`image_id` adalah satu-satunya kunci dokumen.** Tidak ada nomor urut baris, nama
   file acak, atau indeks posisi yang dipakai sebagai identitas.
2. **`image_id` tidak diubah oleh pipeline.** Nilainya diambil apa adanya dari scraper,
   termasuk huruf besar/kecilnya, agar sama dengan nama halaman ESO
   (`https://www.eso.org/public/images/<image_id>/`).
3. **Satu dokumen = satu baris `metadata.csv` = satu berkas gambar = satu vektor CLIP
   = satu dokumen BM25.**
4. `metadata.csv` dan `manifest.csv` **di-commit** (~13 MB) supaya anggota lain dapat
   membangun BM25, UI, dan qrels tanpa menyalin 2 GB gambar. Gambar, CSV mentah,
   indeks, dan embedding tetap tidak di-commit dan harus dibangun/diperoleh ulang.

---

## 2. Aturan `image_id`

| Aturan | Nilai |
|---|---|
| Sumber | Field `image_id` hasil scraping, fallback segmen terakhir URL halaman ESO |
| Panjang | 1–100 karakter |
| Karakter terlarang | `/ \ : * ? " < > \|`, karakter kontrol, `..`, diawali titik |
| Case | **Case-sensitive.** `dsc6329-cc` ≠ `_DSC6329-CC` |
| Duplikat | Ditolak; baris pertama menang, sisanya masuk `excluded_items.csv` |
| Nama file | `<image_id>.<ext>` di `Datasets/Image/`, mis. `Datasets/Image/eso2208-eht-mwa.jpg` |

> Catatan penting: pada Windows, dua id yang hanya berbeda huruf besar/kecil akan
> menunjuk berkas yang sama. Pipeline mendeteksi hal ini dan mengeluarkan salah satunya
> (`exclusion_reason = duplicate_image_path`). Di Linux/Colab keduanya adalah file
> berbeda, jadi jangan mengandalkan perilaku case-insensitive Windows.

---

## 3. Struktur folder

```text
AstroSeek/
├── Scrapper/
│   └── ESO_Scraper_Reviewed_FIXED_v3.ipynb   # pengambilan data mentah
├── Datasets/                                 # sebagian besar tidak di-commit
│   ├── full_dataset.csv                      # mentah scraper, tidak di-commit
│   ├── Image/                                # 1 berkas gambar per image_id
│   ├── metadata.csv                          # KORPUS FINAL (dipakai semua komponen)
│   ├── metadata_sample.csv                   # 300 dokumen untuk dev UI (seed 67)
│   ├── manifest.csv                          # image_id ↔ path ↔ checksum ↔ metadata ringkas
│   ├── excluded_items.csv                    # yang tidak masuk korpus + alasannya
│   └── validation_report.json                # laporan validasi yang dapat diaudit
├── app/
│   ├── prepare_corpus.py                     # pipeline korpus (Anggota 2)
│   ├── data/metadata_store.py                # satu pintu akses metadata & gambar
│   ├── retrieval/                            # bm25.py (A3), clip.py (A1)
│   ├── indexing/                             # build_bm25.py (A3), build_clip_index.py (A1)
│   └── evaluation/                           # query set, qrels, evaluasi (A4)
├── tests/
│   ├── test_data.py                          # pengujian korpus (Anggota 2)
│   ├── test_bm25.py                          # (Anggota 3)
│   └── test_clip.py                          # (Anggota 1)
├── docs/
│   ├── CORPUS_SCHEMA.md                      # dokumen ini
│   └── DATA_CARD.md                          # sumber, lisensi, keterbatasan
├── requirements.txt
└── README.md
```

---

## 4. Skema `metadata.csv`

Satu baris per dokumen, UTF-8, dipisah koma, **tanpa** kolom indeks tambahan.
Urutan baris diurutkan berdasarkan `image_id` (case-fold) agar reproducible.

| Kolom | Tipe | Wajib | Deskripsi | Contoh |
|---|---|---|---|---|
| `image_id` | string | ya | Kunci unik dokumen | `eso2208-eht-mwa` |
| `title` | string | ya | Judul gambar dari ESO | `First image of our black hole` |
| `description` | string | ya | Deskripsi; paragraf duplikat sudah dibuang | `This is the first image of Sgr A*…` |
| `object_name` | string | tidak | Nama objek astronomi (boleh kosong) | `Milky Way Galactic Centre` |
| `category` | string | tidak | Kategori ESO | `Galaxies` |
| `distance` | string | tidak | Jarak objek (teks bebas, sering kosong) | `27 000 light-years` |
| `image_url` | string | tidak | URL berkas gambar di CDN ESO | `https://cdn.eso.org/images/screen/…jpg` |
| `publication_image_url` | string | tidak | Varian resolusi publikasi | `https://cdn.eso.org/images/publicationjpg/…jpg` |
| `source_url` | string | ya | Halaman detail ESO (sumber & atribusi) | `https://www.eso.org/public/images/eso2208-eht-mwa/` |
| `image_credit` | string | ya* | Kredit pembuat gambar | `EHT Collaboration` |
| `license_information` | string | ya | Ringkasan lisensi item | `Creative Commons Attribution 4.0 …` |
| `license_status` | string | ya | `default_license` / `specific_exception` / … | `default_license` |
| `license_reason` | string | ya | Dasar keputusan lisensi | `Merujuk tautan kebijakan umum ESO …` |
| `license_url` | string | ya | URL ketentuan lisensi | `https://www.eso.org/public/copyright/` |
| `release_date` | string | tidak | Tanggal rilis di ESO (format asli) | `12 May 2022, 15:07` |
| `download_status` | string | ya | `downloaded` untuk korpus final | `downloaded` |
| `local_image_path` | string | ya | Path relatif root repo | `Datasets/Image/eso2208-eht-mwa.jpg` |

\* Boleh kosong pada sebagian kecil data; antarmuka wajib menangani nilai kosong.

**Kolom yang dipakai BM25 (default):** `title`, `description`, `object_name`, `category`.
Daftar ini tersedia sebagai `app.data.metadata_store.INDEX_TEXT_FIELDS` dan boleh
diubah Anggota 3 lewat parameter `fields=`; yang wajib hanya: satu string per `image_id`.

**Kolom yang dipakai CLIP:** `image_id` + berkas gambar (`local_image_path`).

---

## 5. Skema `manifest.csv`

Menghubungkan `image_id`, berkas gambar, dan metadata ringkas — dipakai untuk audit
korpus, cache embedding, dan debug tampilan.

| Kolom | Deskripsi |
|---|---|
| `image_id` | Kunci dokumen |
| `image_name` | Nama berkas persis di disk |
| `image_path` | Path relatif root repo |
| `width`, `height` | Dimensi piksel hasil dekode PIL |
| `image_format` | `JPEG`, `PNG`, … |
| `file_size_bytes` | Ukuran berkas |
| `sha256` | Checksum isi berkas (deteksi duplikat, kunci cache embedding) |
| `title`, `category`, `source_url`, `image_credit`, `license_information`, `license_url` | Metadata ringkas untuk atribusi |

---

## 6. `excluded_items.csv`

Berisi **semua** baris yang tidak masuk korpus, dengan seluruh kolom metadata asli
ditambah:

| Kolom | Deskripsi |
|---|---|
| `exclusion_reason` | Alasan utama (lihat tabel di bawah) |
| `exclusion_detail` | Detail tambahan (status lisensi, error gambar, id yang bentrok) |

Alasan yang mungkin muncul:

| `exclusion_reason` | Arti |
|---|---|
| `invalid_image_id` | Id kosong / memuat karakter terlarang |
| `duplicate_image_id` | Id muncul lebih dari sekali |
| `download_not_successful` | `download_status` bukan `downloaded` |
| `license_not_accepted` | Lisensi bukan `default_license` (item ditahan untuk pemeriksaan) |
| `missing_image_path` | Kolom path kosong |
| `unsafe_image_path` | Path memuat `..` atau karakter kontrol |
| `missing_image_file` | Berkas tidak ditemukan di `Datasets/Image/` |
| `unreadable_image` | Berkas gagal didekode PIL (rusak/terpotong) |
| `duplicate_image_path` | Dua id menunjuk berkas yang sama |
| `duplicate_image_content` | Checksum isi gambar identik |
| `empty_text_metadata` | `title`, `description`, dan `object_name` kosong semua |

Item berlisensi khusus **tetap disimpan metadatanya** di sini agar keputusan lisensi
dapat diaudit, tetapi tidak diunduh dan tidak masuk korpus.

---

## 7. `validation_report.json`

Laporan mesin-terbaca hasil `prepare_corpus.py`:

```jsonc
{
  "pipeline_version": "1.0.0",
  "generated_at": "…",
  "config": { "seed": 67, "sample_size": 300, "max_corpus_size": 10000, … },
  "inputs": { "raw_rows": 8160, "raw_license_status_counts": { … } },
  "corpus": { "documents": …, "total_image_megabytes": …, "category_counts": { … } },
  "exclusions": { "total": …, "by_reason": { … } },
  "quality_checks": { "duplicate_image_ids": 0, "duplicate_image_paths": 1, … },
  "warnings": [ … ]
}
```

Angka pada laporan ini adalah sumber kebenaran untuk bagian "deskripsi korpus" di
laporan akhir proyek — jangan menuliskan jumlah dokumen secara manual.

---

## 8. Resolusi path gambar

`local_image_path` **selalu** relatif terhadap root repository dan memakai `/`
(mis. `Datasets/Image/eso2208-eht-mwa.jpg`). Untuk mendapatkan path absolut:

```python
from app.data import get_image_path
path = get_image_path("eso2208-eht-mwa")   # -> "C:/…/Datasets/Image/eso2208-eht-mwa.jpg"
```

Aturan resolusi di `metadata_store`:

1. Path relatif → digabung dengan root repo.
2. Jika tidak ada → cari `<nama berkas>` di `Datasets/Image/`.
3. Jika masih tidak ada → `image_path = ""` dan `has_image = "False"`.

Jangan menyimpan path absolut di CSV: path absolut Windows tidak berlaku di Colab/Linux.

---

## 9. Kontrak hasil retrieval (BM25 & CLIP)

Kedua metode mengembalikan **daftar kamus dengan urutan menurun berdasarkan skor**:

```python
[
    {"image_id": "eso2208-eht-mwa", "score": 8.42, "method": "bm25", "rank": 1},
    {"image_id": "eso1907a",        "score": 7.90, "method": "bm25", "rank": 2},
]
```

- `score` bebas skalanya (BM25 bukan probabilitas; CLIP cosine similarity juga bukan
  probabilitas). **Jangan** membandingkan skor mentah antar-metode.
- `rank` mulai dari 1 dan wajib konsisten dengan urutan daftar.
- `method` bernilai `"bm25"` atau `"clip"`.
- Tidak boleh ada `image_id` ganda dalam satu hasil.

Fungsi publik yang disepakati:

```python
def search_bm25(query: str, top_k: int = 10) -> list[dict]: ...
def search_clip(query: str, top_k: int = 10) -> list[dict]: ...
def get_metadata(image_id: str) -> dict | None: ...   # sudah tersedia di app.data
```

---

## 10. API `app/data/metadata_store.py` (disediakan Anggota 2)

```python
from app.data import metadata_store as store

# --- BM25: dokumen siap indeks -------------------------------------------
docs = store.documents()                 # [{"image_id", "text", …}, …]
# Anggota 3 tinggal melakukan tokenisasi/stopword removal pada doc["text"].

# --- CLIP: daftar gambar untuk embedding ---------------------------------
for image_id, path in store.iter_images():
    image = Image.open(path).convert("RGB")
    ...

# --- Antarmuka: tempelkan metadata ke hasil retrieval --------------------
results = search_bm25(query, top_k=10)
cards = store.enrich_results(results)    # + title, image_path, credit, license, source_url

# --- Detail satu dokumen -------------------------------------------------
meta = store.get_metadata("eso2208-eht-mwa")
```

Fungsi lain: `get_many(ids)`, `get_image_path(id)`, `corpus_stats()`,
`validate_corpus()`, `load_metadata()` (DataFrame + indeks), `build_document_text(row, fields)`.

Cache: metadata di-cache berdasarkan `(path, mtime, ukuran file)`. Setelah
`prepare_corpus.py` dijalankan ulang, pemanggilan berikutnya otomatis memuat versi baru.

Konfigurasi lokasi (opsional, untuk Colab):

```bash
export ASTROSEEK_METADATA=/content/drive/MyDrive/AstroSeek/Datasets/metadata.csv
export ASTROSEEK_IMAGE_DIR=/content/drive/MyDrive/AstroSeek/Datasets/Image
```

---

## 11. Membangun ulang korpus

```bash
python app/prepare_corpus.py                    # default: seed 67, sampel 300
python app/prepare_corpus.py --no-hash          # lebih cepat (tanpa SHA-256)
python app/prepare_corpus.py --max-corpus 2000  # batasi ukuran korpus eksperimen
python app/prepare_corpus.py --seed 42 --sample-size 500
```

Setelah korpus berubah:

1. Jalankan ulang `prepare_corpus.py`.
2. Bangun ulang indeks BM25 dan FAISS (embedding lama tidak berlaku bila id berubah).
3. Periksa `validation_report.json` dan `excluded_items.csv`.
4. Catat `generated_at` laporan di laporan akhir.

---

## 12. Checklist integrasi

- [ ] Setiap `image_id` hasil retrieval ada di `metadata.csv` (uji: `validate_corpus()`).
- [ ] Setiap `image_id` punya berkas gambar (`has_image == "True"`).
- [ ] Metadata yang ditampilkan memuat `source_url`, `image_credit`, `license_information`,
      dan `license_url`.
- [ ] Daftar hasil tidak mengandung `image_id` ganda.
- [ ] Skor tidak disebut sebagai probabilitas relevansi.
- [ ] Kasus `image_id` tidak ditemukan ditampilkan sebagai peringatan, bukan error fatal.
