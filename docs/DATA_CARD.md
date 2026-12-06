# Data Card — Korpus AstroSeek (ESO Image Archive)

Dokumen ini menjelaskan asal-usul, isi, kualitas, dan batasan korpus yang dipakai
proyek AstroSeek. Angka di bawah diambil dari `Datasets/validation_report.json`
(pipeline `prepare_corpus.py` v1.0.0, dibuat 2026-12-06T16:09:43Z).

---

## 1. Identitas dataset

| Item | Nilai |
|---|---|
| Nama | AstroSeek ESO Image Corpus |
| Sumber | Arsip gambar publik ESO — <https://www.eso.org/public/images/> |
| Pemilik data | European Southern Observatory (ESO) |
| Jenis | Gambar JPEG + metadata katalog |
| Jumlah dokumen | **8.149** |
| Ukuran gambar | 2.001,41 MB (±2 GB) |
| Resolusi | Semua 1280 px lebar; tinggi 34–3801 px (median 853) |
| Format | 100% JPEG |
| Bahasa metadata | Inggris (judul/deskripsi dari ESO) |
| Lisensi | CC BY 4.0 sesuai kebijakan umum ESO, per item dicatat di metadata |
| Dibuat oleh | Anggota 2 (perancang arsitektur & pengelola korpus) |

---

## 2. Sumber dan metode pengambilan

1. Katalog `https://www.eso.org/public/images/` ditelusuri halaman demi halaman oleh
   `Scrapper/ESO_Scraper_Reviewed_FIXED_v3.ipynb`.
2. Setiap halaman detail menghasilkan satu record metadata (17 field) dan satu
   berkas gambar `Datasets/Image/<image_id>.jpg`.
3. Scraper berhenti setelah 8.150 gambar layak terkumpul (`MAX_VALID_IMAGES = 8150`,
   batas metadata `MAX_METADATA_RECORDS = 10000`).
4. `app/prepare_corpus.py` memvalidasi, membersihkan, dan mengekspor korpus final.

### Konfigurasi crawling

| Parameter | Nilai |
|---|---|
| `robots.txt` | Diperiksa sebelum setiap request (termasuk domain `cdn.eso.org`) |
| Pola request | Berurutan (bukan paralel) |
| Jeda antar-request | 2–3 detik acak, atau `Crawl-delay` robots.txt bila lebih besar |
| Retry | Maksimum 3 kali dengan backoff, menghormati `Retry-After` (≤120 detik) |
| Redirect | Maksimum 3 hop, divalidasi domainnya di setiap hop |
| Timeout | Dibatasi pada level `requests` |
| Checkpoint | CSV setiap 50 gambar; kursor katalog disimpan agar crawl dapat dilanjutkan |
| Identitas klien | `USER_AGENT` dari `.env` (tidak di-commit) |

---

## 3. Isi korpus

### Kategori teratas

| Kategori | Dokumen |
|---|---|
| Paranal | 1.688 |
| ALMA | 903 |
| La Silla | 636 |
| ELT | 440 |
| People and Events | 413 |
| Galaxies | 395 |
| Nebulae | 375 |
| Solar System | 333 |
| Stars | 311 |
| ESO Supernova | 278 |
| Lainnya (termasuk kategori gabungan) | … |

Kategori di ESO sering berupa gabungan (mis. `Nebulae Star Clusters`), sehingga
distribusinya panjang dan tidak seragam. 26 dokumen tidak memiliki kategori.

### Kelengkapan field (korpus final)

| Field | Kosong | Persentase |
|---|---|---|
| `distance` | 7.189 | 88,2% |
| `object_name` | 779 | 9,6% |
| `category` | 26 | 0,3% |
| `image_credit` | 1 | <0,1% |
| `image_url` | 0 | 0% |
| `source_url` | 0 | 0% |
| `title`, `description` | 0 | 0% |

Field `distance` tidak dapat diandalkan sebagai filter numerik: isinya teks bebas
dan sebagian besar kosong.

---

## 4. Lisensi dan etika

- ESO merilis sebagian besar materi publiknya dengan **CC BY 4.0**. Setiap baris
  menyimpan `license_information`, `license_status`, `license_reason`, dan `license_url`
  agar atribusi dan audit dapat dilakukan kapan saja.
- **Item dengan lisensi khusus tidak diunduh.** Delapan record berstatus
  `specific_exception` (enam varian CC non-BY-4.0 dan dua aset logo ESO) dikeluarkan
  dari korpus; metadatanya tetap tersimpan di `excluded_items.csv` sebagai bukti
  keputusan.
- Kredit pembuat gambar (`image_credit`) wajib ditampilkan bersama gambar di antarmuka,
  berikut tautan `source_url` ke halaman ESO.
- Materi pihak ketiga di dalam halaman ESO tidak otomatis berlisensi sama; item yang
  memerlukan pemeriksaan ditahan, bukan diunduh.

### Privasi (UU PDP)

- Korpus tidak mengumpulkan data pribadi: tidak ada nama pengguna, email, atau
  identitas individu sebagai field.
