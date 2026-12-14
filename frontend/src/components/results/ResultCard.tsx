import { Check, ExternalLink, ImageOff, X } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { getAssetBaseUrl } from "../../features/search/api";
import type { SearchResult } from "../../features/search/types";
import type { RelevanceVote } from "../../lib/liveEvaluation";
import {
  formatCompactLicense,
  formatScoreLabel,
  formatScoreNumber,
  isValidExternalUrl,
  resolveImageSrc,
} from "../../lib/utils";

interface ResultCardProps {
  item: SearchResult;
  index?: number;
  isRecordedDemo?: boolean;
  onSelect: (item: SearchResult) => void;
  comparisonTag?: string | null;
  highlighted?: boolean;
  onHoverId?: (imageId: string | null) => void;
  relevanceVote?: RelevanceVote | null;
  onVoteRelevance?: (imageId: string, vote: RelevanceVote) => void;
}

export function ResultCard({
  item,
  index = 0,
  isRecordedDemo = false,
  onSelect,
  comparisonTag = null,
  highlighted = false,
  onHoverId,
  relevanceVote = null,
  onVoteRelevance,
}: ResultCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const assetBaseUrl = getAssetBaseUrl();
  const imgSrc = resolveImageSrc(item, assetBaseUrl, "thumb", isRecordedDemo);
  const credit = item.image_credit?.trim() || "ESO";
  const license = formatCompactLicense(item.license_information);
  const scoreNumeric = formatScoreNumber(item.score);
  const scoreTooltip = formatScoreLabel(item.method, item.score);

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: Math.min(index * 0.03, 0.22), ease: "easeOut" }}
      whileHover={{ y: -3 }}
      onMouseEnter={() => onHoverId?.(item.image_id)}
      onMouseLeave={() => onHoverId?.(null)}
      className={`group flex flex-col overflow-hidden rounded-2xl border bg-[#14171F] transition-colors ${
        highlighted
          ? "border-[#8B9CFF] ring-2 ring-[#8B9CFF]/50"
          : "border-[#303540] hover:border-[#8B9CFF]/60"
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(item)}
        className="relative aspect-[16/10] w-full overflow-hidden bg-[#0B0D12] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B9CFF]"
        aria-label={`Lihat detail untuk ${item.title || item.image_id}`}
      >
        {imgSrc && !imgFailed ? (
          <img
            src={imgSrc}
            alt={item.title || item.object_name || item.image_id}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#737987]">
            <ImageOff className="h-7 w-7" />
            <span className="text-xs">Gambar tidak tersedia</span>
          </div>
        )}

        {comparisonTag && (
          <span className="absolute left-2.5 top-2.5 rounded-full border border-[#8B9CFF]/40 bg-[#0B0D12]/80 px-2 py-0.5 text-[10px] font-medium text-[#C7D5FE] backdrop-blur">
            {comparisonTag}
          </span>
        )}

        <span
          aria-label={`Peringkat ${item.rank}`}
          className="absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full border border-[#303540] bg-[#0B0D12]/85 font-mono text-xs font-semibold text-[#E8EAF0] backdrop-blur"
        >
          {item.rank}
        </span>
      </button>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onSelect(item)}
            className="text-left focus:outline-none"
          >
            <h3 className="line-clamp-1 text-sm font-semibold text-[#E8EAF0] transition-colors group-hover:text-[#C7D5FE]">
              {item.title || item.image_id}
            </h3>
          </button>
          <span
            title={scoreTooltip}
            aria-label={scoreTooltip}
            className="shrink-0 font-mono text-xs font-medium text-[#A1A6B3]"
          >
            {scoreNumeric}
          </span>
        </div>

        <div className="mt-2 flex items-end justify-between gap-2 text-[11px] leading-snug text-[#737987]">
          <div className="min-w-0 space-y-0.5">
            <p className="truncate">
              <span className="text-[#A1A6B3]">Sumber:</span>{" "}
              {item.object_name ? `${item.object_name} · ESO` : "ESO"}
            </p>
            <p className="truncate">
              <span className="text-[#A1A6B3]">Kredit:</span> {credit} · {license}
            </p>
          </div>
          {isValidExternalUrl(item.source_url) && (
            <a
              href={item.source_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              aria-label={`Buka sumber ESO untuk ${item.title || item.image_id}`}
              title="Buka sumber ESO"
              className="shrink-0 rounded-lg border border-transparent p-1.5 text-[#737987] opacity-80 transition-all hover:border-[#8B9CFF]/50 hover:text-[#E8EAF0] group-hover:opacity-100"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {onVoteRelevance && (
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#303540]/60 pt-2">
            <span className="text-[10px] text-[#737987]">
              {relevanceVote === 1
                ? "Ditandai relevan"
                : relevanceVote === 0
                ? "Tidak relevan"
                : "Nilai relevansi"}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onVoteRelevance(item.image_id, 1);
                }}
                aria-pressed={relevanceVote === 1}
                aria-label={`Tandai relevan untuk ${item.title || item.image_id}`}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  relevanceVote === 1
                    ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-200"
                    : "border-[#303540] bg-[#191B20] text-[#A1A6B3] hover:border-emerald-500/40 hover:text-emerald-300"
                }`}
              >
                <Check className="h-2.5 w-2.5" />
                <span>Relevan</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onVoteRelevance(item.image_id, 0);
                }}
                aria-pressed={relevanceVote === 0}
                aria-label={`Tandai tidak relevan untuk ${item.title || item.image_id}`}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  relevanceVote === 0
                    ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                    : "border-[#303540] bg-[#191B20] text-[#A1A6B3] hover:border-rose-500/40 hover:text-rose-300"
                }`}
              >
                <X className="h-2.5 w-2.5" />
                <span>Tidak</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.article>
  );
}
