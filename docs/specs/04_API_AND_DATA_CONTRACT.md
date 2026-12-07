# 04 — API Contract & Data Contract

> Bagian dari spesifikasi modular [ASTROSEEK_SDD.md](../../ASTROSEEK_SDD.md).  
> Skema dataset rinci merujuk langsung ke sumber kebenaran [CORPUS_SCHEMA.md](../CORPUS_SCHEMA.md) agar tidak terjadi duplikasi kolom.

---

## 1. API Contract (React <-> FastAPI)

### 1.1 Base URL & Pemisahan Aset

- **API JSON (`VITE_API_BASE_URL`):** `http://127.0.0.1:8000/api` (P0 lokal) atau `https://<id>.trycloudflare.com/api` (P1 Quick Tunnel).
- **Gambar & Aset (`VITE_ASSET_BASE_URL`):** `http://127.0.0.1:8000` (P0 lokal) atau `https://<id>.trycloudflare.com` (P1 Quick Tunnel). Pada upgrade opsional P2 (Cloudflare R2), cukup ubah `VITE_ASSET_BASE_URL` ke domain bucket tanpa mengubah kode frontend maupun retrieval.
- **Aturan URL frontend:** React **dilarang** memakai path relatif `<img src="/api/images/...">` tanpa `VITE_ASSET_BASE_URL` karena pada Vercel permintaan akan mengarah ke origin Vercel (`404`).

### 1.2 Health Endpoint (`GET /api/health`)

Memeriksa ketersediaan backend laptop, kesiapan masing-masing indeks, dan kesesuaian versi korpus.

```json
{
  "status": "ok",
  "service": "astroseek-api",
  "bm25_ready": true,
  "clip_ready": true,
  "corpus_version": "sha256-prefix-or-manifest-id"
}
```

- `bm25_ready` & `clip_ready`: memungkinkan UI menampilkan status kesiapan per metode secara jujur (`BM25-only` tetap dapat melayani pencarian bila CLIP belum termuat).
- `corpus_version`: hash konsistensi dari `metadata.csv`, `manifest.csv`, indeks BM25, dan indeks FAISS untuk mendeteksi ketidakcocokan urutan vektor setelah rebuild korpus.

### 1.3 Search Endpoint (`POST /api/search`)

Request:

```json
{
  "query": "spiral galaxy",
  "method": "bm25",
  "top_k": 10
}
```

```typescript
export type SearchMethod = "bm25" | "clip";

export interface SearchRequest {
  query: string;
  method: SearchMethod;
  top_k: number; // integer, 1 <= top_k <= 50 (default 10)
}
```

Response (`200 OK`):

```json
{
  "query": "spiral galaxy",
  "method": "bm25",
  "top_k": 10,
  "total": 1,
  "latency_ms": 18.4,
  "results": [
    {
      "rank": 1,
      "image_id": "eso2208-eht-mwa",
      "score": 8.42,
      "method": "bm25",
      "title": "First image of our black hole",
      "description": "This is the first image of Sgr A*...",
      "object_name": "Milky Way Galactic Centre",
      "category": "Galaxies",
      "distance": "27 000 light-years",
      "release_date": "12 May 2022, 15:07",
      "image_key": "eso2208-eht-mwa.jpg",
      "local_image_url": "/api/images/eso2208-eht-mwa",
      "source_image_url": "https://cdn.eso.org/images/screen/eso2208-eht-mwa.jpg",
      "source_url": "https://www.eso.org/public/images/eso2208-eht-mwa/",
      "image_credit": "EHT Collaboration",
      "license_information": "Creative Commons Attribution 4.0 International...",
      "license_url": "https://www.eso.org/public/copyright/",
      "has_image": true
    }
  ]
}
```

```typescript
export interface SearchResult {
  rank: number;
  image_id: string;
  score: number;
  method: SearchMethod;
  title: string | null;
  description: string | null;
  object_name: string | null;
  category: string | null;
  distance: string | null;
  release_date: string | null;
  image_key: string | null;         // Nama berkas persis di manifest (case-sensitive)
  local_image_url: string | null;   // Path/URL aset lokal atau bucket (digabung dgn VITE_ASSET_BASE_URL jika relatif)
  source_image_url: string | null;  // URL asli ESO CDN (kolom image_url di metadata.csv)
  source_url: string | null;        // Halaman detail resmi ESO
  image_credit: string;             // Fallback "ESO" jika kosong pada korpus (mis. eso9954d)
  license_information: string | null;
  license_url: string | null;
  has_image: boolean;
}

export interface SearchResponse {
  query: string;
  method: SearchMethod;
  top_k: number;
  total: number;
  latency_ms: number;
  results: SearchResult[];
}
```

**Catatan kontrak penting:**
- Semua field tambahan berasal langsung dari `metadata_store.PUBLIC_FIELDS` (`category`, `distance`, `release_date`, `license_url`, dst.) sehingga backend tidak membuang data publik yang sudah tersedia.
- `local_image_url` dipisahkan dari `source_image_url` (kolom `image_url` milik CSV korpus) agar makna endpoint lokal dan URL CDN ESO tidak tertukar.
- `score` bukan probabilitas relevansi; `total` adalah jumlah item pada `results`.
- Jangan menaruh byte gambar dalam JSON base64.

### 1.4 Image Delivery Endpoint (`GET /api/images/{image_id}`)