- Kategori *People and Events* (413 gambar) dapat menampilkan orang di acara publik.
  Tidak ada identitas yang disimpan, dan gambar hanya dipakai untuk penelitian
  non-komersial dengan atribusi ESO.
- Tidak ada upaya menghubungkan gambar dengan individu tertentu (no re-identification).

---

## 5. Kualitas data dan hasil validasi

| Pemeriksaan | Temuan |
|---|---|
| `image_id` tidak valid | 0 |
| `image_id` duplikat | 0 |
| Berkas gambar hilang | 0 |
| Berkas gambar rusak/tidak dapat didekode | 0 |
| Dua id menunjuk berkas yang sama | **1** (`_DSC6329-CC` vs `dsc6329-cc`) |
| Isi gambar duplikat (SHA-256) | 0 |
| Pasangan judul+deskripsi identik | 396 (variasi gambar dari rilis yang sama) |
| `source_url` tidak sesuai pola halaman ESO | 0 |
| Path dengan huruf besar/kecil salah | 0 |
| Metadata teks kosong | 0 |
| Total dikeluarkan | 11 (8 lisensi, 2 unduhan gagal, 1 tabrakan path) |

### Masalah yang diketahui

1. **Tabrakan nama berkas `dsc6329-cc`.** Dua item ESO berbeda
   (`dsc6329-cc` — *Sunset at Paranal* dan `_DSC6329-CC` — *Glowing Auxiliary*)
   tersimpan sebagai satu berkas di Windows yang tidak membedakan huruf besar/kecil.
   Data yang dipertahankan adalah `dsc6329-cc` karena nama berkasnya persis sama;
   `_DSC6329-CC` dikeluarkan. Bila gambar keduanya diperlukan, unduh ulang item
   `_DSC6329-CC` dengan nama berkas berbeda.
2. **Satu dokumen tanpa kredit** (`eso9954d`). Antarmuka harus menampilkan kredit
   kosong sebagai "ESO" atau menandainya tidak tersedia.
3. **Resolusi seragam 1280 px** (versi `screen` ESO). Detail halus (mis. struktur
   lengan spiral) bisa hilang setelah resize CLIP, sehingga CLIP berpotensi kalah
   pada kueri yang sangat detail.
4. **Dominasi kategori non-objek.** Paranal, ALMA, dan La Silla (gedung/teleskop)
   mencakup sekitar 40% korpus, sedangkan objek astrofisika murni (Galaxies,
   Nebulae, Stars, Solar System) lebih sedikit. Evaluasi harus memakai kueri yang
   seimbang agar perbandingan BM25 vs CLIP tidak bias ke satu jenis konten.
5. **Metadata tidak seragam.** Kategori gabungan, `distance` berupa teks, dan
   deskripsi yang kadang memuat tautan/HTML-mentah dari ESO.
6. **Teks nyaris kembar.** 396 dokumen berbagi judul dan deskripsi identik dengan
   dokumen lain (biasanya beberapa gambar dari satu rilis yang sama). Untuk BM25,
   hasil pencarian bisa berisi beberapa kartu dengan teks sama; ini wajar dan
   sebaiknya disebut saat menganalisis hasil, bukan "dibersihkan" otomatis.

---

## 6. Keterbatasan dan bias

- **Bias sumber:** hanya materi yang dipublikasikan ESO, condong ke instrumen dan
  lokasi observatorium ESO (Chile), bukan seluruh langit.
- **Bias bahasa:** metadata berbahasa Inggris; kueri berbahasa Indonesia akan
  merugikan BM25 dan CLIP secara berbeda.
- **Bias kualitas teks:** panjang deskripsi bervariasi (11–8.768 karakter, median 388),
  sehingga dokumen dengan deskripsi panjang punya peluang lebih besar muncul di BM25.
- **Kelengkapan:** korpus dibatasi 8.150 gambar, bukan seluruh arsip ESO.
- **Pooling evaluasi:** relevance judgment dibangun dari hasil kedua metode, sehingga
  dokumen relevan yang tidak muncul di keduanya tidak akan ternilai (disebut di laporan).

---

## 7. Penggunaan yang diizinkan

Diizinkan untuk penelitian akademik non-komersial dengan atribusi ESO dan kredit
pembuat gambar. Dilarang mengklaim kepemilikan atas gambar, menghapus metadata
kredit/lisensi, atau memakai aset logo ESO (tidak ada di korpus ini).

---

## 8. Pemeliharaan

- Membangun ulang korpus: `python app/prepare_corpus.py`
- Pemeriksaan cepat: `python -m app.data.metadata_store`
- Setiap perubahan pada scraper atau aturan kelayakan **wajib** diikuti pembaruan
  angka di dokumen ini dan di laporan akhir.
- Dataset gambar dan CSV mentah tidak disimpan di Git; `metadata.csv` + `manifest.csv`
  ikut di-commit. Bagikan folder gambar melalui penyimpanan daring dan catat
  tanggal pengambilannya.

---

## 9. Atribusi

> Gambar: ESO — European Southern Observatory. Kredit per gambar tercantum pada
> field `image_credit` dan halaman `source_url`. Lisensi: Creative Commons
> Attribution 4.0 International, kecuali item yang dikecualikan (tidak termasuk korpus).
