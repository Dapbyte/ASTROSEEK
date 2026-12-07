import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";

interface TopKDropdownProps {
  value: number;
  onChange: (value: number) => void;
  align?: "left" | "right";
}

const TOP_K_OPTIONS = [5, 10, 20, 50];

export function TopKDropdown({
  value,
  onChange,
  align = "left",
}: TopKDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const idx = TOP_K_OPTIONS.indexOf(value);
      const step = e.key === "ArrowDown" ? 1 : -1;
      const next = TOP_K_OPTIONS[(idx + step + TOP_K_OPTIONS.length) % TOP_K_OPTIONS.length];
      onChange(next);
    }
  };

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <motion.button
        type="button"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={`Jumlah hasil Top-K saat ini ${value}`}
        className="inline-flex items-center gap-2 rounded-xl border border-[#303540] bg-[#191B20] px-3 py-1.5 text-xs text-[#A1A6B3] transition-colors hover:border-[#8B9CFF]/60 hover:bg-[#20232A] hover:text-[#E8EAF0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B9CFF]"
      >
        <span>Top-K:</span>
        <span className="font-semibold text-[#E8EAF0]">{value}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#8B9CFF] transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listboxId}
            role="listbox"
            aria-label="Pilihan jumlah hasil Top-K"
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className={`absolute z-40 mt-2 w-32 overflow-hidden rounded-xl border border-[#303540] bg-[#20232A] p-1 shadow-2xl backdrop-blur ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            {TOP_K_OPTIONS.map((opt) => {
              const selected = opt === value;
              return (
                <li key={opt} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(opt);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      selected
                        ? "bg-[#8B9CFF]/15 font-semibold text-[#E8EAF0]"
                        : "text-[#A1A6B3] hover:bg-[#272B33] hover:text-[#E8EAF0]"
                    }`}
                  >
                    <span>{opt} hasil</span>
                    {selected && <Check className="h-3.5 w-3.5 text-[#8B9CFF]" />}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
