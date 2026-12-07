# 02 — UX / UI Design Specification

> Bagian dari spesifikasi modular [ASTROSEEK_SDD.md](../../ASTROSEEK_SDD.md).  
> Status dokumen: `[IMPLEMENTED]` — diperbarui mengikuti antarmuka mesin pencari Bahasa Indonesia tanpa sidebar dengan mode perbandingan 2 panel (`BM25` | `CLIP` | `Keduanya`), custom dropdown `Top-K`, animasi `framer-motion`, serta modal evaluasi ringkas.

---

## 1. Design Direction & Principles

### 1.1 Visual reference ([DECIDED])

Antarmuka mengadopsi tata letak **mesin pencari visual modern bertema gelap** (tanpa sidebar kiri):
- Top navigation bar tunggal lengket (`TopHeader`) yang menampilkan ikon logo & wordmark **ASTROSEEK**, search bar pill + tombol `Cari` terang saat hasil tampil, tautan halaman (`Pencarian`, `Evaluasi`, `Tentang`), serta tombol status server dengan popover konfigurasi Quick Tunnel.
- Area kerja utama penuh dan lapang dengan background hampir hitam (`#0B0D12`).
- Empty state terpusat di tengah layar dengan radial glow biru-navy halus di belakang kotak pencarian, diikuti chip kueri saran dan riwayat pencarian ringkas (`localStorage`).
- Identitas, label antarmuka, pesan status, dan halaman informasi sepenuhnya menggunakan **Bahasa Indonesia**.

### 1.2 Design principles

1. **Search-first tanpa distraksi:** kotak pencarian dan hasil gambar astronomi memenuhi seluruh bidang pandang tanpa sidebar permanen.
2. **Perbandingan visual yang adil:** pengguna dapat memindai `BM25`, `CLIP`, atau `Keduanya` (jendela kiri `BM25`, jendela kanan `CLIP`) berdampingan tanpa mencampur atau membandingkan skor mentah.
3. **Visual discovery:** foto astronomi mendominasi kartu hasil dengan badge nomor peringkat bulat di kanan bawah gambar.
4. **Method & metric transparency:** tombol evaluasi melayang di pojok kanan bawah membuka pop-up evaluasi kontekstual (`nDCG`, `MRR`, `MAP`, `P@10`, latensi, RAM, dan irisan hasil aktif).
5. **Source transparency:** tautan sumber ESO, kredit (`"ESO"` fallback), dan informasi lisensi CC BY 4.0 tampil pada kartu maupun dialog detail.
6. **Gerak adaptif (`framer-motion`):** animasi masuk bertahap, sliding pill (`layoutId`), transisi panel kiri-kanan, dropdown, dan modal selalu menghormati `prefers-reduced-motion` lewat `<MotionConfig reducedMotion="user">`.

---

## 2. Application Layout & Components

### 2.1 Desktop layout

```text
+------------------------------------------------------------------------------+
| ASTROSEEK    [ 🔍 spiral galaxy               ] (CARI)   Pencarian Evaluasi Tentang [Aktif] |
+------------------------------------------------------------------------------+
| Menampilkan 10 hasil untuk "spiral galaxy"            [BM25|CLIP|Keduanya] [Top-K: 10 ▾] |
|                                                                              |
|  Mode tunggal: Grid 4 kolom kartu astronomi                                  |
|  Mode Keduanya: Window Kiri (BM25 - 2 kol)  |  Window Kanan (CLIP - 2 kol)   |
|                                                                              |
|                                                      ( [📊] Evaluasi BM25 )  |
+------------------------------------------------------------------------------+
```

Panduan ukuran aktual:
- Top header lengket: maksimal `1440 px` terpusat (`sticky top-0 z-30`).
- Hero search composer (empty state): lebar maksimum `780 px` dengan glow radial lembut.
- Area hasil: lebar maksimum `1440 px`, memakai 4 kolom kartu pada mode tunggal dan 2 panel sejajar (masing-masing 2 kolom kartu) pada mode `Keduanya`.

### 2.2 Top navigation & server popover (`TopHeader.tsx`)

