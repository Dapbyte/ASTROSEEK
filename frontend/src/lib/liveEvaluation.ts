import { EVALUATION_SUMMARY } from "../data/evaluationSummary";
import type { SearchResponse } from "../features/search/types";

export type RelevanceVote = 0 | 1;
export type QueryJudgments = Record<string, RelevanceVote>;

export interface LiveMetrics {
  total: number;
  latencyMs: number | null;
  topScore: number | null;
  avgScore: number | null;
  minScore: number | null;
  topTitle: string | null;
}

export interface LiveIrMetrics {
  judgedCount: number;
  relevantCount: number;
  precisionAtK: number | null;
  mrr: number | null;
  ndcgAtK: number | null;
}

export type ComparisonWinner = "bm25" | "clip" | "tie" | "incomparable" | null;

export interface OverlapStats {
  overlap: number;
  uniqueBm25: number;
  uniqueClip: number;
  overlapPct: number;
}

export interface ComparisonRow {
  label: string;
  bm25Text: string;
  clipText: string;
  winner: ComparisonWinner;
}

export function normalizeQueryKey(query: string): string {
  return query.trim().toLowerCase();
}

export function findBenchmarkForQuery(query: string) {
  const normalized = normalizeQueryKey(query);
  if (!normalized) return null;
  return (
    EVALUATION_SUMMARY.perQueryNdcg10.find(
      (entry) => entry.query.trim().toLowerCase() === normalized
    ) ?? null
  );
}

export function computeLiveMetrics(response: SearchResponse | null): LiveMetrics {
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

export function computeLiveIrMetrics(
  response: SearchResponse | null,
  judgments: QueryJudgments
): LiveIrMetrics {
  if (!response || response.results.length === 0) {
    return {
      judgedCount: 0,
      relevantCount: 0,
      precisionAtK: null,
      mrr: null,
      ndcgAtK: null,
    };
  }

  const totalJudgmentsForQuery = Object.keys(judgments).length;
  if (totalJudgmentsForQuery === 0) {
    return {
      judgedCount: 0,
      relevantCount: 0,
      precisionAtK: null,
      mrr: null,
      ndcgAtK: null,
    };
  }

  const k = response.results.length;
  let judgedCount = 0;
  let relevantCount = 0;
  let firstRelRank: number | null = null;
  let dcg = 0;

  response.results.forEach((item, idx) => {
    const vote = judgments[item.image_id];
    if (vote !== undefined) {
      judgedCount += 1;
      if (vote === 1) {
        relevantCount += 1;
        if (firstRelRank === null) {
          firstRelRank = idx + 1;
        }
        dcg += 1 / Math.log2(idx + 2);
      }
    }
  });

  // Total relevant items in the pooled judgments for this query
  const pooledRelevantTotal = Object.values(judgments).filter(
    (v) => v === 1
  ).length;
  const idealRelCount = Math.min(k, pooledRelevantTotal);
  let idcg = 0;
  for (let i = 0; i < idealRelCount; i += 1) {
    idcg += 1 / Math.log2(i + 2);
  }

  return {
    judgedCount,
    relevantCount,
    precisionAtK: relevantCount / k,
    mrr: firstRelRank !== null ? 1 / firstRelRank : 0,
    ndcgAtK: idcg > 0 ? dcg / idcg : 0,
  };
}

export function computeOverlapStats(
  bm25Response: SearchResponse | null,
  clipResponse: SearchResponse | null
): OverlapStats {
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
}

export function compareMetric(
  bm25Val: number | null,
  clipVal: number | null,
  higherIsBetter = true
): ComparisonWinner {
  if (bm25Val === null && clipVal === null) return null;
  if (bm25Val !== null && clipVal === null) return "bm25";
  if (bm25Val === null && clipVal !== null) return "clip";
  if (Math.abs((bm25Val as number) - (clipVal as number)) < 1e-6) return "tie";
  if (higherIsBetter) {
    return (bm25Val as number) > (clipVal as number) ? "bm25" : "clip";
  }
  return (bm25Val as number) < (clipVal as number) ? "bm25" : "clip";
}

export function formatScore(val: number | null): string {
  return val === null ? "—" : val.toFixed(4);
}

export function formatLatency(val: number | null): string {
  return val === null ? "—" : `${val.toFixed(2)} ms`;
}

export function buildComparisonRows(
  query: string,
  bm25Response: SearchResponse | null,
  clipResponse: SearchResponse | null,
  bm25Metrics: LiveMetrics,
  clipMetrics: LiveMetrics,
  judgments: QueryJudgments = {}
): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  const hasLiveJudgments = Object.keys(judgments).length > 0;
  const bm25Ir = computeLiveIrMetrics(bm25Response, judgments);
  const clipIr = computeLiveIrMetrics(clipResponse, judgments);
  const benchmarkMatch = findBenchmarkForQuery(query);

  if (hasLiveJudgments) {
    rows.push(
      {
        label: "nDCG@K (Live)",
        bm25Text: formatScore(bm25Ir.ndcgAtK),
        clipText: formatScore(clipIr.ndcgAtK),
        winner: compareMetric(bm25Ir.ndcgAtK, clipIr.ndcgAtK, true),
      },
      {
        label: "MRR (Live)",
        bm25Text: formatScore(bm25Ir.mrr),
        clipText: formatScore(clipIr.mrr),
        winner: compareMetric(bm25Ir.mrr, clipIr.mrr, true),
      },
      {
        label: "Precision@K (Live)",
        bm25Text: formatScore(bm25Ir.precisionAtK),
        clipText: formatScore(clipIr.precisionAtK),
        winner: compareMetric(bm25Ir.precisionAtK, clipIr.precisionAtK, true),
      },
      {
        label: "Hasil Relevan",
        bm25Text: bm25Response
          ? `${bm25Ir.relevantCount}/${bm25Metrics.total}`
          : "—",
        clipText: clipResponse
          ? `${clipIr.relevantCount}/${clipMetrics.total}`
          : "—",
        winner: compareMetric(
          bm25Response ? bm25Ir.relevantCount : null,
          clipResponse ? clipIr.relevantCount : null,
          true
        ),
      }
    );
  } else if (benchmarkMatch) {
    rows.push({
      label: `nDCG@10 (qrels ${benchmarkMatch.queryId})`,
      bm25Text: benchmarkMatch.bm25.toFixed(4),
      clipText: benchmarkMatch.clip.toFixed(4),
      winner: compareMetric(benchmarkMatch.bm25, benchmarkMatch.clip, true),
    });
  }

  rows.push(
    {
      label: "Latensi",
      bm25Text: formatLatency(bm25Metrics.latencyMs),
      clipText: formatLatency(clipMetrics.latencyMs),
      winner: compareMetric(bm25Metrics.latencyMs, clipMetrics.latencyMs, false),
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
      label: "Skor Mentah Top-1",
      bm25Text: formatScore(bm25Metrics.topScore),
      clipText: formatScore(clipMetrics.topScore),
      winner: "incomparable",
    },
    {
      label: "Rata-rata Skor Mentah",
      bm25Text: formatScore(bm25Metrics.avgScore),
      clipText: formatScore(clipMetrics.avgScore),
      winner: "incomparable",
    }
  );

  return rows;
}
