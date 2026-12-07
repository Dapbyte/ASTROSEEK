import { ExternalLink, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { EVALUATION_SUMMARY } from "../../data/evaluationSummary";
import type { SearchMode, SearchResponse } from "../../features/search/types";

interface EvaluationModalProps {
  open: boolean;
  onClose: () => void;
  mode: SearchMode;
  query: string;
  bm25Response: SearchResponse | null;
  clipResponse: SearchResponse | null;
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
    return {
      overlap,
      uniqueBm25: Math.max(0, bm25Ids.size - overlap),
      uniqueClip: Math.max(0, clipIds.size - overlap),
    };
  }, [bm25Response, clipResponse]);

  const bm25Data = EVALUATION_SUMMARY.methods[0];
  const clipData = EVALUATION_SUMMARY.methods[1];
  const singleMethod = mode === "bm25" ? bm25Data : clipData;
  const singleResponse = mode === "bm25" ? bm25Response : clipResponse;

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
                    <span>
                      Sama: <strong className="text-[#C7D5FE]">{sessionStats.overlap}</strong> · Unik BM25:{" "}
                      <strong className="text-[#E8EAF0]">{sessionStats.uniqueBm25}</strong> · Unik CLIP:{" "}
                      <strong className="text-emerald-300">{sessionStats.uniqueClip}</strong>
                    </span>
                  ) : (
                    <span>
                      "<strong className="text-[#E8EAF0]">{query}</strong>" ·{" "}
                      {singleResponse?.total ?? 0} hasil ·{" "}
                      <span className="font-mono text-[#8B9CFF]">
                        {singleResponse?.latency_ms ?? 0} ms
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
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303540]/70 text-[#E8EAF0]">
                      <tr>
                        <td className="py-2 text-[#A1A6B3]">nDCG@10</td>
                        <td className="py-2 text-right font-mono">{bm25Data.ndcg10.toFixed(4)}</td>
                        <td className="py-2 text-right font-mono">{clipData.ndcg10.toFixed(4)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 text-[#A1A6B3]">MRR</td>
                        <td className="py-2 text-right font-mono">{bm25Data.mrr.toFixed(4)}</td>
                        <td className="py-2 text-right font-mono">{clipData.mrr.toFixed(4)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 text-[#A1A6B3]">P@10</td>
                        <td className="py-2 text-right font-mono">{bm25Data.p10.toFixed(4)}</td>
                        <td className="py-2 text-right font-mono">{clipData.p10.toFixed(4)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 text-[#A1A6B3]">Latensi</td>
                        <td className="py-2 text-right font-mono">{bm25Data.latencyMs} ms</td>
                        <td className="py-2 text-right font-mono">{clipData.latencyMs} ms</td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[11px] text-[#737987]">
                    Skor mentah BM25 dan CLIP tidak dibandingkan langsung.
                  </p>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-xl border border-[#303540] bg-[#14171F] p-3">
                      <p className="text-[11px] text-[#737987]">nDCG@10</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-[#C7D5FE]">
                        {singleMethod.ndcg10.toFixed(4)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#303540] bg-[#14171F] p-3">
                      <p className="text-[11px] text-[#737987]">MRR</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-[#E8EAF0]">
                        {singleMethod.mrr.toFixed(4)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#303540] bg-[#14171F] p-3">
                      <p className="text-[11px] text-[#737987]">P@10</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-[#E8EAF0]">
                        {singleMethod.p10.toFixed(4)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#303540] bg-[#14171F] p-3">
                      <p className="text-[11px] text-[#737987]">Latensi</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-[#E8EAF0]">
                        {singleMethod.latencyMs} ms
                      </p>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[#A1A6B3]">
                    {singleMethod.summary}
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