| Item | Fungsi | Status |
|---|---|---|
| Logo & Wordmark ASTROSEEK | Identitas aplikasi (ikon bintang + ASTROSEEK) dan aksi reset eksplisit kembali ke landing Empty State | Must |
| Pill Search + Tombol `Cari` | Muncul tersemat di tengah header ketika hasil pencarian aktif tampil | Must |
| Navigasi `Pencarian` / `Evaluasi` / `Tentang` | Perpindahan halaman SPA dengan indikator aktif `layoutId` tanpa mereset hasil pencarian aktif | Must |
| Status Popover (`Aktif` / `Offline`) | Menampilkan kesiapan `BM25` & `CLIP` serta form pengaturan runtime URL Quick Tunnel | Must |

### 2.3 Empty state

1. Logo emblem + heading utama *"AstroSeek"* (`favicon.svg` pada tab browser) dan subjudul *"Mesin pencari 8.149 citra astronomi arsip ESO."*
2. `SearchComposer` varian `hero` dengan satu kontainer `#20232A` bersih tanpa kotak bersarang, placeholder *"Cari galaksi, nebula, objek NGC/Messier, atau teleskop..."*, serta tombol kirim ikon `ArrowUp`.
3. `MethodSelector` dengan sliding pill: `BM25`, `CLIP`, dan `Keduanya`.
4. `TopKDropdown` kustom ringkas (`5 hasil`, `10 hasil`, `20 hasil`, `50 hasil`; default `10`) dengan navigasi keyboard & animasi buka-tutup.
5. Chip saran kueri nyata (`spiral galaxy`, `emission nebula`, dst.) serta baris chip ringkas *"Terakhir:"* bila tersedia di browser.

### 2.4 Active search state, Mode Perbandingan, & Evaluasi Melayang

- **Sub-header hasil:** menampilkan jumlah hasil & kueri di kiri (serta badge `X hasil sama` pada mode `Keduanya`, **Mode demo terekam**, dan latensi jika relevan) serta kontrol cepat `MethodSelector` dan `TopKDropdown` di kanan untuk langsung mengganti metode atau `top_k`.
- **Mode Tunggal (`BM25` atau `CLIP`):** grid 4 kolom kartu berurutan sesuai `rank` 1..N memakai `loading="lazy"` dan `?size=thumb`.
- **Mode Perbandingan (`Keduanya` via `ComparisonView.tsx`):**
  - Mengirim permintaan `POST /api/search` untuk `bm25` dan `clip` secara paralel dengan isolasi kegagalan per panel (bila salah satu `503 INDEX_NOT_READY`, panel lawannya tetap tampil tanpa fallback diam-diam).
  - Window Kiri menampilkan hasil **BM25 (Leksikal)** dan Window Kanan menampilkan hasil **CLIP (Semantik)**.
  - Hanya kartu yang beririsan antar-metode yang ditandai pill `Sama · #X` dengan *cross-highlight* saat hover.
- **Tombol Melayang & Modal Evaluasi (`EvaluationModal.tsx`):**
  - Kapsul melayang di pojok kanan bawah (`Evaluasi BM25`, `Evaluasi CLIP`, atau `Evaluasi BM25 & CLIP`) muncul saat hasil aktif tampil.
  - Mengklik tombol membuka pop-up evaluasi ringkas berisi statistik sesi kueri aktif, metrik inti (`nDCG@10`, `MRR`, `P@10`, `Latensi`), ringkasan singkat metode terpilih, serta tautan `Detail evaluasi` ke halaman `/evaluation`.
- **Cache Hasil & Persistensi Sesi (`features/search/cache.ts`):**
  - Hasil sukses `POST /api/search` disimpan terpisah per `(origin API, metode, kueri, top_k)` di memori (LRU TTL 10 menit; `bm25` dan `clip` tidak pernah dicampur, respons error `503`/`429` dan mode demo terekam tidak di-cache).
  - State pencarian aktif juga disinkronkan ke `sessionStorage` (TTL 30 menit) sehingga perpindahan tab (`Pencarian` / `Evaluasi` / `Tentang`) maupun muat ulang tab tetap mempertahankan hasil terakhir hingga pengguna mengklik wordmark `ASTROSEEK` atau mengubah origin tunnel.

### 2.5 Result card (`ResultCard.tsx`)

Sesuai layout referensi visual proyek:
- Thumbnail gambar aspek `16/10` (atau placeholder *"Gambar tidak tersedia"*).
- **Badge nomor `rank` bulat** (`1`, `2`, `3`...) di **pojok kanan bawah** area gambar.
- Baris atas konten: judul gambar di kiri sejajar dengan skor numerik monospace di kanan (tooltip mencantumkan label lengkap `Skor BM25` atau `Kemiripan CLIP`).
- Baris bawah ringkas: `Sumber: <objek> · ESO`, `Kredit / Lisensi: <image_credit> · <lisensi ringkas>`, serta ikon tautan cepat ke halaman sumber ESO (`source_url`).

