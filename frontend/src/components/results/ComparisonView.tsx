import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import type { SearchResponse, SearchResult } from "../../features/search/types";
import type { QueryJudgments, RelevanceVote } from "../../lib/liveEvaluation";
import { StatusBanner } from "../common/StatusBanner";
import { ResultGrid } from "./ResultGrid";
import { ResultSkeleton } from "./ResultSkeleton";

export interface MethodPanelState {
  data: SearchResponse | null;
  isLoading: boolean;
  error: { code: string; message: string } | null;
}

interface ComparisonViewProps {
  query: string;
  topK: number;
  bm25: MethodPanelState;
  clip: MethodPanelState;
  onSelect: (item: SearchResult, isRecordedDemo: boolean) => void;
  onActivateDemo: (query: string) => void;
  judgments?: QueryJudgments;
  onVoteRelevance?: (imageId: string, vote: RelevanceVote) => void;
}

export function ComparisonView({
  query,
  topK,
  bm25,
  clip,
  onSelect,
  onActivateDemo,
  judgments,
  onVoteRelevance,
}: ComparisonViewProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const { bm25RankById, clipRankById } = useMemo(() => {
    const bMap = new Map<string, number>();
    const cMap = new Map<string, number>();
    bm25.data?.results.forEach((r) => bMap.set(r.image_id, r.rank));
    clip.data?.results.forEach((r) => cMap.set(r.image_id, r.rank));
    return { bm25RankById: bMap, clipRankById: cMap };
  }, [bm25.data, clip.data]);

  const renderPanelContent = (
    state: MethodPanelState,
    otherRankMap: Map<string, number>
  ) => {
    if (state.isLoading) {
      return <ResultSkeleton count={Math.min(topK, 4)} columns={2} />;
    }
    if (state.error) {
      return (
        <StatusBanner
          variant={state.error.code === "API_UNAVAILABLE" ? "offline" : "error"}
          title={
            state.error.code === "INDEX_NOT_READY"
              ? "Indeks metode ini belum siap"
              : state.error.code === "API_UNAVAILABLE"
              ? "Server backend lokal offline"
              : `Terjadi kendala (${state.error.code})`
          }
          message={state.error.message}
          onActivateDemo={
            state.error.code === "API_UNAVAILABLE"
              ? () => onActivateDemo(query)
              : undefined
          }
        />
      );
    }
    if (!state.data) return null;
    if (state.data.results.length === 0) {
      return (
        <StatusBanner
          variant="empty"
          title="Tidak ada hasil yang cocok"
          message="Coba kata kunci astronomi yang lebih umum."
        />
      );
    }
    return (
      <ResultGrid
        results={state.data.results}
        columns={2}
        isRecordedDemo={Boolean(state.data.isRecordedDemo)}
        onSelect={(item) => onSelect(item, Boolean(state.data?.isRecordedDemo))}
        highlightedId={hoveredId}
        onHoverId={setHoveredId}
        judgments={judgments}
        onVoteRelevance={onVoteRelevance}
        getComparisonTag={(item) => {
          const peerRank = otherRankMap.get(item.image_id);
          return peerRank ? `Sama · #${peerRank}` : null;
        }}
      />
    );
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
      <motion.section
        aria-label="Jendela hasil BM25"
        initial={{ opacity: 0, x: -18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="rounded-2xl border border-[#303540] bg-[#14171F]/70 p-4"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#303540] pb-3">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-[#8B9CFF]/15 px-2.5 py-1 text-xs font-semibold text-[#8B9CFF]">
              BM25
            </span>
            <h3 className="text-sm font-semibold text-[#E8EAF0]">Leksikal</h3>
          </div>
          {bm25.data && (
            <span className="font-mono text-xs text-[#A1A6B3]">
              {bm25.data.total} hasil · {bm25.data.latency_ms} ms
            </span>
          )}
        </div>
        {renderPanelContent(bm25, clipRankById)}
      </motion.section>

      <motion.section
        aria-label="Jendela hasil CLIP"
        initial={{ opacity: 0, x: 18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="rounded-2xl border border-[#303540] bg-[#14171F]/70 p-4"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#303540] pb-3">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
              CLIP
            </span>
            <h3 className="text-sm font-semibold text-[#E8EAF0]">Semantik</h3>
          </div>
          {clip.data && (
            <span className="font-mono text-xs text-[#A1A6B3]">
              {clip.data.total} hasil · {clip.data.latency_ms} ms
            </span>
          )}
        </div>
        {renderPanelContent(clip, bm25RankById)}
      </motion.section>
    </div>
  );
}
