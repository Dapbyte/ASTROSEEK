# 03 — System Architecture, Deployment, & Retrieval Integration

> Bagian dari spesifikasi modular [ASTROSEEK_SDD.md](../../ASTROSEEK_SDD.md).  
> Mengonsolidasikan stack aktual dari [requirements.txt](../../requirements.txt), arsitektur sistem, integrasi BM25/CLIP/Metadata, serta strategi deployment 0 biaya.

---

## 1. Technology Stack

### 1.1 Frontend

| Layer | Teknologi | Peran | Status |
|---|---|---|---|
| Framework & Build | React 19 + Vite + TypeScript | Komponen UI type-safe dan SPA build (`frontend/`) | `[IMPLEMENTED]` |
| Styling, Animasi, & Icons | Tailwind CSS + `framer-motion` + `lucide-react` | Dark theme responsif, animasi terstruktur (`MotionConfig reducedMotion="user"`), dan ikon | `[IMPLEMENTED]` |
| Routing & State | React Router + TanStack Query + Native Fetch | Navigasi Search/Evaluation/About serta cache & health polling | `[IMPLEMENTED]` |
| Testing | Vitest + React Testing Library | Pengujian komponen, sanitasi XSS, dan offline fallback | `[IMPLEMENTED]` |

*Prinsip frontend:* hindari Redux atau state manager berat pada MVP; cukup React state + TanStack Query.

### 1.2 Backend, Retrieval, & Corpus (Tersinkron dengan kode aktual)

| Layer | Teknologi & Lokasi Aktual | Peran | Status |
|---|---|---|---|
| Python Runtime | Python 3.10+ (CI memakai Python 3.13) | Backend, retrieval, indexing, corpus | `[IMPLEMENTED]` |
| Data & Corpus Pipeline | `pandas>=2.0`, `pillow>=10.0` di [app/prepare_corpus.py](../../app/prepare_corpus.py) & [app/data/metadata_store.py](../../app/data/metadata_store.py) | Validasi korpus (8.149 dokumen) & akses metadata satu pintu | `[IMPLEMENTED]` |
| Lexical Retrieval | Pure stdlib Python di [app/retrieval/bm25.py](../../app/retrieval/bm25.py) & [app/indexing/build_bm25.py](../../app/indexing/build_bm25.py) | BM25 Okapi + indeks `indexes/bm25/bm25_index.json` | `[IMPLEMENTED]` |
| Semantic Retrieval | `torch>=2.2`, `transformers>=4.44,<5`, `faiss-cpu>=1.8`, `numpy>=1.26` di [app/retrieval/clip.py](../../app/retrieval/clip.py), [vector_search.py](../../app/retrieval/vector_search.py), [build_clip_index.py](../../app/indexing/build_clip_index.py) | CLIP (`openai/clip-vit-base-patch32`, 512-d) + FAISS `IndexFlatIP` (L2-normalized cosine) | `[IMPLEMENTED]` |
| ESO Scraper | `requests`, `beautifulsoup4`, `python-dotenv`, `nbformat` di [Scrapper/ESO_Scraper_Reviewed_FIXED_v3.ipynb](../../Scrapper/ESO_Scraper_Reviewed_FIXED_v3.ipynb) | Pengambilan katalog, lisensi, checkpoint, dan unduhan gambar | `[IMPLEMENTED]` |
| API Layer | FastAPI + Uvicorn + Pydantic (`app/api/`, `app/schemas/`, `app/services/`) | REST API JSON, thumbnail cache 320px, dan validasi `image_id` | `[IMPLEMENTED]` |
| Evaluation & Monitoring | `psutil>=5.9`, `pytest>=8.0` + modul `app/evaluation/` | Pengukuran RSS/latensi, nDCG@K, MRR, pooling, dan pengujian | `[IMPLEMENTED]` |

---

## 2. High-Level & Deployment Architecture

### 2.1 Arsitektur Runtime

```text
+--------------------------- Browser (Vercel Hobby) ---------------------------+
| React + Vite + TypeScript                                                    |
|  - Search Composer / Method & Top-K / Result Grid / Image Detail Dialog      |
|  - Fallback: Static Demo Mode ("Mode demo terekam") + About + Eval Summary  |
+-------------------+-----------------------------------+----------------------+
                    | HTTPS JSON (VITE_API_BASE_URL)    | HTTPS Asset (VITE_ASSET_BASE_URL)
                    v                                   v
+------------------ Cloudflare Quick Tunnel (*.trycloudflare.com) -------------+
                    | HTTP 127.0.0.1:8000 (1 Uvicorn worker)
                    v
+------------------ Laptop Lokal (FastAPI + Data + Models) --------------------+
| API Routes (/api/health, /api/search, /api/images/{image_id})                |
|   -> Search Service (inject rank, semaphore, timeout)                        |
|        |-- bm25  -> app/retrieval/bm25.py -> indexes/bm25/bm25_index.json    |
|        |-- clip  -> app/retrieval/clip.py -> indexes/clip/faiss.index        |
|   -> app/data/metadata_store.py -> Datasets/metadata.csv (~13 MB in-memory)  |
|   -> Datasets/Image/ (8.149 JPEG 1280px, ~2 GB) + optional thumbnail cache   |
+------------------------------------------------------------------------------+
```

