import { motion } from "framer-motion";
import type { SearchMode } from "../../features/search/types";

interface MethodSelectorProps {
  value: SearchMode;
  onChange: (mode: SearchMode) => void;
  layoutScope?: string;
}

const MODE_OPTIONS: Array<{ value: SearchMode; label: string; title: string }> = [
  { value: "bm25", label: "BM25", title: "Pencarian kata kunci leksikal BM25" },
  { value: "clip", label: "CLIP", title: "Pencarian semantik visual CLIP + FAISS" },
  {
    value: "both",
    label: "Keduanya",
    title: "Bandingkan hasil BM25 (kiri) dan CLIP (kanan) berdampingan",
  },
];

export function MethodSelector({
  value,
  onChange,
  layoutScope = "hero",
}: MethodSelectorProps) {
  return (
    <div
      role="group"
      aria-label="Metode pencarian"
      className="inline-flex rounded-xl border border-[#303540] bg-[#191B20] p-0.5"
    >
      {MODE_OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <motion.button
            key={opt.value}
            type="button"
            whileTap={{ scale: 0.97 }}
            aria-pressed={active}
            title={opt.title}
            onClick={() => onChange(opt.value)}
            className={`relative rounded-lg px-3 py-1.5 text-xs font-medium tracking-wide transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B9CFF] ${
              active ? "text-[#0B0D12]" : "text-[#A1A6B3] hover:text-[#E8EAF0]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={`method-pill-${layoutScope}`}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-[#8B9CFF]"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
