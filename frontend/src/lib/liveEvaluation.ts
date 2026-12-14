import {
  QRELS_BY_QUERY,
  type QrelsEntry,
  type RelevanceGrade,
} from "../data/qrelsGroundTruth";
import type { SearchResponse } from "../features/search/types";

export type { RelevanceGrade };

export interface LiveMetrics {
  total: number;
  latencyMs: number | null;
  topScore: number | null;
  avgScore: number | null;
  minScore: number | null;
  topTitle: string | null;
}

export interface QrelsIrMetrics {
  judgedCount: number;
  relevantCount: number;
  highlyRelevantCount: number;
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

export function getQrelsForQuery(query: string): QrelsEntry | null {
  const key = normalizeQueryKey(query);
  if (!key) return null;
  return QRELS_BY_QUERY[key] ?? null;
}

function dcgAtK(relevances: number[], k: number): number {
  if (k <= 0) return 0;
  let total = 0;
  const limit = Math.min(k, relevances.length);
  for (let i = 0; i < limit; i += 1) {
    const rel = relevances[i];
    if (rel > 0) {
      total += (Math.pow(2, rel) - 1) / Math.log2(i + 2);
    }
  }
  return total;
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

/**
 * Compute graded nDCG@K, MRR, and Precision@K using the exact same formula as
 * `app/evaluation/metrics.py` against `evaluation/qrels.csv`.
 */
export function computeQrelsIrMetrics(
  response: SearchResponse | null,
  qrelsEntry: QrelsEntry | null
): QrelsIrMetrics {
  if (!response || !qrelsEntry || response.results.length === 0) {
    return {
      judgedCount: 0,
      relevantCount: 0,
      highlyRelevantCount: 0,
      precisionAtK: null,
      mrr: null,
      ndcgAtK: null,
    };
  }

  const judgments = qrelsEntry.judgments;
  const k = response.results.length;
  const gains: number[] = [];
  let judgedCount = 0;
  let relevantCount = 0;
  let highlyRelevantCount = 0;
  let firstRelRank: number | null = null;

  response.results.forEach((item, idx) => {
    const grade = judgments[item.image_id];
    if (grade !== undefined) {
      judgedCount += 1;
    }
    const rel = grade ?? 0;
    gains.push(rel);
    if (rel >= 1) {
      relevantCount += 1;
      if (firstRelRank === null) {
        firstRelRank = idx + 1;
      }
    }
    if (rel >= 2) {
      highlyRelevantCount += 1;
    }
  });

  const actualDcg = dcgAtK(gains, k);
  const idealGains = Object.values(judgments).sort((a, b) => b - a);
  const idealDcg = dcgAtK(idealGains, k);

  return {
    judgedCount,
    relevantCount,
    highlyRelevantCount,
    precisionAtK: relevantCount / k,
    mrr: firstRelRank !== null ? 1 / firstRelRank : 0,
    ndcgAtK: idealDcg > 0 ? actualDcg / idealDcg : 0,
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
  clipMetrics: LiveMetrics
): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  const qrelsEntry = getQrelsForQuery(query);

  if (qrelsEntry) {
    const bm25Ir = computeQrelsIrMetrics(bm25Response, qrelsEntry);
    const clipIr = computeQrelsIrMetrics(clipResponse, qrelsEntry);
    const kLabel = Math.max(
      bm25Response?.results.length ?? 0,
      clipResponse?.results.length ?? 0
    );
    const kSuffix = kLabel > 0 ? `@${kLabel}` : "@K";

    rows.push(
      {
        label: `nDCG${kSuffix} (qrels)`,
        bm25Text: formatScore(bm25Ir.ndcgAtK),
        clipText: formatScore(clipIr.ndcgAtK),
        winner: compareMetric(bm25Ir.ndcgAtK, clipIr.ndcgAtK, true),
      },
      {
        label: "MRR (qrels)",
        bm25Text: formatScore(bm25Ir.mrr),
        clipText: formatScore(clipIr.mrr),
        winner: compareMetric(bm25Ir.mrr, clipIr.mrr, true),
      },
      {
        label: `Precision${kSuffix} (qrels)`,
        bm25Text: formatScore(bm25Ir.precisionAtK),
        clipText: formatScore(clipIr.precisionAtK),
        winner: compareMetric(bm25Ir.precisionAtK, clipIr.precisionAtK, true),
      },
      {
        label: "Hasil Relevan (grade ≥ 1)",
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
