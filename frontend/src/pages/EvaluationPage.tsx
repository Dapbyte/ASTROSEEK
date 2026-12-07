import { motion } from "framer-motion";
import { EVALUATION_SUMMARY } from "../data/evaluationSummary";

export function EvaluationPage() {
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
          Hasil uji {EVALUATION_SUMMARY.corpus.queriesCount} kueri pada{" "}
          {EVALUATION_SUMMARY.corpus.documents.toLocaleString("id-ID")} citra arsip ESO.
        </p>
      </div>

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
          Skor mentah BM25 dan CLIP tidak dibandingkan langsung; evaluasi memakai himpunan qrels pooling yang sama.
        </p>
      </section>
    </motion.div>
  );
}
