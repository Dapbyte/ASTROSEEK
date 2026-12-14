import { BarChart3, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { StatusBanner } from "../components/common/StatusBanner";
import {
  ComparisonView,
  type MethodPanelState,
} from "../components/results/ComparisonView";
import { EvaluationModal } from "../components/results/EvaluationModal";
import { ResultDetailDialog } from "../components/results/ResultDetailDialog";
import { ResultGrid } from "../components/results/ResultGrid";
import { ResultSkeleton } from "../components/results/ResultSkeleton";
import { MethodSelector } from "../components/search/MethodSelector";
import { SearchComposer } from "../components/search/SearchComposer";
import { TopKDropdown } from "../components/search/TopKDropdown";
import { RECORDED_DEMO_QUERIES } from "../data/recordedDemo";
import type { SearchMode, SearchResult } from "../features/search/types";
import type { QueryJudgments, RelevanceVote } from "../lib/liveEvaluation";

interface SearchPageProps {
  query: string;
  onQueryChange: (q: string) => void;
  activeQuery: string;
  mode: SearchMode;
  onModeChange: (nextMode: SearchMode) => void;
  topK: number;
  onTopKChange: (nextTopK: number) => void;
  isOffline: boolean;
  recentSearches: string[];
  bm25Panel: MethodPanelState;
  clipPanel: MethodPanelState;
  validationError: { code: string; message: string } | null;
  hasActiveView: boolean;
  onSubmitSearch: (targetQuery?: string, targetMode?: SearchMode, targetTopK?: number) => void;
  onActivateDemo: (demoQuery?: string, targetMode?: SearchMode, targetTopK?: number) => void;
  judgments: QueryJudgments;
  onVoteRelevance: (imageId: string, vote: RelevanceVote) => void;
  onClearJudgments: () => void;
}

export function SearchPage({
  query,
  onQueryChange,
  activeQuery,
  mode,
  onModeChange,
  topK,
  onTopKChange,
  isOffline,
  recentSearches,
  bm25Panel,
  clipPanel,
  validationError,
  hasActiveView,
  onSubmitSearch,
  onActivateDemo,
  judgments,
  onVoteRelevance,
  onClearJudgments,
}: SearchPageProps) {
  const [selectedItem, setSelectedItem] = useState<{
    item: SearchResult;
    isRecordedDemo: boolean;
  } | null>(null);
  const [evalModalOpen, setEvalModalOpen] = useState(false);

  const isAnyLoading = bm25Panel.isLoading || clipPanel.isLoading;
  const activeSinglePanel = mode === "bm25" ? bm25Panel : clipPanel;
  const isDemoActive = Boolean(
    (mode === "bm25" && bm25Panel.data?.isRecordedDemo) ||
      (mode === "clip" && clipPanel.data?.isRecordedDemo) ||
      (mode === "both" &&
        (bm25Panel.data?.isRecordedDemo || clipPanel.data?.isRecordedDemo))
  );

  const overlapCount = useMemo(() => {
    if (mode !== "both" || !bm25Panel.data || !clipPanel.data) return null;
    const bm25Ids = new Set(bm25Panel.data.results.map((r) => r.image_id));
    return clipPanel.data.results.filter((r) => bm25Ids.has(r.image_id)).length;
  }, [bm25Panel.data, clipPanel.data, mode]);

  const flyingLabel =
    mode === "bm25"
      ? "Evaluasi BM25"
      : mode === "clip"
      ? "Evaluasi CLIP"
      : "Evaluasi BM25 & CLIP";

  const handleSubHeaderModeChange = (nextMode: SearchMode) => {
    onModeChange(nextMode);
    if (activeQuery) {
      if (isDemoActive) {
        onActivateDemo(activeQuery, nextMode, topK);
      } else {
        onSubmitSearch(activeQuery, nextMode, topK);
      }
    }
  };

  const handleSubHeaderTopKChange = (nextTopK: number) => {
    onTopKChange(nextTopK);
    if (activeQuery) {
      if (isDemoActive) {
        onActivateDemo(activeQuery, mode, nextTopK);
      } else {
        onSubmitSearch(activeQuery, mode, nextTopK);
      }
    }
  };

  const singleResultCount = activeSinglePanel.data?.total ?? 0;

  return (
    <AnimatePresence mode="wait">
      {!hasActiveView ? (
        <motion.div
          key="landing"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="astro-empty-glow flex flex-1 flex-col items-center justify-center px-4 py-12"
        >
          <div className="mb-7 max-w-xl text-center">
            <div className="inline-flex items-center justify-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#8B9CFF]/30 bg-[#8B9CFF]/15 text-[#8B9CFF]">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 className="text-4xl font-semibold tracking-tight text-[#E8EAF0]">
                AstroSeek
              </h1>
            </div>
            <p className="mt-2 text-sm text-[#A1A6B3]">
              Mesin pencari 8.149 citra astronomi arsip ESO.
            </p>
          </div>

          <SearchComposer
            variant="hero"
            query={query}
            onQueryChange={onQueryChange}
            mode={mode}
            onModeChange={onModeChange}
            topK={topK}
            onTopKChange={onTopKChange}
            onSubmit={() => onSubmitSearch()}
            isLoading={isAnyLoading}
          />

          <div className="mt-5 flex max-w-xl flex-wrap justify-center gap-2">
            {RECORDED_DEMO_QUERIES.slice(0, 6).map((chip) => (
              <motion.button
                key={chip}
                type="button"
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  onQueryChange(chip);
                  if (isOffline) {
                    onActivateDemo(chip, mode, topK);
                  } else {
                    onSubmitSearch(chip, mode, topK);
                  }
                }}
                className="rounded-full border border-[#303540] bg-[#191B20] px-3.5 py-1.5 text-xs text-[#A1A6B3] transition-colors hover:border-[#8B9CFF]/60 hover:text-[#E8EAF0]"
              >
                {chip}
              </motion.button>
            ))}
          </div>

          {recentSearches.length > 0 && (
            <div className="mt-4 flex max-w-xl flex-wrap items-center justify-center gap-1.5 text-xs">
              <span className="text-[#737987]">Terakhir:</span>
              {recentSearches.slice(0, 5).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    onQueryChange(item);
                    if (isOffline) {
                      onActivateDemo(item, mode, topK);
                    } else {
                      onSubmitSearch(item, mode, topK);
                    }
                  }}
                  className="rounded-lg bg-[#14171F] px-2.5 py-1 text-[#A1A6B3] transition-colors hover:bg-[#20232A] hover:text-[#E8EAF0]"
                >
                  {item}
                </button>
              ))}
            </div>
          )}

          {isOffline && (
            <div className="mt-8 w-full max-w-[760px]">
              <StatusBanner
                variant="offline"
                title="Server lokal sedang offline"
                message="Server backend di laptop tidak terjangkau saat ini. Anda dapat menjelajahi mode demo terekam."
                onActivateDemo={() => onActivateDemo(RECORDED_DEMO_QUERIES[0], mode, topK)}
              />
            </div>
          )}
        </motion.div>
      ) : (
        <motion.div
          key="results"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-6 pb-20 sm:px-6"
        >
          <div className="space-y-5">
            {isOffline && (
              <StatusBanner
                variant="offline"
                title="Server lokal sedang offline"
                message="Koneksi terputus. Aplikasi pulih otomatis saat server kembali aktif."
                onActivateDemo={
                  isDemoActive
                    ? undefined
                    : () => onActivateDemo(activeQuery || RECORDED_DEMO_QUERIES[0], mode, topK)
                }
              />
            )}

            {validationError && (
              <StatusBanner
                variant="error"
                title={`Permintaan tidak valid (${validationError.code})`}
                message={validationError.message}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303540]/80 pb-3.5">
              <div className="flex flex-wrap items-center gap-2.5">
                {activeQuery && (
                  <p className="text-sm text-[#A1A6B3]">
                    {mode === "both" ? (
                      <>
                        Membandingkan{" "}
                        <span className="font-semibold text-[#E8EAF0]">"{activeQuery}"</span>
                      </>
                    ) : (
                      <>
                        Menampilkan{" "}
                        <span className="font-semibold text-[#E8EAF0]">
                          {singleResultCount}
                        </span>{" "}
                        hasil untuk{" "}
                        <span className="font-semibold text-[#E8EAF0]">"{activeQuery}"</span>
                      </>
                    )}
                  </p>
                )}
                {overlapCount !== null && (
                  <span className="rounded-full bg-[#8B9CFF]/15 px-2.5 py-0.5 text-xs font-medium text-[#C7D5FE]">
                    {overlapCount} hasil sama
                  </span>
                )}
                {isDemoActive && (
                  <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-200">
                    Mode demo terekam
                  </span>
                )}
                {mode !== "both" && activeSinglePanel.data && (
                  <span className="rounded-md bg-[#20232A] px-2 py-0.5 font-mono text-xs text-[#737987]">
                    {activeSinglePanel.data.latency_ms} ms
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <MethodSelector
                  value={mode}
                  onChange={handleSubHeaderModeChange}
                  layoutScope="sub"
                />
                <TopKDropdown
                  value={topK}
                  onChange={handleSubHeaderTopKChange}
                  align="right"
                />
              </div>
            </div>

            {mode === "both" ? (
              <ComparisonView
                query={activeQuery}
                topK={topK}
                bm25={bm25Panel}
                clip={clipPanel}
                judgments={judgments}
                onVoteRelevance={onVoteRelevance}
                onSelect={(item, recorded) =>
                  setSelectedItem({ item, isRecordedDemo: recorded })
                }
                onActivateDemo={(q) => onActivateDemo(q, "both", topK)}
              />
            ) : (
              <>
                {activeSinglePanel.error && (
                  <StatusBanner
                    variant={
                      activeSinglePanel.error.code === "API_UNAVAILABLE" ? "offline" : "error"
                    }
                    title={
                      activeSinglePanel.error.code === "INDEX_NOT_READY"
                        ? "Indeks metode terpilih belum siap"
                        : activeSinglePanel.error.code === "API_UNAVAILABLE"
                        ? "Server backend offline"
                        : `Terjadi kendala (${activeSinglePanel.error.code})`
                    }
                    message={activeSinglePanel.error.message}
                    onActivateDemo={
                      activeSinglePanel.error.code === "API_UNAVAILABLE"
                        ? () => onActivateDemo(activeQuery || RECORDED_DEMO_QUERIES[0], mode, topK)
                        : undefined
                    }
                  />
                )}

                {activeSinglePanel.isLoading && (
                  <ResultSkeleton count={Math.min(topK, 8)} columns={4} />
                )}

                {!activeSinglePanel.isLoading && activeSinglePanel.data && (
                  <>
                    {activeSinglePanel.data.results.length === 0 ? (
                      <StatusBanner
                        variant="empty"
                        title="Tidak ada gambar yang cocok"
                        message="Coba istilah astronomi yang lebih umum atau ganti antara BM25 dan CLIP."
                      />
                    ) : (
                      <ResultGrid
                        results={activeSinglePanel.data.results}
                        columns={4}
                        isRecordedDemo={Boolean(activeSinglePanel.data.isRecordedDemo)}
                        judgments={judgments}
                        onVoteRelevance={onVoteRelevance}
                        onSelect={(item) =>
                          setSelectedItem({
                            item,
                            isRecordedDemo: Boolean(activeSinglePanel.data?.isRecordedDemo),
                          })
                        }
                      />
                    )}
                  </>
                )}
              </>
            )}
          </div>

          <motion.button
            type="button"
            initial={{ opacity: 0, y: 20, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            whileHover={{ scale: 1.04, y: -2 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
            onClick={() => setEvalModalOpen(true)}
            aria-label={flyingLabel}
            className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full border border-[#8B9CFF]/70 bg-[#191B20]/95 px-4 py-2.5 text-xs font-semibold text-[#E8EAF0] shadow-2xl backdrop-blur-md transition-colors hover:border-[#C7D5FE] hover:bg-[#20232A]"
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#8B9CFF] text-[#0B0D12]">
              <BarChart3 className="h-3 w-3" />
            </span>
            <span>{flyingLabel}</span>
          </motion.button>

          <ResultDetailDialog
            item={selectedItem?.item ?? null}
            isRecordedDemo={selectedItem?.isRecordedDemo}
            onClose={() => setSelectedItem(null)}
          />

          <EvaluationModal
            open={evalModalOpen}
            onClose={() => setEvalModalOpen(false)}
            mode={mode}
            query={activeQuery}
            bm25Response={bm25Panel.data}
            clipResponse={clipPanel.data}
            judgments={judgments}
            onClearJudgments={onClearJudgments}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
