import { motion } from "framer-motion";

export function AboutPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8 sm:px-6"
    >
      <div>
        <h1 className="text-2xl font-semibold text-[#E8EAF0]">Tentang AstroSeek</h1>
        <p className="mt-1.5 text-sm text-[#A1A6B3]">
          Mesin pencari 8.149 citra dan metadata publik dari European Southern Observatory.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#303540] bg-[#14171F] p-5">
          <h2 className="text-sm font-semibold text-[#E8EAF0]">BM25 Leksikal</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#A1A6B3]">
            Mencocokkan kata kunci dan nama katalog astronomi pada judul, nama objek, dan deskripsi teks.
          </p>
        </div>
        <div className="rounded-2xl border border-[#303540] bg-[#14171F] p-5">
          <h2 className="text-sm font-semibold text-[#E8EAF0]">CLIP + FAISS Semantik</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#A1A6B3]">
            Mencocokkan makna visual kueri teks langsung dengan embedding citra di indeks FAISS.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-[#303540] bg-[#14171F] p-5 text-xs leading-relaxed text-[#A1A6B3]">
        <h2 className="mb-1.5 text-sm font-semibold text-[#E8EAF0]">Lisensi & Atribusi</h2>
        <p>
          Seluruh gambar dan deskripsi dimiliki oleh European Southern Observatory (ESO) di bawah lisensi Creative Commons Attribution 4.0 International (CC BY 4.0).
        </p>
      </div>
    </motion.div>
  );
}
