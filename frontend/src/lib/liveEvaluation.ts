import type { SearchResponse } from "../features/search/types";

export interface LiveMetrics {
  total: number;
  latencyMs: number | null;
  topScore: number | null;
  avgScore: number | null;
  minScore: number | null;
  topTitle: string | null;
}

export type ComparisonWinner = "bm25" | "clip" | "tie" | null;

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
  bm25Response: SearchResponse | null,
  clipResponse: SearchResponse | null,
  bm25Metrics: LiveMetrics,
  clipMetrics: LiveMetrics
): ComparisonRow[] {
  return [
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
  ];
}
