# 06 — Implementation Roadmap, Decisions, & Workflow

> Bagian dari spesifikasi modular [ASTROSEEK_SDD.md](../../ASTROSEEK_SDD.md).  
> Status fase disinkronkan dengan kondisi aktual kode di `app/`, `Datasets/`, `indexes/`, dan `tests/`.

---

## 1. Development Phases

### Phase 0 — Corpus, Retrieval Foundations, & Contract Alignment
- [x] `[IMPLEMENTED]` Scraper ESO dengan pemeriksaan lisensi, checkpoint, dan unduhan gambar (`Scrapper/ESO_Scraper_Reviewed_FIXED_v3.ipynb`).
- [x] `[IMPLEMENTED]` Pipeline validasi & pembentukan korpus `app/prepare_corpus.py` + `docs/CORPUS_SCHEMA.md` + `docs/DATA_CARD.md` (8.149 dokumen).
- [x] `[IMPLEMENTED]` `app/data/metadata_store.py` (17 kolom, `PUBLIC_FIELDS`, `enrich_results()`).
- [x] `[IMPLEMENTED]` Baseline BM25 (`app/retrieval/bm25.py`, `app/indexing/build_bm25.py`, `indexes/bm25/bm25_index.json`, `docs/bm25.md`).
- [x] `[IMPLEMENTED]` Modul CLIP + FAISS (`app/retrieval/clip.py`, `vector_search.py`, `build_clip_index.py`).
- [x] `[IMPLEMENTED]` Bangun indeks BM25 penuh untuk 8.149 dokumen (`indexes/bm25/bm25_index.json`: 18.389 kosakata, rata-rata panjang 75,63 token).
- [x] `[IMPLEMENTED]` Bangun penuh indeks CLIP untuk 8.149 gambar lokal dari `Datasets/metadata.csv` (`indexes/clip/faiss.index` 15,92 MB dalam 845,8 s; RSS gabungan server 680,6 MB via `psutil`).
- [x] `[IMPLEMENTED]` Kunci kontrak `SearchResult` (`image_key`, `local_image_url`, `source_image_url`), `rank` injection, dan `/api/health` (`corpus_version`).

### Phase 1 — Frontend Foundation (React + Vite + TypeScript)
- [x] Inisialisasi `frontend/` (React, Vite, TS, Tailwind, Lucide, React Router, TanStack Query, `vercel.json`).
- [x] Terapkan dark theme design tokens (`#0B0D12`, `#191B20`, `#20232A`, `#8B9CFF`).
- [x] Bangun layout search-engine modern tanpa sidebar (`TopHeader`, `SearchComposer`, `MethodSelector` BM25/CLIP/Keduanya, `TopKDropdown`, `ComparisonView`, `EvaluationModal` via tombol melayang, dan animasi `framer-motion`) berbahasa Indonesia penuh.
- [x] Bangun ResultGrid, ResultCard (lazy thumbnail), dan DetailDialog (HTML escaping pada `description`, fallback `"ESO"`).
- [x] Bangun state lengkap: `Loading`, `Empty`, `ValidationError`, `IndexUnavailable`, serta `API_UNAVAILABLE` + **Mode demo terekam** (12 kueri nyata dual-metode BM25 & CLIP).

### Phase 2 — FastAPI API & BM25 Integration (`P0` Lokal)
- [x] Implementasikan `app/schemas/search.py`, `app/services/search_service.py` (injeksi `rank`, semaphore, `workers=1`), dan `app/api/` (`main.py`, `health.py`, `search.py`, `images.py` dengan `?size=thumb|full` + `Cache-Control`).
- [x] Hubungkan frontend ke `VITE_API_BASE_URL` & `VITE_ASSET_BASE_URL` dan uji API/service BM25.
- [x] Tambah `tests/test_api_search.py` dan `tests/test_search_service.py` (serta `frontend/src/App.test.tsx`).

### Phase 3 — CLIP Integration (`P0` Lokal)
- [x] Hubungkan `search_clip()` ke `search_service` dan validasi kesiapan di `/api/health` (`clip_ready: true`).
- [x] Uji pencarian E2E CLIP di API dan browser (`10/10` thumbnail termasuk ID berawalan `_`, detail dialog, dan format output identik dengan BM25).

### Phase 4 — Evaluation & Efficiency Measurements
- [x] Finalisasi ≥ 20 kueri seimbang di `evaluation/queries.csv` (25 kueri) dan `evaluation/pool_candidates.csv` (464 kandidat unik).
- [x] Jalankan pooling BM25 + CLIP dan susun `evaluation/qrels.csv` (464 penilaian blind terhadap metode: `{0: 90, 1: 77, 2: 297}`).
- [x] Implementasikan `app/evaluation/metrics.py` & `evaluate.py` (`nDCG@K`, `MRR`, `MAP`, `Precision@K` + `tests/test_evaluation.py`).
- [x] Catat benchmark BM25 & CLIP penuh (BM25 `0.8724` vs CLIP `0.5916` nDCG@10; RSS gabungan `680,6 MB`; rasio thumbnail `18,8×`) ke `evaluation/results/evaluation_summary.json` dan `frontend/src/data/evaluationSummary.ts`.

