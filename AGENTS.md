# AGENTS.md — Panduan Kerja Coding Agent AstroSeek

Berkas ini adalah aturan operasional wajib bagi AI coding agent dan kontributor di repositori **AstroSeek** agar perubahan kode tetap konsisten dengan arsitektur dan dokumentasi tidak pernah usang.

---

## 1. Sumber Kebenaran & Urutan Membaca

Sebelum mengubah kode atau konfigurasi:
1. Baca [ASTROSEEK_SDD.md](ASTROSEEK_SDD.md) sebagai Master Index dan daftar **Global Project Invariants**.
2. Baca modul spesifikasi yang relevan di [docs/specs/](docs/specs/):
   - Produk & kebutuhan: [01_PRD.md](docs/specs/01_PRD.md)
   - UX/UI & dark theme: [02_DESIGN_UI.md](docs/specs/02_DESIGN_UI.md)
   - Arsitektur, stack, deployment 0 biaya, & retrieval: [03_ARCHITECTURE_AND_RETRIEVAL.md](docs/specs/03_ARCHITECTURE_AND_RETRIEVAL.md)
   - Kontrak API & payload: [04_API_AND_DATA_CONTRACT.md](docs/specs/04_API_AND_DATA_CONTRACT.md)
   - Evaluasi, NFR, keamanan, & testing: [05_EVALUATION_AND_TESTING.md](docs/specs/05_EVALUATION_AND_TESTING.md)
   - Roadmap fase, risiko, & ADR: [06_IMPLEMENTATION_AND_DECISIONS.md](docs/specs/06_IMPLEMENTATION_AND_DECISIONS.md)
3. Untuk skema data, statistik korpus, dan detail BM25, rujuk dokumen otoritatif berikut tanpa menduplikasi isinya:
   - [docs/CORPUS_SCHEMA.md](docs/CORPUS_SCHEMA.md)
   - [docs/DATA_CARD.md](docs/DATA_CARD.md)
   - [docs/bm25.md](docs/bm25.md)

*Catatan:* [context.md](context.md) adalah brief awal proyek; bila terdapat perbedaan terkait arsitektur antarmuka atau alur API, ikuti [ASTROSEEK_SDD.md](ASTROSEEK_SDD.md).

---

## 2. Peta Kepemilikan Komponen

| Area | Lokasi Utama | Owner |
|---|---|---|
| Scraper ESO | [Scrapper/ESO_Scraper_Reviewed_FIXED_v3.ipynb](Scrapper/ESO_Scraper_Reviewed_FIXED_v3.ipynb) | Anggota 2 |
| Korpus & metadata satu pintu | [app/prepare_corpus.py](app/prepare_corpus.py), [app/data/metadata_store.py](app/data/metadata_store.py) | Anggota 2 |
| Baseline BM25 | [app/retrieval/bm25.py](app/retrieval/bm25.py), [app/indexing/build_bm25.py](app/indexing/build_bm25.py), [app/indexing/benchmark_bm25.py](app/indexing/benchmark_bm25.py) | Anggota 3 |
| Semantic CLIP + FAISS | [app/retrieval/clip.py](app/retrieval/clip.py), [app/retrieval/vector_search.py](app/retrieval/vector_search.py), [app/indexing/build_clip_index.py](app/indexing/build_clip_index.py) | Anggota 1 |
| API, Frontend, & Evaluasi | `app/api/`, `app/services/`, `app/schemas/`, `app/evaluation/`, `frontend/` | Anggota 4 (+ seluruh tim) |

---

## 3. Aturan Teknis Mutlak (Hard Invariants)

1. **`image_id` adalah kunci tunggal:** gunakan `image_id` case-sensitive dari `Datasets/manifest.csv`. Dilarang memakai nomor urut baris CSV atau path absolut Windows.
2. **Jangan mengubah algoritma retrieval di luar scope:** saat mengerjakan API, frontend, atau dokumentasi, jangan memodifikasi rumus ranking, prapemrosesan, atau format indeks di `app/retrieval/bm25.py` dan `app/retrieval/clip.py` tanpa persetujuan owner.
3. **Jalur BM25 dan CLIP tetap terpisah:** tidak ada hybrid retrieval, tidak ada perbandingan skor mentah antar-metode, dan tidak ada fallback diam-diam ketika salah satu indeks belum siap (`503 INDEX_NOT_READY`).
4. **Pemisahan base URL frontend:** gunakan `VITE_API_BASE_URL` dan `VITE_ASSET_BASE_URL` secara terpisah serta field `image_key` agar mode P0 (lokal), P1 (Vercel + Cloudflare Quick Tunnel), dan P2 (R2/Cloud) dapat berpindah tanpa mengubah kode UI.
5. **Keamanan & atribusi konten:** escape HTML pada `description` ESO untuk mencegah XSS (dilarang `dangerouslySetInnerHTML`); tampilkan `image_credit` (fallback `"ESO"` bila kosong seperti `eso9954d`), `license_information`, `license_url`, dan `source_url`; tandai `"resized"` bila menyajikan thumbnail.
6. **Batas memori laptop & kebersihan Git:** jalankan Uvicorn dengan `--workers 1` (karena bobot CLIP ~1,5–2 GB RAM per proses) beserta semaphore konkurensi dan respons `429`. Jangan pernah meng-commit `.env`, token tunnel, berkas gambar `Datasets/Image/`, arsip `.zip`, atau file indeks besar.