### 2.2 Keputusan Deployment Baseline: Nol Biaya ([DECIDED])

Dengan batasan **0 biaya, tanpa kartu kredit/PayPal, dan tanpa domain berbayar**:
1. **Frontend di Vercel Hobby (Always-On):** host React SPA gratis (kuota non-komersial 100 GB transfer/bulan). Saat laptop mati, frontend tetap hidup dengan banner status backend offline, halaman About/Evaluation statis, dan mode demo terekam (10–20 kueri prahitung).
2. **Backend & Gambar Streaming dari Laptop via Cloudflare Quick Tunnel:** `cloudflared tunnel --url http://127.0.0.1:8000` memberi endpoint `https://*.trycloudflare.com` tanpa akun, tanpa kartu, dan tanpa domain. FastAPI melayani JSON serta streaming gambar/thumbnail langsung dari disk laptop.
3. **Alasan tidak memakai hosting backend cloud pada MVP:** bobot `torch` + `transformers` + `openai/clip-vit-base-patch32` membutuhkan **~1,5–2 GB RAM** saat inferensi (indeks FAISS sendiri hanya `8.149 × 512 × 4` ≈ 15,9 MiB), melebihi tier gratis 512 MB PaaS umum maupun Vercel Serverless Functions, sementara Hugging Face Docker compute umumnya mensyaratkan langganan berbayar.
4. **Alasan tidak memakai database eksternal (Postgres):** `Datasets/metadata.csv` hanya ~13 MB (8.149 baris) dan sudah dimuat ke dictionary in-memory oleh `metadata_store.py` dengan lookup O(1).
5. **Mitigasi bottleneck uplink & URL tunnel:**
   - **Thumbnail cache lokal (`?size=thumb`):** gambar 1280 px rata-rata `~0,25 MB` (20 gambar ≈ 4,9 MB ≈ 39,3 Mb pada uplink rumah). Result grid memuat thumbnail lokal ringan (`~20–30 KB`), sedangkan gambar `1280px` hanya di-stream ketika dialog detail dibuka, ditambah header `Cache-Control: public, max-age=86400`.
   - **Rotasi URL Quick Tunnel:** hostname `*.trycloudflare.com` berubah tiap restart; sebelum sesi demo, perbarui `VITE_API_BASE_URL` dan `VITE_ASSET_BASE_URL` di Vercel lalu redeploy, atau gunakan override runtime tervalidasi khusus `https://*.trycloudflare.com`.

### 2.3 Matriks Lingkungan (Single Source of Truth)

| Dimensi | P0 — Lokal (Dev & Evaluasi) | P1 — Demo 0 Biaya (Baseline) | P2 — Upgrade Opsional (R2 / Cloud) |
|---|---|---|---|
| **Biaya & Syarat** | Rp0 | Rp0, 0 kartu, 0 domain | Butuh kartu billing (R2) dan/atau domain (Named Tunnel) / VPS |
| **Frontend Host** | Vite dev (`http://localhost:5173`) | Vercel Hobby (`https://*.vercel.app`) | Vercel Hobby / Custom Domain |
| **`VITE_API_BASE_URL`** | `http://127.0.0.1:8000/api` | `https://<id>.trycloudflare.com/api` | Named Tunnel atau Cloud ML endpoint |
| **`VITE_ASSET_BASE_URL`** | `http://127.0.0.1:8000` | `https://<id>.trycloudflare.com` | Cloudflare R2 (`https://...`) |
| **Sumber Gambar** | `Datasets/Image/` via FastAPI | `Datasets/Image/` (+ thumb cache) via FastAPI | Cloudflare R2 (hanya item `manifest.csv`) |
| **Inferensi & Metadata** | Laptop lokal | Laptop lokal (`workers=1`) | Laptop Named Tunnel atau Cloud (mis. ONNX text-only) |
| **Saat Laptop Mati** | Tidak jalan | Frontend Vercel hidup + banner offline + demo statis | Gambar R2 tetap hidup (atau full 24/7 jika P2 cloud) |

### 2.4 Architectural Rules