- Query parameter opsional: `?size=thumb` (default untuk result grid jika cache thumbnail diaktifkan) atau `?size=full` (gambar asli `1280px` untuk detail dialog; fallback ke `full` bila `thumb` belum tersedia).
- `image_id` **wajib** divalidasi (`^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$`, mencakup ID valid berawalan `_`/`-` seperti `_d7c0723-cc` sambil menolak segmen `.`/`..`/`/`) dan dicari lewat `metadata_store.get_image_path(image_id)` — dilarang menerima arbitrary filesystem path.
- Menggunakan streaming `FileResponse` (`media_type="image/jpeg"`) serta header `Cache-Control: public, max-age=86400` untuk menghemat bandwidth upload laptop.
- Jika berkas tidak tersedia atau `has_image=false`, kembalikan `404` JSON standar dan UI menampilkan placeholder.

### 1.5 Error Response & CORS

```json
{
  "detail": {
    "code": "INDEX_NOT_READY",
    "message": "The selected retrieval index is not available."
  }
}
```

| HTTP | Code | Kondisi |
|---|---|---|
| `400` | `INVALID_SEARCH_REQUEST` | Request tidak valid di luar schema Pydantic |
| `422` | `VALIDATION_ERROR` | Kueri kosong atau `top_k` di luar rentang |
| `429` | `TOO_MANY_REQUESTS` | Antrean inferensi/semaphore laptop penuh |
| `503` | `INDEX_NOT_READY` | Indeks metode yang dipilih belum dimuat |
| `503` | `RETRIEVAL_UNAVAILABLE` | Komponen retrieval gagal diakses |
| `500` | `INTERNAL_ERROR` | Error tak terduga (tanpa stack trace atau path lokal server) |

**CORS:** izinkan origin dev lokal (`http://localhost:5173`) dan origin produksi/preview Vercel (`https://*.vercel.app` atau origin spesifik pada `CORS_ORIGINS`). Dilarang memakai wildcard `*` bersama `allow_credentials=true`.

---

## 2. Data Contract

### 2.1 Korpus & Skema Metadata

Struktur lengkap korpus ditetapkan secara otoritatif di [CORPUS_SCHEMA.md](../CORPUS_SCHEMA.md):
- **17 kolom `metadata.csv`:** `image_id`, `title`, `description`, `object_name`, `category`, `distance`, `image_url`, `publication_image_url`, `source_url`, `image_credit`, `license_information`, `license_status`, `license_reason`, `license_url`, `release_date`, `download_status`, `local_image_path`.
- **Artefak korpus lain:** `Datasets/manifest.csv` (termasuk `sha256`, dimensi `width`/`height`, `image_name`), `Datasets/excluded_items.csv` (11 item dikeluarkan beserta alasannya), dan `Datasets/validation_report.json` (sumber angka resmi: **8.149** dokumen).
- **Case-sensitivity:** `image_id` dan `image_key` bersifat case-sensitive sesuai `manifest.csv` (`_DSC6329-CC` tetap dikeluarkan dari korpus agar kompatibel lintas Windows dan Linux).

### 2.2 Kontrak Output Modul Retrieval & Injeksi `rank`

Modul retrieval aktual ([bm25.py](../../app/retrieval/bm25.py#L548-L555) dan [clip.py](../../app/retrieval/clip.py#L78-L80)) mengembalikan daftar dictionary:

```python
[{"image_id": "eso2208-eht-mwa", "score": 8.42, "method": "bm25"}]
```

*Resolusi inkonsistensi:* modul retrieval mengembalikan 3 kunci di atas tanpa `rank`, sementara `metadata_store.enrich_results()` membaca `item.get("rank")`. Oleh karena itu, **service layer (`search_service.py`) wajib menyuntikkan `rank` (1-based, berurutan `1..N`)** ke setiap item sebelum memanggil `metadata_store.enrich_results()` (dan `enrich_results()` direkomendasikan memiliki fallback ke nomor urut indeks `1..N` bila `rank` belum ada).

### 2.3 Lisensi, Atribusi, & Varian Thumbnail

- **Filter korpus saat ini (`prepare_corpus.py`):** `ACCEPTED_LICENSE_STATUSES = {"default_license"}` meloloskan 8.152 baris CC BY 4.0 dan menahan 8 item `specific_exception` ke `excluded_items.csv` (setelah dedup & validasi menjadi **8.149** dokumen final).
- *Catatan sinkronisasi:* scraper ([ESO_Scraper_Reviewed_FIXED_v3.ipynb](../../Scrapper/ESO_Scraper_Reviewed_FIXED_v3.ipynb)) mengizinkan unduh otomatis untuk `explicit_license` dan `default_license`; bila korpus masa depan memuat `explicit_license`, `ACCEPTED_LICENSE_STATUSES` di `prepare_corpus.py` perlu diselaraskan agar tidak ikut dibuang ke `excluded_items.csv`.
- **Atribusi wajib:** setiap tampilan gambar menyertakan `image_credit` (fallback `"ESO"` bila kosong), `license_information` / `license_url`, dan `source_url`. Jika backend membuat varian thumbnail (`?size=thumb`), sertakan penanda `"resized"` pada informasi atribusi/alt sesuai syarat CC BY 4.0.
- **Privasi:** korpus tidak menyimpan data pribadi; kategori *People and Events* (413 gambar) hanya dipakai untuk riset akademik non-komersial tanpa re-identification ([DATA_CARD.md](../DATA_CARD.md#L104-L111)).