### Phase 5 — Zero-Cost Demo Hardening & Deployment (`P1`)
- [ ] Deploy `frontend/` ke Vercel Hobby (set `VITE_API_BASE_URL` dan `VITE_ASSET_BASE_URL`).
- [x] Siapkan skrip startup laptop demo [scripts/start_demo.ps1](../../scripts/start_demo.ps1) (`uvicorn --workers 1` + `cloudflared tunnel --url http://127.0.0.1:8000` + deteksi cache offline CLIP).
- [x] Jalankan drill kegagalan via Quick Tunnel (`2,74 s` banner offline ≤ 5s, mode demo terekam dual-metode BM25 & CLIP berjalan, dan pulih otomatis tanpa reload saat backend menyala kembali).
- [ ] Audit final `.gitignore`, `.env`, `README.md`, dan finalisasi laporan setelah deploy Vercel.

---

## 2. Responsibility Matrix

| Area | Owner utama | Kolaborator |
|---|---|---|
| CLIP + FAISS indexing, retrieval, & analisis CLIP | Anggota 1 | Anggota 2 & 4 |
| Korpus, scraper ESO, `prepare_corpus.py`, `metadata_store.py`, lisensi | Anggota 2 | Anggota 1 & 3 |
| BM25 indexing, retrieval, benchmark, & analisis BM25 | Anggota 3 | Anggota 2 & 4 |
| React UI, FastAPI API integration, deployment Vercel+Tunnel, koordinator evaluasi | Anggota 4 | Seluruh anggota |
| Query set, relevance judgment (`qrels`), dan E2E test | Anggota 4 (koordinator) | Seluruh anggota |

---

## 3. Risk Register

| Risiko | Dampak | Mitigasi |
|---|---|---|
| URL Quick Tunnel berubah tiap laptop restart | Build Vercel menunjuk URL lama saat demo | Perbarui `VITE_API_BASE_URL` & `VITE_ASSET_BASE_URL` + redeploy sebelum demo, atau izinkan runtime override tervalidasi khusus `*.trycloudflare.com` |
| Uplink Wi-Fi laptop lambat saat stream gambar | Grid kartu lambat dimuat | Sajikan thumbnail cache lokal (`?size=thumb`, ~25 KB) di grid; gambar penuh `1280px` hanya di detail modal + `Cache-Control` |
| RAM laptop penuh akibat multi-worker Uvicorn | Proses OOM/crash karena bobot CLIP tergandakan | Wajib jalankan `--workers 1` dengan semaphore konkurensi kecil dan respons `429` |
| Laptop sleep / Wi-Fi putus / venue blokir `cloudflared` | Live search mati saat demo | Atur no-sleep saat AC, siapkan hotspot ponsel, dan sediakan **Mode demo terekam** di Vercel |
| Deskripsi ESO memuat HTML mentah | Risiko XSS di browser | Escape/strip HTML di frontend; larang `dangerouslySetInnerHTML` |
| Tabrakan nama berkas case-insensitive (`_DSC6329-CC` vs `dsc6329-cc`) | Gambar tertukar antar item | Pertahankan aturan `prepare_corpus.py` yang mengeluarkan `_DSC6329-CC` dan gunakan `image_key` dari `manifest.csv` |
| Ketidakcocokan versi indeks FAISS/BM25 vs `metadata.csv` | Salah pemetaan hasil ke gambar | Validasi `corpus_version` pada `/api/health` setiap build ulang korpus |
| `explicit_license` tertolak di `prepare_corpus.py` masa depan | Item legal masuk `excluded_items.csv` | Dokumentasikan dan selaraskan `ACCEPTED_LICENSE_STATUSES` bila scraper diperluas |

---

## 4. Open Decisions (Hanya Item Operasional yang Belum Terkunci)

- [x] Daftar kueri baku yang dibundel ke **Mode demo terekam** di Vercel: **12 kueri dual-metode BM25 & CLIP** (`frontend/src/data/recordedDemo.json`).
- [x] Strategi pembaruan URL Quick Tunnel sebelum sesi demo: mendukung override runtime tervalidasi (`?tunnel=https://*.trycloudflare.com` + sidebar settings & `localStorage`) selain env var Vercel (`VITE_API_BASE_URL`, `VITE_ASSET_BASE_URL`).
- [ ] Batas `top_k` maksimum final (`20` vs `50`) berdasarkan hasil ukur uplink 5,5 Mbps dan latensi CLIP (`52 ms` p95 warm; default UI `10`, batas API `50`).
- [x] Fitur `Recent Searches` (`localStorage`) diaktifkan hanya untuk pencarian yang berhasil (kueri gagal `503`/`API_UNAVAILABLE` tidak disimpan).
- [ ] Apakah `app/prepare_corpus.py` (`ACCEPTED_LICENSE_STATUSES`) diperluas mencakup `explicit_license` selain `default_license`.

