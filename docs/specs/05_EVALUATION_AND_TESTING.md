# 05 — Evaluation, Non-Functional Requirements, & Test Strategy

> Bagian dari spesifikasi modular [ASTROSEEK_SDD.md](../../ASTROSEEK_SDD.md).  
> Angka korpus mengacu langsung pada [DATA_CARD.md](../DATA_CARD.md).

---

## 1. Evaluation Protocol

### 1.1 Tujuan & Korpus Baseline

Membandingkan efektivitas dan efisiensi **BM25** (lexical baseline) dan **CLIP + FAISS** (semantic text-to-image) pada korpus yang sama:
- **Ukuran korpus aktual:** **8.149** dokumen tervalidasi (`Datasets/metadata.csv`, 100% JPEG 1280 px, total ±2.001,41 MB, 11 item mentah dikeluarkan).
- **Keseimbangan kategori ([DATA_CARD.md](../DATA_CARD.md#L144-L147)):** kategori fasilitas/teleskop (*Paranal*, *ALMA*, *La Silla*) mencakup ~40% korpus. Kueri uji **harus seimbang** antara objek astrofisika (*Galaxies*, *Nebulae*, *Stars*, *Solar System*), nama katalog (`M87`, `NGC 1234`), dan deskripsi visual/instrumen agar hasil tidak bias ke satu jenis konten.
- **Catatan teks kembar:** 396 dokumen berbagi pasangan judul+deskripsi identik dari rilis ESO yang sama; fenomena ini dicatat pada analisis kualitatif dan tidak dihapus otomatis.

### 1.2 Query Set (`evaluation/queries.csv`)

- Minimal **20 kueri uji** tersimpan permanen di repository, mencakup nama objek, istilah astronomi, dan deskripsi visual berbahasa Inggris (sesuai bahasa metadata ESO).
- Kueri tidak boleh disusun hanya untuk menguntungkan satu metode.

```csv
query_id,query
Q001,spiral galaxy
Q002,emission nebula
Q003,globular cluster
```

### 1.3 Relevance Judgment / Pooling (`evaluation/qrels.csv`)

1. Jalankan BM25 dan CLIP untuk setiap kueri pada `queries.csv` (kedalaman pooling seragam, mis. top-10 atau top-20 per metode).
2. Gabungkan kandidat unik `(query_id, image_id)`.
3. Nilai relevansi dengan skala: `0` (tidak relevan), `1` (parsial/cukup relevan), `2` (sangat relevan). Libatkan lebih dari satu penilai untuk konsistensi bila memungkinkan.
4. Dokumentasikan keterbatasan *pooling* (dokumen relevan di luar pool tidak ternilai) pada laporan akhir.

```csv
query_id,image_id,relevance
Q001,eso2208-eht-mwa,2
Q001,eso1907a,1
```

### 1.4 Metrik Efektivitas & Larangan Interpretasi

- **Metrik wajib:** **nDCG@K** (memperhatikan relevance grade `0/1/2`) dan **MRR** (posisi hasil relevan pertama) dengan nilai **K sama** untuk kedua metode (mis. `K=5` dan `K=10`).
- **Metrik tambahan (opsional):** `MAP` dan `Precision@K`.
- **Larangan keras:** dilarang membandingkan skor mentah BM25 dengan cosine similarity CLIP. Seluruh perbandingan efektivitas wajib memakai metrik ranking dari `queries.csv` + `qrels.csv` yang sama.

### 1.5 Pengukuran Efisiensi & Pra-Demo (Memakai `psutil`)

Wajib diukur dan dicatat bersama spesifikasi perangkat keras laptop & versi pustaka:
1. **Memori (RSS):** pemakaian RAM saat `bm25` + `clip` + `faiss` termuat (`workers=1`) menggunakan `psutil`.
2. **Cold start & latensi:** waktu muat model/indeks, serta **p50 / p95 latensi kueri** text-to-CLIP minimal pada 50 kueri uji (pisahkan warm-up dari pengukuran utama; jangan mencampur waktu render React).
3. **Ukuran indeks di disk:** ukuran `indexes/bm25/bm25_index.json`, `indexes/clip/faiss.index`, dan `embeddings_cache.npz`.
4. **Uplink laptop & payload gambar:** ukur bandwidth upload nyata $U$ (Mbps), bandingkan payload `top_k=10` thumbnail lokal (~250 KB) vs gambar penuh `1280px` (~2,5 MB) pada $t = \text{bits} / U_{\text{Mbps}}$.
5. **Kelayakan ONNX P2 (opsional):** catat jumlah parameter text tower CLIP (`sum(p.numel())`) hanya jika kelak ingin diekspor ke `onnxruntime`.

### 1.6 Comparative Analysis & Evaluation UI

- Laporan analisis wajib memuat tabel nDCG@K & MRR, perbandingan efisiensi, contoh kueri saat BM25 unggul, contoh kueri saat CLIP unggul, pola error masing-masing, serta keterbatasan dataset & pooling.
- Bila melakukan uji signifikansi statistik antar-metode, gunakan uji yang sesuai (mis. paired test per kueri) dan jangan mengklaim perbedaan signifikan tanpa pengujian yang valid (sesuai `context.md` Subbagian 8.4).
- **Evaluation UI:** halaman `Evaluation` di React hanya membaca hasil benchmark yang sudah diekspor ke modul statis `frontend/src/data/evaluationSummary.ts` (bersumber dari `evaluation/results/evaluation_summary.json`), bukan menghitung ulang benchmark saat halaman dibuka — sehingga tetap dapat diakses di Vercel meskipun laptop mati.

### 1.7 Ringkasan Hasil Benchmark Phase 4 (8.149 Dokumen)

- **Lingkungan ukur:** CPU inferensi (`torch 2.11.0+cpu`, laptop RTX 3050 6 GB), FastAPI `--workers 1`, 25 kueri seimbang (`evaluation/queries.csv`), dan 464 pasangan terlabel pada `evaluation/qrels.csv` (`{0: 90, 1: 77, 2: 297}`) yang diaudit blind terhadap metode asal dari metadata ESO (`evaluation/pool_candidates.csv`).
- **Efektivitas (`evaluation/results/evaluation_summary.json`):**
  - **BM25 (Okapi):** `nDCG@5 = 0.8897`, `nDCG@10 = 0.8724`, `MRR = 1.0000`, `MAP = 0.6503`, `Precision@10 = 0.9360`, latensi evaluasi `mean = 0.752 ms` (`p95 = 2.36 ms`; benchmark 5-repeat `4.29 ms` mean).
  - **CLIP + FAISS (`openai/clip-vit-base-patch32`):** `nDCG@5 = 0.5733`, `nDCG@10 = 0.5916`, `MRR = 0.7624`, `MAP = 0.3714`, `Precision@10 = 0.7040`, latensi evaluasi `mean = 24.692 ms` (`p95 = 27.057 ms`; 50 kueri via service `p50 = 34.55 ms`, `p95 = 52.09 ms`).
- **Temuan komparatif:** CLIP unggul pada kueri konsep visual dan morfologi seperti `dark nebula dust clouds` (`1.0000` vs `0.7600`), `emission nebula` (`0.9306` vs `0.6744`), `colliding galaxies` (`0.8359` vs `0.7081`), dan `spiral galaxy` (`0.9074` vs `0.8533`). BM25 unggul jauh pada entitas bernama, observatorium, dan fenomena fisika spesifik seperti `Messier 87 black hole` (`0.8263` vs `0.0000`), `Orion Nebula` (`0.9539` vs `0.1883`), dan `gravitational lensing arc` (`0.9477` vs `0.0875`).
- **Efisiensi (`psutil`) & ukuran indeks:** RSS proses gabungan (BM25 + CLIP + FAISS + `metadata_store` dalam 1 worker) = **680,6 MB**; cold load model CLIP lokal (`HF_HUB_OFFLINE=1`) = **11,9 s**; parameter CLIP = `151.277.313` total (`63.165.952` text model); disk = `bm25_index.json` **4,39 MB**, `faiss.index` **15,92 MB**, `embeddings_cache.npz` **17,47 MB**; payload 20 sampel thumbnail 320px `15,4 KB` vs full `290,9 KB` (**18,8× lebih hemat**).
- **Pengukuran Quick Tunnel (`trycloudflare.com`) & drill offline:** CORS valid untuk origin Vercel (`https://*.vercel.app`) dan localhost; latensi pencarian CLIP hangat lewat tunnel tercatat `165,9 ms` (`53,64 ms` server-reported pada browser E2E); transfer 10 hasil `emission nebula` mencatat **185,2 KB** (`5,06 s`) untuk thumbnail vs **4,75 MB** (`7,25 s`) untuk gambar penuh pada uplink nyata **5,5 Mbps**. Drill pemutusan backend di belakang Quick Tunnel memicu banner offline dalam **2,74 s** (`≤ 5 s`), menjalankan mode demo terekam (`BM25` & `CLIP` 12 kueri), dan pulih otomatis tanpa reload saat backend menyala kembali.

### 1.8 Grafik Komparatif & Analisis Pola Kegagalan (Error Analysis)

Grafik perbandingan efektivitas (`nDCG@5`, `nDCG@10`, `MRR`, `MAP`, `P@10`), latensi (`mean`, `median`, `p95`), dan `nDCG@10` per kueri (`Q001–Q025`) tersimpan di [`evaluation/results/bm25_vs_clip_comparison.png`](../../evaluation/results/bm25_vs_clip_comparison.png) dan dapat diregenerasi kapan saja melalui:

```powershell
python -m app.evaluation.plot_results
```

**Pola kegagalan utama per metode:**
1. **Pola kegagalan BM25 (Leksikal):**
   - *Vocabulary mismatch pada konsep visual:* kueri deskriptif seperti `dark nebula dust clouds` (`nDCG@10 = 0.7600` vs CLIP `1.0000`) dan `emission nebula` (`0.6744` vs `0.9306`) sering melewatkan citra yang sangat relevan secara visual tetapi memakai istilah lain di deskripsi (mis. *molecular cloud*, *H II region*, atau nama katalog saja).
   - *Noise dari metadata panjang & rilis kembar:* 396 dokumen berbagi pasangan judul+deskripsi identik dari rilis pers ESO yang sama; kecocokan kata umum (*star*, *galaxy*, *telescope*) pada deskripsi panjang kadang menaikkan peringkat gambar pendukung/ilustrasi di atas foto utama.
2. **Pola kegagalan CLIP + FAISS (Semantik):**
   - *Buta entitas bernama & nomor katalog:* CLIP zero-shot (`ViT-B/32`) mencocokkan piksel citra terhadap embedding teks tanpa membaca metadata, sehingga gagal pada kueri spesifik seperti `Messier 87 black hole` (`0.0000` vs BM25 `0.8263`), `Orion Nebula` (`0.1883` vs `0.9539`), dan `La Silla Observatory night sky` (`0.4151` vs `0.9432`) — hasil yang kembali mirip secara visual (nebula/teleskop umum), bukan objek/lokasi spesifik yang diminta.
   - *Konsep astrofisika halus/abstrak:* fenomena seperti `gravitational lensing arc` (`0.0875` vs `0.9477`) sering tertukar dengan galaksi biasa atau jejak bintang melingkar (*star trails*) yang secara visual menyerupai lengkungan cahaya.
3. **Implikasi sistem:** kedua metode saling melengkapi—BM25 optimal untuk pencarian berbasis nama katalog, objek spesifik, dan observatorium, sedangkan CLIP unggul untuk eksplorasi visual berbasis bentuk dan warna nebula/galaksi.

---

## 2. Non-Functional Requirements & Security

| ID | Area | Requirement |
|---|---|---|
| NFR-01 | Performance | UI memberi feedback loading (skeleton/progress) untuk setiap request aktif |
| NFR-02 | Performance | Image embedding CLIP dan indeks BM25 dibuat offline, bukan per request |
| NFR-03 | Reliability | Kegagalan salah satu indeks (`503`) atau laptop offline tampil eksplisit tanpa fallback diam-diam antar-metode |
| NFR-04 | Data integrity | `image_id` konsisten lintas `metadata.csv`, `manifest.csv`, BM25, CLIP/FAISS, dan `qrels.csv` |
| NFR-05 | Security | Backend memvalidasi `image_id` lewat `metadata_store` dan menolak arbitrary path |
| NFR-06 | Security | CORS dibatasi ke origin localhost & Vercel; tanpa wildcard + credentials |
| NFR-07 | Security | Frontend wajib melakukan escaping HTML pada `description` ESO untuk mencegah XSS |
| NFR-08 | Privacy | Tidak ada akun pengguna, data pribadi, atau logging query permanen tanpa persetujuan |
| NFR-09 | Licensing | Kredit (`"ESO"` fallback untuk `eso9954d`), lisensi, dan `source_url` wajib tampil sesuai ketentuan item |
| NFR-10 | Accessibility | Kontrol utama dapat dioperasikan keyboard dengan fokus ring dan label kontras yang jelas |
| NFR-11 | Responsive | Layout bekerja baik pada desktop, tablet, dan mobile tanpa horizontal scroll |
| NFR-12 | Reproducibility | Query set, qrels, seed (`67`), versi dependency, dan `validation_report.json` didokumentasikan |
| NFR-13 | Maintainability | UI mengonsumsi kontrak API dan dua base URL terpisah (`API` & `ASSET`), bukan memanggil modul Python langsung |
| NFR-14 | Maintainability | Lapisan UI, API client, service dispatcher, adapter retrieval, dan metadata store dipisahkan |

**Keamanan operasional (Scraper, Korpus, & Tunnel Laptop):**
- Scraper mematuhi `robots.txt`, request sekuensial dengan jeda 2–3 detik, validasi domain/redirect, dan checkpoint.
- Waspadai risiko manipulasi metadata/spam atau *data poisoning* saat korpus dibangun ulang dari sumber eksternal (`context.md` Bagian 9.4); seluruh field teks dari ESO diperlakukan sebagai data mentah tidak tepercaya.
- Tunnel laptop hanya mengekspos port FastAPI `127.0.0.1:8000` (read-only endpoints), dibatasi `workers=1` + semaphore + timeout + `429`, dan tidak pernah menaruh `.env`, credential, atau token tunnel ke dalam Git.

---

## 3. Test Strategy & Acceptance Criteria

### 3.1 Existing & Planned Automated Tests

| Lapisan | File & Status | Cakupan Pengujian |
|---|---|---|
| Corpus & Metadata | `tests/test_data.py` `[IMPLEMENTED]` | Skema 17 kolom, dedup `image_id`, case-collision Windows, lisensi, path lokal |
| BM25 | `tests/test_bm25.py` `[IMPLEMENTED]` | Tokenisasi, penggabungan katalog (`M87`, `NGC1234`), ranking, persistensi, kontrak `search_bm25` |
| CLIP | `tests/test_clip.py` `[IMPLEMENTED]` | Normalisasi L2, FAISS index/mapping sync, kontrak `search_clip` |
| API & Service | `tests/test_api_search.py`, `tests/test_search_service.py` `[IMPLEMENTED]` | Validasi request (`422`), `rank` injection, fallback kredit `"ESO"`, `503 INDEX_NOT_READY`, `429` semaphore, path traversal + ID berawalan `_`/`-` pada `/api/images/{id}`, kontrak `/api/health` |
| Frontend | `frontend/src/App.test.tsx` (Vitest + RTL) `[IMPLEMENTED]` | Composer, Method/Top-K selector, skeleton loading, escaping HTML XSS pada `description`, state `API_UNAVAILABLE` + tombol Mode demo terekam, tabel `/evaluation`, keyboard nav |
| Evaluation Metrics | `tests/test_evaluation.py` `[IMPLEMENTED]` | Metrik `nDCG@K`, `MRR`, `MAP`, `Precision@K`, pooling deduplikasi BM25+CLIP, dan `run_method_benchmark` |

### 3.2 Integration & Failure Drill

1. **Alur E2E Lokal (`P0`):** jalankan backend + frontend lokal, uji kueri BM25 dan CLIP, buka detail dialog, verifikasi thumbnail/gambar `1280px` dan `source_url`.
2. **Drill Kegagalan Laptop / Tunnel (`P1`):** saat frontend Vercel terhubung ke Quick Tunnel aktif, hentikan `cloudflared` atau putuskan Wi-Fi laptop.
   - *Kriteria lulus:* banner status offline muncul ≤ 5 detik, mode demo terekam tetap berjalan dengan label jelas, dan aplikasi pulih otomatis tanpa perlu hard-reload ketika tunnel kembali aktif.
3. **Audit Konsistensi Korpus:** pastikan jumlah dokumen `metadata.csv` = baris `manifest.csv` = `8.149` dan seluruh berkas di `Datasets/Image/` dapat dibuka PIL.

### 3.3 MVP Acceptance Criteria

- [ ] Backend FastAPI (`workers=1`) dan Frontend React + Vite + TypeScript terhubung via Quick Tunnel dari Vercel (`P1`; verifikasi E2E lokal `P0` sudah lulus penuh).
- [x] Dark theme menjadi tampilan default di seluruh halaman dan komponen utama.
- [x] Pengguna dapat mengirim kueri teks, memilih `BM25` atau `CLIP` (tanpa fallback diam-diam), mengatur `top_k`, dan melihat hasil berurutan sesuai `rank`.
- [x] Result card menampilkan thumbnail (dengan fallback placeholder) dan Detail Dialog menampilkan gambar penuh, `source_url`, kredit (`"ESO"` fallback), lisensi, serta `description` yang aman dari XSS.
- [x] Loading, empty result, validation error, `INDEX_NOT_READY`, dan offline state (`API_UNAVAILABLE` + Mode demo terekam) berfungsi.
- [x] Minimal 20 kueri uji (25 kueri), `qrels.csv` (464 penilaian pooled), serta metrik `nDCG@K` dan `MRR` untuk BM25 dan CLIP pada korpus 8.149 dokumen selesai dijalankan dan didokumentasikan.
- [x] `python -m pytest` lulus; tidak ada `.env`, token, atau berkas 2 GB ter-commit ke Git.
