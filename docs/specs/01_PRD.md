# 01 — Product Requirements Document (PRD)

> Bagian dari spesifikasi modular [ASTROSEEK_SDD.md](../../ASTROSEEK_SDD.md).  
> Status dokumen: Acuan MVP [DECIDED].

---

## 1. Product Overview

### 1.1 Product statement

**AstroSeek** adalah aplikasi web pencarian gambar astronomi yang mengambil kandidat gambar dari korpus publik European Southern Observatory (ESO) dan mengurutkannya berdasarkan relevansi terhadap kueri teks pengguna. Pengguna dapat memilih dua jalur retrieval terpisah: pencocokan leksikal menggunakan **BM25** atau pencarian semantik text-to-image menggunakan **CLIP + FAISS**.

### 1.2 Problem statement

Pengguna membutuhkan cara cepat untuk menemukan gambar astronomi berdasarkan istilah, nama objek, atau deskripsi visual tanpa menelusuri ratusan halaman katalog ESO satu per satu. AstroSeek menyatukan kedua pendekatan retrieval ke dalam satu antarmuka pencarian sekaligus menyediakan protokol evaluasi offline yang seragam untuk membandingkan efektivitas dan efisiensinya.

### 1.3 Goals

1. Pengguna dapat memasukkan kueri teks untuk mencari gambar astronomi.
2. Pengguna dapat memilih metode **BM25**, **CLIP**, atau **Keduanya** (tampilan perbandingan dua jendela berdampingan kiri-kanan secara terpisah).
3. Pengguna dapat menentukan jumlah hasil (`top_k`) lewat dropdown.
4. Sistem menampilkan hasil berperingkat beserta thumbnail/gambar, judul, skor berlabel metode, informasi deskriptif, sumber, dan atribusi kredit/lisensi.
5. Pengguna dapat membuka halaman detail asli ESO melalui `source_url`.
6. Ketika backend laptop sedang offline atau tidak aktif, antarmuka web di Vercel tetap dapat diakses dengan indikator status yang jelas serta opsi mode demo statis (`Mode demo terekam`).
7. Tim dapat mengevaluasi BM25 dan CLIP menggunakan query set dan relevance judgment (`qrels`) yang sama.
8. Seluruh alur korpus, indeks, aplikasi, dan evaluasi terdokumentasi agar dapat direproduksi.

### 1.4 Non-goals ([OUT OF SCOPE] pada MVP)

- Hybrid retrieval yang menggabungkan skor BM25 dan CLIP.
- Re-ranking menggunakan model tambahan.
- Chatbot generatif atau RAG yang menjawab pertanyaan astronomi.
- Akun pengguna, autentikasi, atau sinkronisasi riwayat lintas perangkat.
- Upload gambar oleh pengguna maupun pencarian image-to-image (*query-by-image*).
- Native desktop package (Electron atau Tauri).
- Dashboard administrasi CRUD untuk dataset.
- Klaim atau verifikasi kebenaran ilmiah objek astronomi di luar metadata katalog ESO.

---

## 2. Target Users & User Stories

| Pengguna | Kebutuhan utama |
|---|---|
| Pengguna umum / mahasiswa | Menemukan gambar astronomi dari deskripsi teks sederhana atau visual |
| Pengguna yang mengetahui nama objek | Mencari gambar berdasarkan nama katalog atau istilah astronomi (mis. `NGC 1234`, `M87`) |
| Tim pengembang / evaluator | Menguji dua metode retrieval dan meninjau hasil peringkat pada protokol evaluasi yang sama |

### User stories

- Sebagai pengguna, saya ingin mengetik kueri seperti `spiral galaxy` agar sistem menampilkan gambar yang berkaitan.
- Sebagai pengguna, saya ingin memilih `BM25` atau `CLIP` agar dapat membandingkan hasil pencarian leksikal dan semantik.
- Sebagai pengguna, saya ingin mengatur `top_k` agar dapat membatasi jumlah gambar yang ditampilkan.
- Sebagai pengguna, saya ingin melihat judul, skor, sumber, dan kredit/lisensi agar memahami konteks serta hak pakai gambar.
- Sebagai pengguna, saya ingin membuka detail gambar dalam dialog tanpa meninggalkan daftar hasil pencarian.
- Sebagai pengunjung saat server laptop sedang mati, saya tetap ingin bisa membuka halaman aplikasi di Vercel, memahami bahwa server data sedang offline, dan mencoba kueri contoh pada mode demo terekam bila tersedia.
- Sebagai evaluator, saya ingin menjalankan query set dan `qrels` yang sama untuk membandingkan BM25 dan CLIP secara adil.

---

## 3. Functional Requirements