1. React tidak pernah mengimpor atau mengeksekusi modul Python secara langsung; satu-satunya jalur runtime adalah REST API FastAPI.
2. Frontend memisahkan `VITE_API_BASE_URL` dan `VITE_ASSET_BASE_URL` serta menyusun URL aset dari `image_key`; jangan hardcode path atau mengasumsikan API dan aset berada di origin Vercel.
3. `workers=1` wajib dipakai pada Uvicorn agar bobot model CLIP tidak terduplikasi di RAM, dilindungi semaphore konkurensi kecil, timeout, dan HTTP `429` bila antrean penuh.
4. BM25 dan CLIP tetap dua jalur terpisah tanpa hybrid retrieval dan tanpa fallback diam-diam bila indeks salah satu metode belum siap.
5. `image_id` adalah satu-satunya kunci dokumen lintas metadata, nama file, BM25, CLIP/FAISS, dan qrels.

---

## 3. Pipeline Data & Retrieval Integration

### 3.1 Alur Offline: Data Mentah -> Korpus -> Indeks

```text
Datasets_astroseek.zip (8.160 baris full_dataset.csv + 8.150 gambar)
       |
       v  [Ekstrak ke Datasets/ + jalankan python app/prepare_corpus.py]
Datasets/metadata.csv (8.149 dokumen) + manifest.csv + excluded_items.csv + validation_report.json
       |
       +--------------------------------+----------------------------------+
       |                                |                                  |
       v                                v                                  v
BM25 Builder                     CLIP Index Builder               (Opsional P1) Thumbnail Cache
app/indexing/build_bm25.py       app/indexing/build_clip_index.py  Datasets/Thumbnails/ (~320px, "resized")
       |                                |
       v                                v
indexes/bm25/bm25_index.json     indexes/clip/{faiss.index, image_id_mapping.json, clip_config.json}
```

### 3.2 Integrasi Retrieval & Metadata Enrichment

