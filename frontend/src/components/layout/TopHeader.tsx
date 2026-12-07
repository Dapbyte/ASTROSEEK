import { SlidersHorizontal, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import {
  getRuntimeTunnelOrigin,
  setRuntimeTunnelOrigin,
} from "../../features/search/api";
import {
  clearSearchCache,
  clearSearchSession,
} from "../../features/search/cache";
import type { HealthResponse } from "../../features/search/types";

interface TopHeaderProps {
  health?: HealthResponse;
  isOffline: boolean;
  onResetSearch: () => void;
  centerSlot?: ReactNode;
}

const NAV_ITEMS = [
  { to: "/", label: "Pencarian", end: true },
  { to: "/evaluation", label: "Evaluasi", end: false },
  { to: "/about", label: "Tentang", end: false },
];

export function TopHeader({
  health,
  isOffline,
  onResetSearch,
  centerSlot,
}: TopHeaderProps) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [tunnelValue, setTunnelValue] = useState(getRuntimeTunnelOrigin() ?? "");
  const [tunnelError, setTunnelError] = useState<string | null>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!statusOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (!statusRef.current?.contains(e.target as Node)) {
        setStatusOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setStatusOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [statusOpen]);

  const handleSaveTunnel = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setRuntimeTunnelOrigin(tunnelValue.trim() || null);
      clearSearchSession();
      clearSearchCache();
      setTunnelError(null);
      setStatusOpen(false);
      window.location.reload();
    } catch (err) {
      setTunnelError(err instanceof Error ? err.message : "URL tunnel tidak valid.");
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#303540]/80 bg-[#0B0D12]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <NavLink
          to="/"
          onClick={onResetSearch}
          className="flex shrink-0 items-center gap-2.5 text-sm font-bold tracking-[0.2em] text-[#E8EAF0] transition-opacity hover:opacity-85"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#8B9CFF]/15 text-[#8B9CFF]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>ASTROSEEK</span>
        </NavLink>

        {centerSlot && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="order-3 w-full md:order-2 md:flex md:flex-1 md:justify-center md:px-4"
          >
            {centerSlot}
          </motion.div>
        )}

        <div className="order-2 flex items-center gap-2 md:order-3">
          <nav aria-label="Navigasi utama" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? "text-[#E8EAF0]"
                      : "text-[#A1A6B3] hover:bg-[#20232A] hover:text-[#E8EAF0]"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="relative z-10">{item.label}</span>
                    {isActive && (
                      <motion.span
                        layoutId="top-nav-active"
                        transition={{ type: "spring", stiffness: 400, damping: 32 }}
                        className="absolute inset-0 rounded-lg border border-[#303540] bg-[#20232A]"
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div ref={statusRef} className="relative">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setStatusOpen((prev) => !prev)}
              data-testid="backend-status-pill"
              aria-expanded={statusOpen}
              aria-label="Status koneksi server dan pengaturan Quick Tunnel"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isOffline
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isOffline ? "bg-amber-400" : "bg-emerald-400"
                }`}
              />
              <span className="hidden sm:inline">
                {isOffline ? "Offline" : "Aktif"}
              </span>
              <SlidersHorizontal className="h-3 w-3 opacity-75" />
            </motion.button>

            <AnimatePresence>
              {statusOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[#303540] bg-[#20232A] p-3.5 shadow-2xl"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-[#303540] pb-2">
                    <span className="text-xs font-semibold text-[#E8EAF0]">
                      Koneksi Server
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        isOffline ? "text-amber-300" : "text-emerald-300"
                      }`}
                    >
                      {isOffline ? "Offline" : "Terhubung"}
                    </span>
                  </div>

                  {!isOffline && health ? (
                    <div className="mb-3 flex gap-2 text-[11px]">
                      <span className="flex-1 rounded-lg bg-[#14171F] px-2.5 py-1.5 text-[#A1A6B3]">
                        BM25:{" "}
                        <strong className="text-[#E8EAF0]">
                          {health.bm25_ready ? "Siap" : "Belum"}
                        </strong>
                      </span>
                      <span className="flex-1 rounded-lg bg-[#14171F] px-2.5 py-1.5 text-[#A1A6B3]">
                        CLIP:{" "}
                        <strong className="text-[#E8EAF0]">
                          {health.clip_ready ? "Siap" : "Belum"}
                        </strong>
                      </span>
                    </div>
                  ) : (
                    <p className="mb-3 rounded-lg bg-[#14171F] p-2 text-[11px] text-[#A1A6B3]">
                      Server lokal tidak terjangkau. Gunakan Mode demo terekam atau atur URL tunnel.
                    </p>
                  )}

                  <form onSubmit={handleSaveTunnel} className="space-y-2">
                    <label className="block text-[11px] text-[#A1A6B3]">
                      URL Quick Tunnel / API Lokal
                    </label>
                    <input
                      type="url"
                      value={tunnelValue}
                      onChange={(e) => setTunnelValue(e.target.value)}
                      placeholder="https://xxx.trycloudflare.com"
                      className="w-full rounded-lg border border-[#303540] bg-[#0B0D12] px-2.5 py-1.5 text-xs text-[#E8EAF0] placeholder-[#737987] focus:border-[#8B9CFF] focus:outline-none"
                    />
                    {tunnelError && (
                      <p className="text-[11px] text-rose-400">{tunnelError}</p>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 rounded-lg bg-[#8B9CFF] px-2.5 py-1.5 text-xs font-semibold text-[#0B0D12] transition-opacity hover:opacity-90"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRuntimeTunnelOrigin(null);
                          clearSearchSession();
                          clearSearchCache();
                          setTunnelValue("");
                          setStatusOpen(false);
                          window.location.reload();
                        }}
                        className="rounded-lg border border-[#303540] px-2.5 py-1.5 text-xs text-[#A1A6B3] transition-colors hover:text-[#E8EAF0]"
                      >
                        Reset
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
