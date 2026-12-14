import { Loader2, RotateCcw, Search } from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { EvaluationCharts } from "../components/results/EvaluationCharts";
import { EVALUATION_SUMMARY } from "../data/evaluationSummary";
import { RECORDED_DEMO_QUERIES } from "../data/recordedDemo";
import type { SearchResponse } from "../features/search/types";
import {
  buildComparisonRows,
  computeLiveMetrics,
  computeOverlapStats,
  type ComparisonWinner,
  type QueryJudgments,
} from "../lib/liveEvaluation";

interface EvaluationPageProps {
  activeQuery?: string;
  bm25Response?: SearchResponse | null;
  clipResponse?: SearchResponse | null;
  isLoading?: boolean;
  onRunComparison?: (query: string) => void;
  judgments?: QueryJudgments;
  onClearJudgments?: () => void;
}

function WinnerBadge({ winner }: { winner: ComparisonWinner }) {
  if (winner === "bm25") {
    return (
      <span className="inline-flex rounded-md bg-[#8B9CFF]/15 px-2 py-0.5 text-[11px] font-medium text-[#8B9CFF]">
        BM25
      </span>
    );
  }
  if (winner === "clip") {
    return (
      <span className="inline-flex rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
        CLIP
      </span>
    );
  }
  if (winner === "tie") {
    return (
      <span className="inline-flex rounded-md bg-[#272B33] px-2 py-0.5 text-[11px] font-medium text-[#A1A6B3]">
        Seri
      </span>
    );
  }
  if (winner === "incomparable") {
    return <span className="text-[10px] text-[#737987]">Skala beda</span>;
  }
  return <span className="text-[#737987]">—</span>;
}