- **BM25 (`app/retrieval/bm25.py`):** memanggil `search_bm25(query, top_k=10)` menggunakan `indexes/bm25/bm25_index.json`. Mengembalikan `[{"image_id", "score", "method": "bm25"}]`.
  - *Catatan sinkronisasi field:* sesuai [docs/bm25.md](../bm25.md#L21-L35), indeks BM25 saat ini memakai `title` (bobot 2.0), `object_name` (2.0), dan `description` (1.0) serta mengecualikan `category`, sedangkan `metadata_store.INDEX_TEXT_FIELDS` menyertakan `category`. Pemilik BM25 boleh memilih subset field via `documents(fields=...)`; setiap perubahan field wajib diikuti rebuild `bm25_index.json`.
- **CLIP (`app/retrieval/clip.py` & `vector_search.py`):** memanggil `search_clip(query, top_k=10)` dengan encoder `openai/clip-vit-base-patch32` (text tower saat runtime; embedding gambar 512-d dihitung offline) dan `faiss.IndexFlatIP` (cosine similarity ter-L2-normalize) + `image_id_mapping.json`. Mengembalikan `[{"image_id", "score", "method": "clip"}]`.
- **Service Dispatcher (`app/services/search_service.py` — `[IMPLEMENTED]`):** memilih `search_bm25` atau `search_clip` berdasarkan `method`, menyuntikkan `rank` (1-based) sesuai urutan hasil, memanggil `metadata_store.enrich_results()`, mengganti kredit kosong (`eso9954d`) dengan `"ESO"`, dan menyusun payload sesuai [04_API_AND_DATA_CONTRACT.md](04_API_AND_DATA_CONTRACT.md).

---

## 4. Repository Structure (Tersinkron dengan Kondisi Aktual)

```text
ASTROSEEK/
├── README.md
├── ASTROSEEK_SDD.md                          # Master Index & SSOT
├── requirements.txt
├── pytest.ini
├── .env / .env.example / .gitignore
├── .github/workflows/ci.yml
│
├── Scrapper/
│   └── ESO_Scraper_Reviewed_FIXED_v3.ipynb   # [IMPLEMENTED] Scraper ESO
│
├── Datasets/                                 # Lokal (gambar & CSV mentah tidak di-commit)
│   ├── full_dataset.csv                      # Output mentah scraper (dari Datasets_astroseek.zip)
│   ├── Image/                                # 8.150 berkas JPEG 1280px (<image_id>.jpg)
│   ├── metadata.csv                          # Korpus final (8.149 baris) hasil prepare_corpus.py
│   ├── metadata_sample.csv                   # 300 sampel dev UI (seed 67)
│   ├── manifest.csv                          # Audit file + SHA-256 + dimensi
│   ├── excluded_items.csv                    # 11 item dikeluarkan beserta alasannya
│   └── validation_report.json                # Angka sumber kebenaran korpus
│
├── indexes/
│   ├── bm25/bm25_index.json                  # [IMPLEMENTED] (4,39 MB; 8.149 dok)
│   └── clip/                                 # [IMPLEMENTED] (8.149 gambar; 15,92 MB faiss.index)
│       ├── faiss.index
│       ├── image_id_mapping.json
│       ├── clip_config.json
│       └── embeddings_cache.npz
│
├── scripts/
│   └── start_demo.ps1                        # [IMPLEMENTED] Startup Uvicorn + Cloudflare Tunnel
│
├── app/
│   ├── prepare_corpus.py                     # [IMPLEMENTED] Pembersih & validator korpus
│   ├── data/metadata_store.py                # [IMPLEMENTED] Akses metadata & enrich_results()
│   ├── indexing/
│   │   ├── build_bm25.py                     # [IMPLEMENTED]
│   │   ├── benchmark_bm25.py                 # [IMPLEMENTED]
│   │   └── build_clip_index.py               # [IMPLEMENTED]
│   ├── retrieval/
│   │   ├── bm25.py                           # [IMPLEMENTED]
│   │   ├── clip.py                           # [IMPLEMENTED]
│   │   └── vector_search.py                  # [IMPLEMENTED]
│   ├── evaluation/
│   │   ├── clip_check.py                     # [IMPLEMENTED]
│   │   └── evaluate.py / metrics.py          # [IMPLEMENTED] nDCG@K, MRR, MAP, P@K, pooling
│   ├── api/                                  # [IMPLEMENTED] FastAPI app, routes, CORS, error handlers
│   ├── schemas/                              # [IMPLEMENTED] Pydantic schemas
│   └── services/                             # [IMPLEMENTED] search_service.py
│
├── frontend/                                 # [IMPLEMENTED] TopHeader, SearchComposer, TopKDropdown, ComparisonView, EvaluationModal, vercel.json
├── evaluation/                               # [IMPLEMENTED] queries.csv (25), pool_candidates.csv (464), qrels.csv, results/
├── docs/
│   ├── CORPUS_SCHEMA.md                      # [IMPLEMENTED] Kontrak data 17 kolom
│   ├── DATA_CARD.md                          # [IMPLEMENTED] Statistik & lisensi korpus
│   ├── bm25.md                               # [IMPLEMENTED] Dokumentasi BM25
│   └── specs/                                # [IMPLEMENTED] 6 modul SDD ini
└── tests/
    ├── test_data.py                          # [IMPLEMENTED]
    ├── test_bm25.py                          # [IMPLEMENTED]
    ├── test_clip.py                          # [IMPLEMENTED]
    ├── test_api_search.py / test_search_service.py  # [IMPLEMENTED]
    └── fixtures/sample_metadata.csv          # [IMPLEMENTED]
```

---

## 5. Environment Configuration & Local Commands

### 5.1 Environment Variables

```env
# --- Corpus & Retrieval (sesuai app/data/metadata_store.py & app/retrieval/bm25.py) ---
ASTROSEEK_METADATA=Datasets/metadata.csv
ASTROSEEK_IMAGE_DIR=Datasets/Image
ASTROSEEK_THUMB_DIR=Datasets/Thumbnails
ASTROSEEK_BM25_INDEX=indexes/bm25/bm25_index.json
CLIP_INDEX_DIR=indexes/clip

# --- Backend API (FastAPI di laptop) ---
API_HOST=127.0.0.1
API_PORT=8000
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
# CORS_ORIGIN_REGEX=https://.*\.vercel\.app
ASTROSEEK_MAX_CONCURRENT_SEARCHES=4

# --- Frontend (frontend/.env.local & Vercel Environment Variables) ---
VITE_API_BASE_URL=http://127.0.0.1:8000/api
VITE_ASSET_BASE_URL=http://127.0.0.1:8000
```

*Catatan:* pada `frontend/`, sertakan `frontend/vercel.json` berisi rewrite `/(.*) -> /index.html` agar navigasi React Router (`/evaluation`, `/about`) tidak menghasilkan 404 saat di-refresh di Vercel.

### 5.2 Perintah Pengembangan & Demo

```powershell
# 1. Setup & bangun korpus (jika baru mengekstrak Datasets_astroseek.zip)
python -m pip install -r requirements.txt
python app/prepare_corpus.py

# 2. Bangun indeks (jika belum tersedia di disk)
python -m app.indexing.build_bm25 --metadata Datasets/metadata.csv
python -m app.indexing.build_clip_index --csv Datasets/metadata.csv

# 3. Jalankan pengujian existing
python -m pytest tests/test_data.py tests/test_bm25.py tests/test_clip.py -v

# 4. Jalankan backend demo (1 worker wajib untuk RAM CLIP)
python -m uvicorn app.api.main:app --host 127.0.0.1 --port 8000 --workers 1

# 5. Jalankan Cloudflare Quick Tunnel (di terminal terpisah untuk demo P1)
cloudflared tunnel --url http://127.0.0.1:8000
```
