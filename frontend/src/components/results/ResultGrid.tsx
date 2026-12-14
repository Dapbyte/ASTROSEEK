import type { SearchResult } from "../../features/search/types";
import type { QueryJudgments, RelevanceVote } from "../../lib/liveEvaluation";
import { ResultCard } from "./ResultCard";

interface ResultGridProps {
  results: SearchResult[];
  isRecordedDemo?: boolean;
  onSelect: (item: SearchResult) => void;
  columns?: 4 | 2;
  getComparisonTag?: (item: SearchResult) => string | null;
  highlightedId?: string | null;
  onHoverId?: (imageId: string | null) => void;
  judgments?: QueryJudgments;
  onVoteRelevance?: (imageId: string, vote: RelevanceVote) => void;
}

export function ResultGrid({
  results,
  isRecordedDemo = false,
  onSelect,
  columns = 4,
  getComparisonTag,
  highlightedId = null,
  onHoverId,
  judgments,
  onVoteRelevance,
}: ResultGridProps) {
  const gridClass =
    columns === 2
      ? "grid grid-cols-1 gap-3.5 sm:grid-cols-2"
      : "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

  return (
    <div className={gridClass}>
      {results.map((item, idx) => (
        <ResultCard
          key={`${item.method}-${item.rank}-${item.image_id}`}
          item={item}
          index={idx}
          isRecordedDemo={isRecordedDemo}
          onSelect={onSelect}
          comparisonTag={getComparisonTag ? getComparisonTag(item) : null}
          highlighted={highlightedId !== null && highlightedId === item.image_id}
          onHoverId={onHoverId}
          relevanceVote={judgments ? judgments[item.image_id] ?? null : null}
          onVoteRelevance={onVoteRelevance}
        />
      ))}
    </div>
  );
}
