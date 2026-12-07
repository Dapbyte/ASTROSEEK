import rawDemoData from "./recordedDemo.json";
import type { SearchMethod, SearchResponse } from "../features/search/types";

type DualMethodEntry = Record<SearchMethod, SearchResponse>;
const DEMO_MAP = rawDemoData as unknown as Record<string, DualMethodEntry>;

export const RECORDED_DEMO_QUERIES = Object.keys(DEMO_MAP);

export function hasRecordedDemoQuery(query: string): boolean {
  const normalized = query.trim().toLowerCase();
  return RECORDED_DEMO_QUERIES.some((k) => k.toLowerCase() === normalized);
}

export function getRecordedDemoResponse(
  query: string,
  method: SearchMethod = "bm25",
  topK = 10
): SearchResponse {
  const normalized = query.trim().toLowerCase();
  const matchedKey =
    RECORDED_DEMO_QUERIES.find((k) => k.toLowerCase() === normalized) ??
    RECORDED_DEMO_QUERIES[0];
  const entry = DEMO_MAP[matchedKey];
  const base = entry[method] ?? entry.bm25;
  const sliced = base.results.slice(0, Math.max(1, topK));
  return {
    ...base,
    top_k: topK,
    total: sliced.length,
    results: sliced,
    isRecordedDemo: true,
  };
}
