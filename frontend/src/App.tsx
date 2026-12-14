import { MotionConfig } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import type { MethodPanelState } from "./components/results/ComparisonView";
import { SearchComposer } from "./components/search/SearchComposer";
import { getRecordedDemoResponse, hasRecordedDemoQuery } from "./data/recordedDemo";
import { ApiClientError, searchImages } from "./features/search/api";
import {
  clearSearchSession,
  getCachedSearch,
  loadSearchSession,
  saveSearchSession,
  setCachedSearch,
} from "./features/search/cache";
import { useHealthQuery } from "./features/search/hooks";
import type { SearchMethod, SearchMode } from "./features/search/types";
import {
  normalizeQueryKey,
  type QueryJudgments,
  type RelevanceVote,
} from "./lib/liveEvaluation";
import { AboutPage } from "./pages/AboutPage";
import { EvaluationPage } from "./pages/EvaluationPage";
import { SearchPage } from "./pages/SearchPage";

const RECENT_KEY = "astroseek_recent_searches";
const JUDGMENTS_KEY = "astroseek_live_judgments_v1";

function loadJudgmentsByQuery(): Record<string, QueryJudgments> {
  try {
    const raw = window.sessionStorage.getItem(JUDGMENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

const EMPTY_PANEL: MethodPanelState = {
  data: null,
  isLoading: false,
  error: null,
};

function loadRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function mapError(err: unknown): { code: string; message: string } {
  if (err instanceof ApiClientError) {
    return { code: err.code, message: err.message };
  }
  return {
    code: "API_UNAVAILABLE",
    message: "Server backend lokal sedang tidak dapat dijangkau.",
  };
}

function AstroSeekAppContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const healthQuery = useHealthQuery();
  const isOffline = healthQuery.isError;

  const [initialSession] = useState(() => loadSearchSession());
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches);
  const [query, setQuery] = useState(() => initialSession?.query ?? "");
  const [activeQuery, setActiveQuery] = useState(() => initialSession?.activeQuery ?? "");
  const [mode, setMode] = useState<SearchMode>(() => initialSession?.mode ?? "bm25");
  const [topK, setTopK] = useState(() => initialSession?.topK ?? 10);
  const [bm25Panel, setBm25Panel] = useState<MethodPanelState>(() =>
    initialSession?.bm25Data
      ? { data: initialSession.bm25Data, isLoading: false, error: null }
      : EMPTY_PANEL
  );
  const [clipPanel, setClipPanel] = useState<MethodPanelState>(() =>
    initialSession?.clipData
      ? { data: initialSession.clipData, isLoading: false, error: null }
      : EMPTY_PANEL
  );
  const [validationError, setValidationError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [hasActiveView, setHasActiveView] = useState(
    () => initialSession?.hasActiveView ?? false
  );
  const [judgmentsByQuery, setJudgmentsByQuery] = useState<
    Record<string, QueryJudgments>
  >(() => loadJudgmentsByQuery());

  const requestSeqRef = useRef(0);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        JUDGMENTS_KEY,
        JSON.stringify(judgmentsByQuery)
      );
    } catch {
      // ignore storage errors
    }
  }, [judgmentsByQuery]);

  const activeQueryKey = normalizeQueryKey(activeQuery);
  const activeJudgments: QueryJudgments = activeQueryKey
    ? judgmentsByQuery[activeQueryKey] ?? {}
    : {};

  const handleVoteRelevance = useCallback(
    (imageId: string, vote: RelevanceVote) => {
      const qKey = normalizeQueryKey(activeQuery);
      if (!qKey) return;
      setJudgmentsByQuery((prev) => {
        const current = { ...(prev[qKey] ?? {}) };
        if (current[imageId] === vote) {
          delete current[imageId];
        } else {
          current[imageId] = vote;
        }
        return { ...prev, [qKey]: current };
      });
    },
    [activeQuery]
  );

  const handleClearJudgments = useCallback(() => {
    const qKey = normalizeQueryKey(activeQuery);
    if (!qKey) return;
    setJudgmentsByQuery((prev) => {
      if (!(qKey in prev)) return prev;
      const next = { ...prev };
      delete next[qKey];
      return next;
    });
  }, [activeQuery]);

  useEffect(() => {
    saveSearchSession({
      query,
      activeQuery,
      mode,
      topK,
      hasActiveView,
      bm25Data: bm25Panel.data,
      clipData: clipPanel.data,
    });
  }, [activeQuery, bm25Panel.data, clipPanel.data, hasActiveView, mode, query, topK]);

  const saveRecent = useCallback((cleanedQuery: string) => {
    setRecentSearches((prev) => {
      const next = [
        cleanedQuery,
        ...prev.filter((q) => q.toLowerCase() !== cleanedQuery.toLowerCase()),
      ].slice(0, 8);
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleResetSearch = useCallback(() => {
    requestSeqRef.current += 1;
    clearSearchSession();
    try {
      window.sessionStorage.removeItem(JUDGMENTS_KEY);
    } catch {
      // ignore storage errors
    }
    setJudgmentsByQuery({});
    setQuery("");
    setActiveQuery("");
    setBm25Panel(EMPTY_PANEL);
    setClipPanel(EMPTY_PANEL);
    setValidationError(null);
    setHasActiveView(false);
    navigate("/");
  }, [navigate]);

  const handleActivateDemo = useCallback(
    (demoQuery?: string, targetMode = mode, targetTopK = topK) => {
      requestSeqRef.current += 1;
      const resolvedQuery = (demoQuery ?? query).trim() || "spiral galaxy";
      setQuery(resolvedQuery);
      setActiveQuery(resolvedQuery);
      setMode(targetMode);
      setTopK(targetTopK);
      setValidationError(null);
      setHasActiveView(true);

      if (targetMode === "bm25") {
        setBm25Panel({
          data: getRecordedDemoResponse(resolvedQuery, "bm25", targetTopK),
          isLoading: false,
          error: null,
        });
        setClipPanel(EMPTY_PANEL);
      } else if (targetMode === "clip") {
        setBm25Panel(EMPTY_PANEL);
        setClipPanel({
          data: getRecordedDemoResponse(resolvedQuery, "clip", targetTopK),
          isLoading: false,
          error: null,
        });
      } else {
        setBm25Panel({
          data: getRecordedDemoResponse(resolvedQuery, "bm25", targetTopK),
          isLoading: false,
          error: null,
        });
        setClipPanel({
          data: getRecordedDemoResponse(resolvedQuery, "clip", targetTopK),
          isLoading: false,
          error: null,
        });
      }
    },
    [mode, query, topK]
  );

  const handleSubmitSearch = useCallback(
    (targetQuery?: string, targetMode = mode, targetTopK = topK) => {
      const trimmed = (targetQuery ?? query).trim();
      if (!trimmed) {
        setValidationError({
          code: "VALIDATION_ERROR",
          message: "Masukkan kata kunci pencarian astronomi yang tidak kosong.",
        });
        setHasActiveView(true);
        return;
      }

      if (
        isOffline &&
        (bm25Panel.data?.isRecordedDemo ||
          clipPanel.data?.isRecordedDemo ||
          hasRecordedDemoQuery(trimmed))
      ) {
        handleActivateDemo(trimmed, targetMode, targetTopK);
        return;
      }

      const seq = ++requestSeqRef.current;
      setValidationError(null);
      setQuery(trimmed);
      setActiveQuery(trimmed);
      setHasActiveView(true);

      const dispatchMethod = (
        method: SearchMethod,
        setter: React.Dispatch<React.SetStateAction<MethodPanelState>>
      ) => {
        const cached = getCachedSearch(method, trimmed, targetTopK);
        if (cached) {
          saveRecent(trimmed);
          setter({ data: cached, isLoading: false, error: null });
          return;
        }

        setter({ data: null, isLoading: true, error: null });
        searchImages({ query: trimmed, method, top_k: targetTopK })
          .then((resp) => {
            setCachedSearch(method, trimmed, targetTopK, resp);
            if (seq !== requestSeqRef.current) return;
            saveRecent(trimmed);
            setter({ data: resp, isLoading: false, error: null });
          })
          .catch((err) => {
            if (seq !== requestSeqRef.current) return;
            setter({ data: null, isLoading: false, error: mapError(err) });
          });
      };

      if (targetMode === "bm25") {
        setClipPanel(EMPTY_PANEL);
        dispatchMethod("bm25", setBm25Panel);
      } else if (targetMode === "clip") {
        setBm25Panel(EMPTY_PANEL);
        dispatchMethod("clip", setClipPanel);
      } else {
        dispatchMethod("bm25", setBm25Panel);
        dispatchMethod("clip", setClipPanel);
      }
    },
    [
      bm25Panel.data?.isRecordedDemo,
      clipPanel.data?.isRecordedDemo,
      handleActivateDemo,
      isOffline,
      mode,
      query,
      saveRecent,
      topK,
    ]
  );

  const isAnyLoading = bm25Panel.isLoading || clipPanel.isLoading;
  const showHeaderSearch = location.pathname === "/" && hasActiveView;

  return (
    <AppShell
      health={healthQuery.data}
      isOffline={isOffline}
      onResetSearch={handleResetSearch}
      headerSearchSlot={
        showHeaderSearch ? (
          <SearchComposer
            variant="header"
            query={query}
            onQueryChange={setQuery}
            mode={mode}
            onModeChange={setMode}
            topK={topK}
            onTopKChange={setTopK}
            onSubmit={() => handleSubmitSearch()}
            isLoading={isAnyLoading}
          />
        ) : undefined
      }
    >
      <Routes>
        <Route
          path="/"
          element={
            <SearchPage
              query={query}
              onQueryChange={setQuery}
              activeQuery={activeQuery}
              mode={mode}
              onModeChange={setMode}
              topK={topK}
              onTopKChange={setTopK}
              isOffline={isOffline}
              recentSearches={recentSearches}
              bm25Panel={bm25Panel}
              clipPanel={clipPanel}
              validationError={validationError}
              hasActiveView={hasActiveView}
              onSubmitSearch={handleSubmitSearch}
              onActivateDemo={handleActivateDemo}
              judgments={activeJudgments}
              onVoteRelevance={handleVoteRelevance}
              onClearJudgments={handleClearJudgments}
            />
          }
        />
        <Route
          path="/evaluation"
          element={
            <EvaluationPage
              activeQuery={activeQuery}
              bm25Response={bm25Panel.data}
              clipResponse={clipPanel.data}
              isLoading={isAnyLoading}
              judgments={activeJudgments}
              onClearJudgments={handleClearJudgments}
              onRunComparison={(q) => {
                setMode("both");
                handleSubmitSearch(q, "both", topK);
              }}
            />
          }
        />
        <Route path="/about" element={<AboutPage />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AstroSeekAppContent />
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
