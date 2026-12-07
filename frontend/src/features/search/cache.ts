import { getApiBaseUrl } from "./api";
import type { SearchMethod, SearchMode, SearchResponse } from "./types";

const SEARCH_SESSION_KEY = "astroseek_search_session_v1";
const RESULT_CACHE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 30;

interface CacheEntry {
  response: SearchResponse;
  cachedAt: number;
}

export interface CachedSearchSession {
  apiBaseUrl: string;
  query: string;
  activeQuery: string;
  mode: SearchMode;
  topK: number;
  hasActiveView: boolean;
  bm25Data: SearchResponse | null;
  clipData: SearchResponse | null;
  savedAt: number;
}

const resultCache = new Map<string, CacheEntry>();

function makeCacheKey(method: SearchMethod, query: string, topK: number): string {
  return `${getApiBaseUrl()}::${method}::${query.trim().toLowerCase()}::${topK}`;
}

function isValidMode(mode: unknown): mode is SearchMode {
  return mode === "bm25" || mode === "clip" || mode === "both";
}

export function getCachedSearch(
  method: SearchMethod,
  query: string,
  topK: number
): SearchResponse | null {
  const key = makeCacheKey(method, query, topK);
  const entry = resultCache.get(key);
  if (!entry) return null;

  if (Date.now() - entry.cachedAt > RESULT_CACHE_TTL_MS) {
    resultCache.delete(key);
    return null;
  }

  // Refresh LRU order on hit
  resultCache.delete(key);
  resultCache.set(key, entry);
  return entry.response;
}

export function setCachedSearch(
  method: SearchMethod,
  query: string,
  topK: number,
  response: SearchResponse
): void {
  if (response.isRecordedDemo) return;
  const key = makeCacheKey(method, query, topK);
  if (resultCache.has(key)) {
    resultCache.delete(key);
  }
  resultCache.set(key, { response, cachedAt: Date.now() });

  while (resultCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = resultCache.keys().next().value;
    if (oldestKey === undefined) break;
    resultCache.delete(oldestKey);
  }
}

export function clearSearchCache(): void {
  resultCache.clear();
}

export function loadSearchSession(): CachedSearchSession | null {
  try {
    const raw = window.sessionStorage.getItem(SEARCH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSearchSession> | null;
    if (!parsed || typeof parsed !== "object") return null;

    if (
      parsed.apiBaseUrl !== getApiBaseUrl() ||
      !isValidMode(parsed.mode) ||
      typeof parsed.topK !== "number" ||
      !Number.isFinite(parsed.topK) ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > SESSION_TTL_MS
    ) {
      return null;
    }

    const activeQuery = typeof parsed.activeQuery === "string" ? parsed.activeQuery : "";
    const query = typeof parsed.query === "string" ? parsed.query : activeQuery;
    const hasActiveView = Boolean(parsed.hasActiveView);
    const bm25Data = parsed.bm25Data ?? null;
    const clipData = parsed.clipData ?? null;

    if (activeQuery.trim()) {
      if (bm25Data && !bm25Data.isRecordedDemo && bm25Data.method === "bm25") {
        setCachedSearch("bm25", activeQuery, parsed.topK, bm25Data);
      }
      if (clipData && !clipData.isRecordedDemo && clipData.method === "clip") {
        setCachedSearch("clip", activeQuery, parsed.topK, clipData);
      }
    }

    return {
      apiBaseUrl: parsed.apiBaseUrl,
      query,
      activeQuery,
      mode: parsed.mode,
      topK: parsed.topK,
      hasActiveView,
      bm25Data,
      clipData,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function saveSearchSession(
  session: Omit<CachedSearchSession, "apiBaseUrl" | "savedAt">
): void {
  try {
    if (!session.hasActiveView) {
      window.sessionStorage.removeItem(SEARCH_SESSION_KEY);
      return;
    }
    const payload: CachedSearchSession = {
      ...session,
      apiBaseUrl: getApiBaseUrl(),
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(SEARCH_SESSION_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors in restricted environments
  }
}

export function clearSearchSession(): void {
  try {
    window.sessionStorage.removeItem(SEARCH_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}