export function EvaluationPage({
  activeQuery = "",
  bm25Response = null,
  clipResponse = null,
  isLoading = false,
  onRunComparison,
  judgments = {},
  onClearJudgments,
}: EvaluationPageProps) {
  const [inputQuery, setInputQuery] = useState(activeQuery);

  useEffect(() => {
    if (activeQuery) {
      setInputQuery(activeQuery);
    }
  }, [activeQuery]);

  const bm25Metrics = useMemo(
    () => computeLiveMetrics(bm25Response),
    [bm25Response]
  );
  const clipMetrics = useMemo(
    () => computeLiveMetrics(clipResponse),
    [clipResponse]
  );
  const overlapStats = useMemo(
    () => computeOverlapStats(bm25Response, clipResponse),
    [bm25Response, clipResponse]
  );
  const comparisonRows = useMemo(
    () =>
      buildComparisonRows(
        activeQuery,
        bm25Response,
        clipResponse,
        bm25Metrics,
        clipMetrics,
        judgments
      ),
    [activeQuery, bm25Metrics, clipMetrics, bm25Response, clipResponse, judgments]
  );
  const judgedTotal = Object.keys(judgments).length;

  const hasLiveResults = Boolean(bm25Response || clipResponse);
  const needsBothRun = Boolean(
    activeQuery && (!bm25Response || !clipResponse) && !isLoading
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputQuery.trim();
    if (!cleaned || !onRunComparison) return;
    onRunComparison(cleaned);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8 sm:px-6"
    >
      <div>
        <h1 className="text-2xl font-semibold text-[#E8EAF0]">Evaluasi Metode</h1>
        <p className="mt-1 text-sm text-[#A1A6B3]">
          Perbandingan langsung hasil kueri aktif serta ringkasan uji{" "}
          {EVALUATION_SUMMARY.corpus.queriesCount} kueri pada{" "}
          {EVALUATION_SUMMARY.corpus.documents.toLocaleString("id-ID")} citra arsip ESO.
        </p>
      </div>

      {/* Bagian Dinamis: Perbandingan Langsung Kueri Aktif */}
      <section className="rounded-2xl border border-[#303540] bg-[#14171F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#E8EAF0]">
              Perbandingan Langsung Kueri Aktif
            </h2>
            <p className="mt-0.5 text-xs text-[#737987]">
              Skor mentah dan latensi BM25 vs CLIP dihitung dinamis dari pencarian yang sedang berjalan.
            </p>
          </div>
          {needsBothRun && onRunComparison && (
            <button
              type="button"
              onClick={() => onRunComparison(activeQuery)}
              className="rounded-xl border border-[#8B9CFF]/50 bg-[#8B9CFF]/15 px-3 py-1.5 text-xs font-medium text-[#C7D5FE] transition-colors hover:bg-[#8B9CFF]/25"
            >
              Jalankan BM25 & CLIP untuk "{activeQuery}"
            </button>
          )}
        </div>

        {onRunComparison && (
          <div className="space-y-2.5">
            <form onSubmit={handleSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737987]" />
                <input
                  type="text"
                  value={inputQuery}
                  onChange={(e) => setInputQuery(e.target.value)}
                  placeholder="Uji perbandingan kueri langsung (misal: spiral galaxy, dark nebula)..."
                  aria-label="Kueri perbandingan langsung"
                  className="w-full rounded-xl border border-[#303540] bg-[#0B0D12] py-2 pl-9 pr-3 text-xs text-[#E8EAF0] placeholder-[#737987] focus:border-[#8B9CFF] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading || !inputQuery.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B9CFF] px-4 py-2 text-xs font-semibold text-[#0B0D12] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Bandingkan</span>
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {RECORDED_DEMO_QUERIES.slice(0, 5).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setInputQuery(chip);
                    onRunComparison(chip);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                    activeQuery.toLowerCase() === chip.toLowerCase()
                      ? "border-[#8B9CFF] bg-[#8B9CFF]/15 text-[#C7D5FE]"
                      : "border-[#303540] bg-[#191B20] text-[#A1A6B3] hover:border-[#8B9CFF]/60 hover:text-[#E8EAF0]"
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        {hasLiveResults ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#303540] bg-[#0B0D12]/60 px-3.5 py-2.5 text-xs text-[#A1A6B3]">
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  Kueri aktif:{" "}
                  <strong className="text-[#E8EAF0]">"{activeQuery}"</strong>
                </span>
                {judgedTotal > 0 && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                    {judgedTotal} dinilai live
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  Sama:{" "}
                  <strong className="text-[#C7D5FE]">
                    {overlapStats.overlap} ({overlapStats.overlapPct}%)
                  </strong>{" "}
                  · Unik BM25:{" "}
                  <strong className="text-[#E8EAF0]">{overlapStats.uniqueBm25}</strong>{" "}
                  · Unik CLIP:{" "}
                  <strong className="text-emerald-300">
                    {overlapStats.uniqueClip}
                  </strong>
                </span>
                {judgedTotal > 0 && onClearJudgments && (
                  <button
                    type="button"
                    onClick={onClearJudgments}
                    className="inline-flex items-center gap-1 rounded-md border border-[#303540] px-2 py-0.5 text-[11px] text-[#A1A6B3] transition-colors hover:border-rose-500/50 hover:text-rose-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset penilaian</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#303540] text-[#737987]">
                  <tr>
                    <th className="pb-2.5 pr-4">Metrik</th>
                    <th className="pb-2.5 pr-4 text-right text-[#8B9CFF]">BM25</th>
                    <th className="pb-2.5 pr-4 text-right text-emerald-300">CLIP</th>
                    <th className="pb-2.5 text-right">Unggul</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303540]/70 text-[#E8EAF0]">
                  {comparisonRows.map((row) => (
                    <tr key={row.label}>
                      <td className="py-2.5 pr-4 text-[#A1A6B3]">{row.label}</td>
                      <td
                        className={`py-2.5 pr-4 text-right font-mono ${
                          row.winner === "bm25"
                            ? "font-semibold text-[#C7D5FE]"
                            : "text-[#E8EAF0]"
                        }`}
                      >
                        {row.bm25Text}
                      </td>
                      <td
                        className={`py-2.5 pr-4 text-right font-mono ${
                          row.winner === "clip"
                            ? "font-semibold text-emerald-300"
                            : "text-[#E8EAF0]"
                        }`}
                      >
                        {row.clipText}
                      </td>
                      <td className="py-2.5 text-right">
                        <WinnerBadge winner={row.winner} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-[#303540] bg-[#0B0D12]/40 px-4 py-3 text-xs text-[#737987]">
            Belum ada pencarian aktif. Pilih salah satu contoh kueri di atas atau ketik kueri untuk membandingkan skor mentah BM25 dan CLIP secara langsung.
          </p>
        )}
      </section>

      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#303540] bg-[#14171F] p-4">
          <p className="text-xs text-[#737987]">Korpus</p>
          <p className="mt-1 text-xl font-semibold text-[#E8EAF0]">
            {EVALUATION_SUMMARY.corpus.documents.toLocaleString("id-ID")} citra
          </p>
        </div>
        <div className="rounded-2xl border border-[#303540] bg-[#14171F] p-4">
          <p className="text-xs text-[#737987]">Kueri Uji</p>
          <p className="mt-1 text-xl font-semibold text-[#E8EAF0]">
            {EVALUATION_SUMMARY.corpus.queriesCount} kueri ({EVALUATION_SUMMARY.corpus.pooledQrelsCount} qrels)
          </p>
        </div>
        <div className="rounded-2xl border border-[#303540] bg-[#14171F] p-4">
          <p className="text-xs text-[#737987]">RAM Server</p>
          <p className="mt-1 text-xl font-semibold text-[#8B9CFF]">
            {EVALUATION_SUMMARY.corpus.combinedRssMb} MB
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-[#303540] bg-[#14171F] p-5">
        <h2 className="mb-3 text-sm font-semibold text-[#E8EAF0]">
          Ringkasan Benchmark Korpus (25 Kueri ESO)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#303540] text-[#737987]">
              <tr>
                <th className="pb-2.5 pr-4">Metode</th>
                <th className="pb-2.5 pr-4">nDCG@10</th>
                <th className="pb-2.5 pr-4">MRR</th>
                <th className="pb-2.5 pr-4">P@10</th>
                <th className="pb-2.5 pr-4">Latensi</th>
                <th className="pb-2.5">Ukuran Indeks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#303540] text-[#A1A6B3]">
              {EVALUATION_SUMMARY.methods.map((row) => (
                <tr key={row.key}>
                  <td className="py-3 pr-4 font-semibold text-[#E8EAF0]">{row.name}</td>
                  <td className="py-3 pr-4 font-mono text-[#C7D5FE]">
                    {row.ndcg10.toFixed(4)}
                  </td>
                  <td className="py-3 pr-4 font-mono">{row.mrr.toFixed(4)}</td>
                  <td className="py-3 pr-4 font-mono">{row.p10.toFixed(4)}</td>
                  <td className="py-3 pr-4 font-mono">{row.latencyMs} ms</td>
                  <td className="py-3 font-mono">{row.indexSize}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-[#A1A6B3]">
          {EVALUATION_SUMMARY.highlights.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-[#737987]">
          Benchmark di atas memakai himpunan qrels pooling yang sama; untuk perbandingan skor mentah BM25 dan CLIP secara langsung, gunakan panel dinamis di atas.
        </p>
      </section>

      <EvaluationCharts />
    </motion.div>
  );
}