### 2.6 Image detail dialog (`ResultDetailDialog.tsx`)

- Menampilkan gambar penuh (`1280px` via `?size=full` atau URL aset).
- Menampilkan metadata astronomi (`ID Gambar`, `Objek`, `Kategori`, `Jarak`, `Tanggal Rilis`), konteks ranking (`Peringkat #...`, `Skor BM25` / `Kemiripan CLIP`), atribusi (`Kredit` fallback `"ESO"`, `Lisensi`, `Buka sumber ESO`, `Ketentuan lisensi`), serta deskripsi lengkap yang sudah disanitasi (`sanitizePlainText`, dilarang `dangerouslySetInnerHTML`).
- Animasi backdrop fade dan spring modal via `AnimatePresence`, dapat ditutup via tombol Close, `Escape`, atau klik backdrop.

---

## 3. Visual System — Dark Theme Tokens ([DECIDED])

| Elemen | Arahan visual | Token aktual |
|---|---|---|
| Theme | Dark theme default | `dark` |
| Main background | Hampir hitam | `#0B0D12` |
| Card / Panel surface | Panel gelap lembut sesuai referensi | `#14171F` |
| Secondary / Composer | Charcoal gelap | `#191B20` / `#20232A` |
| Elevated surface (dialog/dropdown) | Surface terang untuk layer atas | `#272B33` |
| Primary text | Putih keabu-abuan kontras tinggi | `#E8EAF0` |
| Secondary text | Abu-abu medium untuk metadata | `#A1A6B3` |
| Muted text | Abu-abu redup untuk placeholder & keterangan | `#737987` |
| Border | Garis pembatas subtle | `#303540` |
| Accent & CTA pill | Biru-periwinkle untuk kontrol aktif & tombol `Cari` | `#8B9CFF` / `#C7D5FE` |
| Empty-state glow | Radial glow biru/navy halus | `rgba(49, 82, 190, 0.22)` |
| Animation & Icons | React 19 Framer Motion + Lucide React | `framer-motion`, `lucide-react` |

---

## 4. Responsive Behavior & UI States

### 4.1 Responsive breakpoints

- **Desktop (`>= 1280px`):** top bar dengan search pill di tengah; grid hasil 4 kolom (mode tunggal) atau 2 jendela berdampingan masing-masing 2 kolom (mode `Keduanya`).
- **Tablet (`640px–1279px`):** grid hasil 2–3 kolom; mode `Keduanya` menumpuk dua jendela dengan rapi tanpa horizontal scroll.
- **Mobile (`< 640px`):** header search wrap rapi di baris kedua header, grid 1 kolom penuh, modal/dialog responsif di layar kecil tanpa horizontal scroll.

### 4.2 UI states

| State | Perilaku aktual |
|---|---|
| `Idle` | Empty state berbahasa Indonesia dan composer hero tampil; status server terpantau tiap 4 detik via `/api/health` |
| `Typing` | Input menerima teks; tombol `Cari` aktif jika kueri non-spasi |
| `Loading` | Skeleton kartu 4 kolom (mode tunggal) atau 2 kolom per window (mode `Keduanya`) tampil |
| `Success` | Kartu hasil tampil berurutan dengan animasi masuk bertahap serta tombol evaluasi melayang aktif |
| `Empty result` | Pesan ramah bahwa tidak ada gambar yang cocok |
| `Validation error` | Pesan jelas untuk kueri kosong atau `top_k` di luar rentang |
| `API unavailable` | Banner **"Server lokal sedang offline"** muncul dalam `≤ 5 detik`, menyediakan tombol **Mode Demo Terekam** (mendukung `BM25`, `CLIP`, maupun perbandingan `Keduanya`), dan pulih otomatis saat `/api/health` kembali merespons |
| `Index unavailable` (`503`) | Pesan eksplisit per metode/panel tanpa fallback diam-diam antar-metode |
| `Rate limited` (`429`) | Pesan antrean sibuk agar pengguna mencoba sesaat lagi |
| `Image unavailable` | Placeholder **"Gambar tidak tersedia"** tampil sementara metadata dan `source_url` tetap berfungsi |