---

## 4. Aturan Wajib Sinkronisasi Dokumentasi (Anti-Usang)

**Setiap perubahan kode, skema, endpoint, konfigurasi, atau status fase WAJIB memperbarui dokumentasi terkait pada perubahan yang sama.** Tugas belum dianggap selesai jika dokumentasi menjadi tidak sinkron dengan kode.

### Matriks Dampak Perubahan -> Dokumen yang Wajib Diperbarui

| Jika Anda Mengubah... | Wajib Periksa & Perbarui Dokumen Ini |
|---|---|
| Scraper ESO, aturan lisensi, filter `prepare_corpus.py`, atau kolom CSV/manifest | [docs/CORPUS_SCHEMA.md](docs/CORPUS_SCHEMA.md), [docs/DATA_CARD.md](docs/DATA_CARD.md), [04_API_AND_DATA_CONTRACT.md](docs/specs/04_API_AND_DATA_CONTRACT.md) |
| Modul BM25, CLIP, FAISS, `metadata_store.py`, atau format berkas indeks | [docs/bm25.md](docs/bm25.md), [03_ARCHITECTURE_AND_RETRIEVAL.md](docs/specs/03_ARCHITECTURE_AND_RETRIEVAL.md), [ASTROSEEK_SDD.md](ASTROSEEK_SDD.md) |
| Endpoint FastAPI, Pydantic schema, TypeScript types, status code, atau CORS | [04_API_AND_DATA_CONTRACT.md](docs/specs/04_API_AND_DATA_CONTRACT.md) |
| Halaman React, komponen UI, dark tokens, state error/offline, atau mode demo statis | [02_DESIGN_UI.md](docs/specs/02_DESIGN_UI.md), [01_PRD.md](docs/specs/01_PRD.md) |
| Skrip evaluasi, `queries.csv`, `qrels.csv`, metrik, benchmark, atau hasil ukur laptop | [05_EVALUATION_AND_TESTING.md](docs/specs/05_EVALUATION_AND_TESTING.md) |
| Environment variable, perintah CLI/run, status anggota, fase selesai, atau keputusan arsitektur | [README.md](README.md), [06_IMPLEMENTATION_AND_DECISIONS.md](docs/specs/06_IMPLEMENTATION_AND_DECISIONS.md) (tambah/update ADR bila perlu), [ASTROSEEK_SDD.md](ASTROSEEK_SDD.md) |

### Checklist Sebelum Menutup Pekerjaan

- [ ] Status `[IMPLEMENTED]` / `[TODO]` / `[DECIDED]` di `ASTROSEEK_SDD.md` dan `06_IMPLEMENTATION_AND_DECISIONS.md` masih akurat.
- [ ] Tidak ada path, nama env var, atau kontrak field baru yang belum tercatat di `docs/specs/` atau `README.md`.
- [ ] Semua tautan markdown relatif pada dokumen yang disentuh tetap valid.

---

## 5. Perintah Verifikasi Standar

Jalankan pemeriksaan yang relevan setelah setiap perubahan:

```powershell
# 1. Unit test data & BM25 (selalu dijalankan; juga berjalan di CI)
python -m pytest tests/test_data.py tests/test_bm25.py -v

# 2. Unit test CLIP (jika environment ML torch/transformers/faiss terpasang)
python -m pytest tests/test_clip.py -v

# 3. Validasi korpus lokal (jika Datasets/metadata.csv & Image/ tersedia)
python -m app.data.metadata_store

# 4. Validasi notebook scraper (sama dengan .github/workflows/ci.yml)
python -c "import nbformat; nb = nbformat.read('Scrapper/ESO_Scraper_Reviewed_FIXED_v3.ipynb', as_version=4); nbformat.validate(nb); [compile(c.source, f'cell_{i}', 'exec') for i, c in enumerate(nb.cells) if c.cell_type == 'code']"
```