---

## 5. Architecture Decision Records (ADR)

| ADR | Keputusan | Alasan |
|---|---|---|
| ADR-001 | React + Vite + TypeScript untuk frontend | Memenuhi pemisahan UI modern dengan fleksibilitas desain dan tipe data ketat |
| ADR-002 | FastAPI sebagai API layer | Browser tidak dapat mengeksekusi modul Python secara langsung |
| ADR-003 | Pertahankan package Python existing di `app/` | Menghindari refactor berisiko pada `prepare_corpus`, `metadata_store`, `bm25`, dan `clip` yang sudah teruji |
| ADR-004 | BM25 dan CLIP tetap jalur terpisah di MVP | Fokus evaluasi proyek adalah perbandingan baseline vs metode semantik, bukan hybrid |
| ADR-005 | Image embedding & indeks dibangun offline | Menghindari komputasi image encoder dan indexing berulang saat runtime |
| ADR-006 | Dark theme search-engine layout (top header + mode banding 2 window terpisah) | Mengutamakan fokus pencarian gambar astronomi sesuai referensi visual pengguna tanpa sidebar dan memudahkan pembandingan langsung BM25 vs CLIP |
| ADR-007 | Aplikasi web lokal-pertama tanpa native desktop packaging | Tidak ada kebutuhan paket Electron/Tauri pada MVP |
| **ADR-008** | **Zero-Cost Hybrid Deployment: Frontend Vercel Hobby + Backend/Gambar Streaming Laptop via Cloudflare Quick Tunnel + Static Demo Fallback** | Nol biaya, nol kartu kredit, dan nol domain berbayar. Model CLIP butuh ~1,5–2 GB RAM (tidak muat di serverless/free tier PaaS), sedangkan `metadata.csv` 13 MB cukup in-memory. Dual URL (`VITE_API_BASE_URL` & `VITE_ASSET_BASE_URL`) + `image_key` menjaga kesiapan migrasi ke Cloudflare R2 / Cloud di fase P2 tanpa ubah kode |

---

## 6. Definition of Done & SDD Workflow

### Definition of Done (Per Fitur)
1. Acceptance criteria & kontrak di `docs/specs/` terpenuhi tanpa merusak fungsi existing.
2. Loading, error, dan offline state ditangani bersih.
3. Unit/integration tests yang relevan lulus (`pytest` / `vitest`).
4. Dokumentasi & ADR diperbarui bila ada perubahan kontrak/konfigurasi.
5. Tidak ada `.env`, token, atau berkas >100 MB (gambar/zip) ter-commit ke Git.
6. Untuk kebutuhan akademik (`context.md` Bagian 9.5 & 13): catat lisensi model CLIP/pustaka serta pengungkapan penggunaan alat bantu AI, gunakan commit kecil yang deskriptif per kontributor, dan lengkapi laporan refleksi individu di akhir proyek.

### Alur Kerja Spec-Driven Development
1. Baca [AGENTS.md](../../AGENTS.md), modul spec terkait (`01`–`06`), dan `CORPUS_SCHEMA.md` sebelum menulis kode.
2. Bangun dan uji modul backend/frontend per task kecil dengan mock data sebelum integrasi penuh.
3. Jangan mengubah logika algoritma BM25 (`app/retrieval/bm25.py`) atau CLIP (`app/retrieval/clip.py`) saat hanya mengerjakan API/UI.
4. Setelah setiap perubahan kode, skema, env, atau konfigurasi, perbarui dokumen terdampak sesuai **Matriks Dampak Perubahan** di [AGENTS.md](../../AGENTS.md), jalankan tes terkait, dan laporkan hasilnya.

### Urutan Kerja Frontend (Anggota 4)
1. Setup `frontend/` (Vite + React + TS + Tailwind + shadcn/ui + Lucide + `vercel.json`).
2. Setup dark design tokens CSS dan `AppShell` + `AppSidebar`.
3. Buat `EmptyState`, `SearchComposer`, `MethodSelector`, dan `TopKSelector`.
4. Buat `ResultGrid`, `ResultCard` (thumbnail lazy), dan `ResultDetailDialog` (HTML escape + atribusi).
5. Integrasikan TanStack Query ke `POST /api/search` & `GET /api/health` (pemisahan `VITE_API_BASE_URL` dan `VITE_ASSET_BASE_URL`).
6. Tambahkan penanganan `API_UNAVAILABLE` + **Mode demo terekam** + halaman statis `Evaluation` dan `About`.
7. Verifikasi responsivitas, keyboard accessibility, build produksi (`npm run build`), dan deploy ke Vercel Hobby.
