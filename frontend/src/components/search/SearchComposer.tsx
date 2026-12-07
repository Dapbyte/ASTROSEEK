import { ArrowUp, Loader2, Search } from "lucide-react";
import { motion } from "framer-motion";
import type { SearchMode } from "../../features/search/types";
import { MethodSelector } from "./MethodSelector";
import { TopKDropdown } from "./TopKDropdown";

interface SearchComposerProps {
  query: string;
  onQueryChange: (value: string) => void;
  mode: SearchMode;
  onModeChange: (mode: SearchMode) => void;
  topK: number;
  onTopKChange: (topK: number) => void;
  onSubmit: () => void;
  isLoading: boolean;
  variant?: "hero" | "header";
}

export function SearchComposer({
  query,
  onQueryChange,
  mode,
  onModeChange,
  topK,
  onTopKChange,
  onSubmit,
  isLoading,
  variant = "hero",
}: SearchComposerProps) {
  const canSubmit = query.trim().length > 0 && !isLoading;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canSubmit) {
      onSubmit();
    }
  };

  if (variant === "header") {
    return (
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-xl items-center gap-2"
      >
        <div className="flex flex-1 items-center gap-2.5 rounded-full border border-[#303540] bg-[#14171F] px-4 py-1.5 transition-colors focus-within:border-[#8B9CFF]">
          <Search className="h-4 w-4 shrink-0 text-[#737987]" aria-hidden="true" />
          <label htmlFor="astroseek-header-input" className="sr-only">
            Cari citra astronomi
          </label>
          <input
            id="astroseek-header-input"
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Cari galaksi, nebula, objek NGC/Messier..."
            className="w-full bg-transparent text-sm text-[#E8EAF0] placeholder-[#737987] focus:outline-none"
          />
        </div>
        <motion.button
          type="submit"
          disabled={!canSubmit}
          whileHover={canSubmit ? { scale: 1.03 } : undefined}
          whileTap={canSubmit ? { scale: 0.97 } : undefined}
          aria-label="Kirim pencarian"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#C7D5FE] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#0B0D12] transition-colors hover:bg-[#8B9CFF] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <span>Cari</span>
          )}
        </motion.button>
      </form>
    );
  }

  return (
    <motion.form
      onSubmit={handleSubmit}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: "easeOut" }}
      className="w-full max-w-[760px] rounded-2xl border border-[#303540] bg-[#20232A] p-4 shadow-lg transition-colors focus-within:border-[#8B9CFF]"
    >
      <label htmlFor="astroseek-query-input" className="sr-only">
        Cari citra astronomi
      </label>
      <input
        id="astroseek-query-input"
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Cari galaksi, nebula, objek NGC/Messier, atau teleskop..."
        className="w-full bg-transparent px-1 py-1.5 text-base text-[#E8EAF0] placeholder-[#737987] focus:outline-none"
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <MethodSelector value={mode} onChange={onModeChange} layoutScope="hero" />
          <TopKDropdown value={topK} onChange={onTopKChange} align="left" />
        </div>

        <motion.button
          type="submit"
          disabled={!canSubmit}
          whileHover={canSubmit ? { scale: 1.05 } : undefined}
          whileTap={canSubmit ? { scale: 0.95 } : undefined}
          aria-label="Kirim pencarian"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#8B9CFF] text-[#0B0D12] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowUp className="h-4 w-4" />
          )}
        </motion.button>
      </div>
    </motion.form>
  );
}
