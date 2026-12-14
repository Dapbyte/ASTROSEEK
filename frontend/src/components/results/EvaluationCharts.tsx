import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EVALUATION_SUMMARY } from "../../data/evaluationSummary";

const BM25_COLOR = "#8B9CFF";
const CLIP_COLOR = "#34D399";
const GRID_COLOR = "#262B36";
const AXIS_COLOR = "#9CA3AF";

const TOOLTIP_STYLE = {
  backgroundColor: "#191B20",
  border: "1px solid #303540",
  borderRadius: "12px",
  fontSize: "12px",
  color: "#E8EAF0",
};

const perQueryChartData = EVALUATION_SUMMARY.perQueryNdcg10.map((item) => ({
  ...item,
  shortLabel:
    item.query.length > 26
      ? `${item.queryId} · ${item.query.slice(0, 24)}…`
      : `${item.queryId} · ${item.query}`,
}));

export function EvaluationCharts() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Chart 1: Overall Effectiveness Metrics */}
        <section className="rounded-2xl border border-[#303540] bg-[#14171F] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#E8EAF0]">
              Efektivitas Retrieval (25 Kueri)
            </h2>
            <p className="mt-0.5 text-xs text-[#737987]">
              Skor rata-rata nDCG@5, nDCG@10, MRR, MAP, dan P@10 pada 464 qrels.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={EVALUATION_SUMMARY.effectivenessChart}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                barGap={4}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={GRID_COLOR}
                  vertical={false}
                />
                <XAxis
                  dataKey="metric"
                  tick={{ fill: "#E8EAF0", fontSize: 11 }}
                  axisLine={{ stroke: GRID_COLOR }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 1]}
                  tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                  axisLine={{ stroke: GRID_COLOR }}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(139, 156, 255, 0.08)" }}
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value) => Number(value ?? 0).toFixed(4)}
                />
                <Legend
                  wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                />
                <Bar
                  dataKey="bm25"
                  name="BM25 (Leksikal)"
                  fill={BM25_COLOR}
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="clip"
                  name="CLIP + FAISS (Semantik)"
                  fill={CLIP_COLOR}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 2: Latency Comparison */}
        <section className="rounded-2xl border border-[#303540] bg-[#14171F] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#E8EAF0]">
              Perbandingan Latensi Kueri (ms)
            </h2>
            <p className="mt-0.5 text-xs text-[#737987]">
              Mean, Median, dan P95 dalam milidetik (semakin rendah semakin cepat).
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={EVALUATION_SUMMARY.latencyChart}
                margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
                barGap={6}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={GRID_COLOR}
                  vertical={false}
                />
                <XAxis
                  dataKey="stat"
                  tick={{ fill: "#E8EAF0", fontSize: 11 }}
                  axisLine={{ stroke: GRID_COLOR }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                  axisLine={{ stroke: GRID_COLOR }}
                  tickLine={false}
                  unit=" ms"
                />
                <Tooltip
                  cursor={{ fill: "rgba(139, 156, 255, 0.08)" }}
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value) => `${Number(value ?? 0).toFixed(2)} ms`}
                />
                <Legend
                  wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                />
                <Bar
                  dataKey="bm25"
                  name="BM25"
                  fill={BM25_COLOR}
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="clip"
                  name="CLIP + FAISS"
                  fill={CLIP_COLOR}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Chart 3: Per-Query nDCG@10 Horizontal Bar Chart */}
      <section className="rounded-2xl border border-[#303540] bg-[#14171F] p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-[#E8EAF0]">
            Perbandingan nDCG@10 per Kueri Uji (Q001–Q025)
          </h2>
          <p className="mt-0.5 text-xs text-[#737987]">
            Diurutkan dari keunggulan CLIP di bagian atas hingga keunggulan BM25 di bagian bawah. Arahkan kursor untuk melihat detail skor.
          </p>
        </div>
        <div className="h-[760px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={perQueryChartData}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
              barGap={2}
              barCategoryGap="20%"
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={GRID_COLOR}
                horizontal={false}
              />
              <XAxis
                type="number"
                domain={[0, 1]}
                tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                axisLine={{ stroke: GRID_COLOR }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="shortLabel"
                width={210}
                tick={{ fill: "#E8EAF0", fontSize: 11 }}
                axisLine={{ stroke: GRID_COLOR }}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "rgba(139, 156, 255, 0.08)" }}
                contentStyle={TOOLTIP_STYLE}
                labelFormatter={(_, payload) => {
                  const row = payload?.[0]?.payload as
                    | { queryId: string; query: string }
                    | undefined;
                  return row ? `${row.queryId}: ${row.query}` : "";
                }}
                formatter={(value) => Number(value ?? 0).toFixed(4)}
              />
              <Legend
                wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
              />
              <Bar
                dataKey="bm25"
                name="BM25 (Leksikal)"
                fill={BM25_COLOR}
                radius={[0, 4, 4, 0]}
              />
              <Bar
                dataKey="clip"
                name="CLIP + FAISS (Semantik)"
                fill={CLIP_COLOR}
                radius={[0, 4, 4, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
