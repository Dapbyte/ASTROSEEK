import { ExternalLink, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import type { SearchMode, SearchResponse } from "../../features/search/types";

interface EvaluationModalProps {
  open: boolean;
  onClose: () => void;
  mode: SearchMode;
  query: string;
  bm25Response: SearchResponse | null;
  clipResponse: SearchResponse | null;
}

interface LiveMetrics {
  total: number;
  latencyMs: number | null;
  topScore: number | null;
  avgScore: number | null;
  minScore: number | null;
  topTitle: string | null;
}

type Winner = "bm25" | "clip" | "tie" | null;

function computeLiveMetrics(response: SearchResponse | null): LiveMetrics {
  if (!response) {
    return {
      total: 0,
      latencyMs: null,
      topScore: null,
      avgScore: null,
      minScore: null,
      topTitle: null,
    };
  }
  const scores = response.results
    .map((r) => r.score)
    .filter((s) => Number.isFinite(s));
  const topScore = scores.length > 0 ? Math.max(...scores) : null;
  const minScore = scores.length > 0 ? Math.min(...scores) : null;
  const avgScore =
    scores.length > 0
      ? scores.reduce((sum, s) => sum + s, 0) / scores.length
      : null;

  return {
    total: response.total,
    latencyMs: Number.isFinite(response.latency_ms) ? response.latency_ms : null,
    topScore,
    avgScore,
    minScore,
    topTitle: response.results[0]?.title || response.results[0]?.image_id || null,
  };
}

function compareMetric(
  bm25Val: number | null,
  clipVal: number | null,
  higherIsBetter = true
): Winner {
  if (bm25Val === null && clipVal === null) return null;
  if (bm25Val !== null && clipVal === null) return "bm25";
  if (bm25Val === null && clipVal !== null) return "clip";
  if (Math.abs((bm25Val as number) - (clipVal as number)) < 1e-6) return "tie";
  if (higherIsBetter) {
    return (bm25Val as number) > (clipVal as number) ? "bm25" : "clip";
  }
  return (bm25Val as number) < (clipVal as number) ? "bm25" : "clip";
}

function formatScore(val: number | null): string {
  return val === null ? "—" : val.toFixed(4);
}

function formatLatency(val: number | null): string {
  return val === null ? "—" : `${val.toFixed(2)} ms`;
}

function WinnerBadge({ winner }: { winner: Winner }) {
  if (winner === "bm25") {
    return (
      <span className="inline-flex rounded-md bg-[#8B9CFF]/15 px-2 py-0.5 text-[11px] font-medium text-[#8B9CFF]">
        BM25
      </span>
    );
  }
  if (winner === "clip") {
    return (
      <span className="inline-flex rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
        CLIP
      </span>
    );
  }
  if (winner === "tie") {
    return (
      <span className="inline-flex rounded-md bg-[#272B33] px-2 py-0.5 text-[11px] font-medium text-[#A1A6B3]">
        Seri
      </span>
    );
  }
  return <span className="text-[#737987]">—</span>;
}

export function EvaluationModal({
  open,
  onClose,
  mode,
  query,
  bm25Response,
  clipResponse,
}: EvaluationModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const sessionStats = useMemo(() => {
    const bm25Ids = new Set(bm25Response?.results.map((r) => r.image_id) ?? []);
    const clipIds = new Set(clipResponse?.results.map((r) => r.image_id) ?? []);
    let overlap = 0;
    bm25Ids.forEach((id) => {
      if (clipIds.has(id)) overlap += 1;
    });
    const unionSize = bm25Ids.size + clipIds.size - overlap;
    return {
      overlap,
      uniqueBm25: Math.max(0, bm25Ids.size - overlap),
      uniqueClip: Math.max(0, clipIds.size - overlap),
      overlapPct: unionSize > 0 ? Math.round((overlap / unionSize) * 100) : 0,
    };
  }, [bm25Response, clipResponse]);

  const bm25Metrics = useMemo(
    () => computeLiveMetrics(bm25Response),
    [bm25Response]
  );
  const clipMetrics = useMemo(
    () => computeLiveMetrics(clipResponse),
    [clipResponse]
  );

  const singleMetrics = mode === "bm25" ? bm25Metrics : clipMetrics;
  const singleResponse = mode === "bm25" ? bm25Response : clipResponse;

  const comparisonRows = useMemo(
    () => [
      {
        label: "Skor Tertinggi (Top-1)",
        bm25Text: formatScore(bm25Metrics.topScore),
        clipText: formatScore(clipMetrics.topScore),
        winner: compareMetric(bm25Metrics.topScore, clipMetrics.topScore, true),
      },
      {
        label: "Rata-rata Skor",
        bm25Text: formatScore(bm25Metrics.avgScore),
        clipText: formatScore(clipMetrics.avgScore),
        winner: compareMetric(bm25Metrics.avgScore, clipMetrics.avgScore, true),
      },
      {
        label: "Skor Terendah",
        bm25Text: formatScore(bm25Metrics.minScore),
        clipText: formatScore(clipMetrics.minScore),
        winner: compareMetric(bm25Metrics.minScore, clipMetrics.minScore, true),
      },
      {
        label: "Jumlah Hasil",
        bm25Text: bm25Response ? String(bm25Metrics.total) : "—",
        clipText: clipResponse ? String(clipMetrics.total) : "—",
        winner: compareMetric(
          bm25Response ? bm25Metrics.total : null,
          clipResponse ? clipMetrics.total : null,
          true
        ),
      },
      {
        label: "Latensi",
        bm25Text: formatLatency(bm25Metrics.latencyMs),
        clipText: formatLatency(clipMetrics.latencyMs),
        winner: compareMetric(bm25Metrics.latencyMs, clipMetrics.latencyMs, false),
      },
    ],
    [bm25Metrics, clipMetrics, bm25Response, clipResponse]
  );

  const modalTitle =
    mode === "bm25"
      ? "Evaluasi BM25"
      : mode === "clip"
      ? "Evaluasi CLIP"
      : "Perbandingan BM25 & CLIP";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="evaluation-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="relative flex w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#303540] bg-[#191B20] text-[#E8EAF0] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#303540] px-5 py-3.5">
              <h2
                id="evaluation-modal-title"
                className="text-sm font-semibold text-[#E8EAF0]"
              >
                {modalTitle}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup jendela evaluasi"
                className="rounded-lg p-1.5 text-[#A1A6B3] transition-colors hover:bg-[#20232A] hover:text-[#E8EAF0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {query && (
                <div className="rounded-xl border border-[#303540] bg-[#14171F] px-3.5 py-2.5 text-xs text-[#A1A6B3]">
                  {mode === "both" ? (
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span>
                        "<strong className="text-[#E8EAF0]">{query}</strong>"
                      </span>
                      <span>
                        Sama:{" "}
                        <strong className="text-[#C7D5FE]">
                          {sessionStats.overlap} ({sessionStats.overlapPct}%)
                        </strong>{" "}
                        · Unik BM25:{" "}
                        <strong className="text-[#E8EAF0]">
                          {sessionStats.uniqueBm25}
                        </strong>{" "}
                        · Unik CLIP:{" "}
                        <strong className="text-emerald-300">
                          {sessionStats.uniqueClip}
                        </strong>
                      </span>
                    </div>
                  ) : (
                    <span>
                      "<strong className="text-[#E8EAF0]">{query}</strong>" ·{" "}
                      {singleResponse?.total ?? 0} hasil ·{" "}
                      <span className="font-mono text-[#8B9CFF]">
                        {formatLatency(singleMetrics.latencyMs)}
                      </span>
                    </span>
                  )}
                </div>
              )}

              {mode === "both" ? (
                <>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#303540] text-[#737987]">
                      <tr>
                        <th className="pb-2">Metrik</th>
                        <th className="pb-2 text-right text-[#8B9CFF]">BM25</th>
                        <th className="pb-2 text-right text-emerald-300">CLIP</th>
                        <th className="pb-2 text-right">Unggul</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303540]/70 text-[#E8EAF0]">
                      {comparisonRows.map((row) => (
                        <tr key={row.label}>
                          <td className="py-2 text-[#A1A6B3]">{row.label}</td>
                          <td
                            className={`py-2 text-right font-mono ${
                              row.winner === "bm25"
                                ? "font-semibold text-[#C7D5FE]"
                                : "text-[#E8EAF0]"
                            }`}
                          >
                            {row.bm25Text}
                          </td>
                          <td
                            className={`py-2 text-right font-mono ${
                              row.winner === "clip"
                                ? "font-semibold text-emerald-300"
                                : "text-[#E8EAF0]"
                            }`}
                          >
                            {row.clipText}
                          </td>
                          <td className="py-2 text-right">
                            <WinnerBadge winner={row.winner} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-[11px] text-[#737987]">
                    Skor mentah dan latensi BM25 vs CLIP dibandingkan langsung secara dinamis dari hasil pencarian aktif.
                  </p>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-xl border border-[#303540] bg-[#14171F] p-3">
                      <p className="text-[11px] text-[#737987]">Skor Tertinggi</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-[#C7D5FE]">
                        {formatScore(singleMetrics.topScore)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#303540] bg-[#14171F] p-3">
                      <p className="text-[11px] text-[#737987]">Rata-rata Skor</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-[#E8EAF0]">
                        {formatScore(singleMetrics.avgScore)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#303540] bg-[#14171F] p-3">
                      <p className="text-[11px] text-[#737987]">Skor Terendah</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-[#E8EAF0]">
                        {formatScore(singleMetrics.minScore)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#303540] bg-[#14171F] p-3">
                      <p className="text-[11px] text-[#737987]">Latensi</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-[#E8EAF0]">
                        {formatLatency(singleMetrics.latencyMs)}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[#A1A6B3]">
                    {singleMetrics.topTitle ? (
                      <>
                        Hasil teratas:{" "}
                        <strong className="text-[#E8EAF0]">
                          {singleMetrics.topTitle}
                        </strong>{" "}
                        ({singleMetrics.total} hasil ditemukan).
                      </>
                    ) : (
                      "Belum ada hasil untuk dievaluasi pada kueri ini."
                    )}
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#303540] px-5 py-3">
              <Link
                to="/evaluation"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8B9CFF] hover:underline"
              >
                <span>Detail evaluasi</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#272B33] px-4 py-1.5 text-xs font-medium text-[#E8EAF0] transition-colors hover:bg-[#303540]"
              >
                Tutup
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