| ID | Requirement | Prioritas | Acceptance summary |
|---|---|---|---|
| FR-01 | Halaman pencarian menampilkan identitas AstroSeek dan search composer | Must | Composer terlihat jelas pada empty state |
| FR-02 | Pengguna dapat memasukkan dan mengirim kueri teks | Must | Kueri dapat dikirim melalui tombol submit atau tombol Enter |
| FR-03 | Pengguna dapat memilih metode `BM25`, `CLIP`, atau `Keduanya` (2 panel) | Must | Permintaan API tetap terpisah (`bm25` / `clip`); mode `Keduanya` memanggil keduanya paralel tanpa hybrid |
| FR-04 | Pengguna dapat mengatur `top_k` | Must | Nilai dikirim ke API dan membatasi jumlah hasil |
| FR-05 | Frontend mengirim permintaan ke API pencarian | Must | Request mengikuti kontrak pada [04_API_AND_DATA_CONTRACT.md](04_API_AND_DATA_CONTRACT.md) |
| FR-06 | Sistem menampilkan hasil sesuai urutan ranking | Must | Nomor `rank` (1-based) mengikuti urutan response backend |
| FR-07 | Setiap result card menampilkan gambar/placeholder, judul, skor berlabel metode, dan sumber yang tersedia | Must | Metadata kosong tidak diisi data palsu; deskripsi ter-escape aman |
| FR-08 | Pengguna dapat membuka detail hasil | Must | Detail tampil melalui dialog/modal tanpa kehilangan posisi grid |
| FR-09 | Pengguna dapat membuka halaman sumber ESO | Must | Tautan membuka `source_url` tervalidasi dari metadata |
| FR-10 | Sistem menampilkan loading state | Must | Umpan balik loading tampil selama request berlangsung |
| FR-11 | Sistem menangani kueri kosong, validasi, dan error API (termasuk server laptop offline) | Must | Pesan kesalahan dipahami pengguna; UI Vercel tetap stabil saat backend offline |
| FR-12 | Sistem menangani hasil kosong | Must | Empty result state ditampilkan tanpa crash |
| FR-13 | Sistem menampilkan informasi kredit dan lisensi sesuai ketentuan item | Must | Atribusi tampil; item tanpa kredit (`eso9954d`) menampilkan fallback `"ESO"` |
| FR-14 | Sistem menyediakan minimal 20 kueri evaluasi | Must (evaluasi) | Query set tersimpan permanen di repository |
| FR-15 | Tim menyusun relevance judgment melalui pooling BM25 dan CLIP | Must (evaluasi) | Qrels tersimpan dan dapat dibaca skrip evaluasi |
| FR-16 | Sistem evaluasi menghitung minimal nDCG@K dan MRR | Must (evaluasi) | Hasil kedua metode dihitung dari prosedur dan nilai K yang sama |
| FR-17 | Tim mengukur latensi, ukuran indeks, dan kebutuhan memori/uplink | Should | Prosedur dan lingkungan pengukuran dicatat |
| FR-18 | Riwayat pencarian lokal atau mode demo terekam dapat ditampilkan | Could | Tidak mengganggu penyelesaian alur pencarian utama |

---

## 4. Aturan Input & Hasil Pencarian

### 4.1 Search input rules

- Kueri yang hanya berisi spasi dianggap kosong dan tidak dikirim ke API.
- Metode API backend harus salah satu dari `"bm25"` atau `"clip"` (UI menyediakan opsi `"Keduanya"` yang mengirim dua request terpisah secara paralel tanpa penggabungan skor).
- `top_k` harus bilangan bulat positif. Nilai default usulan: `10`, batas maksimum awal usulan: `50` (untuk menjaga responsivitas UI dan beban upload laptop saat streaming gambar).
- Frontend tidak memodifikasi teks kueri selain trimming spasi di awal dan akhir.

### 4.2 Search result rules

- Hasil ditampilkan persis sesuai urutan dari backend (`rank` dimulai dari 1).
- `rank` adalah posisi urutan hasil, bukan skor relevansi.
- Skor mentah BM25 dan cosine similarity CLIP tidak boleh dibandingkan langsung secara numerik dan tidak boleh diberi label probabilitas relevansi.
- Label skor wajib mencantumkan metode retrieval (`BM25` atau `CLIP`).
- Field metadata yang kosong/null disembunyikan atau diganti keterangan netral yang jujur; khusus kredit kosong pada korpus (`eso9954d`) menggunakan fallback `"ESO"` sesuai [DATA_CARD.md](../DATA_CARD.md#L139-L140).
- Jika gambar lokal tidak tersedia atau gagal dimuat, frontend menampilkan placeholder gambar sambil tetap mempertahankan metadata dan tautan `source_url`.
- Jika backend laptop offline, aplikasi dapat menawarkan **Mode demo terekam** (10–20 kueri prahitung) yang wajib diberi label jelas agar tidak menyamar sebagai pencarian live.
