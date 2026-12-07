export const EVALUATION_SUMMARY = {
  corpus: {
    documents: 8149,
    queriesCount: 25,
    pooledQrelsCount: 464,
    combinedRssMb: 680.6,
    thumbSaving: "18,8x lebih hemat (thumbnail 320px)",
  },
  methods: [
    {
      key: "bm25" as const,
      name: "BM25",
      approach: "Leksikal",
      ndcg10: 0.8724,
      mrr: 1.0,
      p10: 0.936,
      latencyMs: 0.75,
      indexSize: "4,39 MB",
      summary: "Akurat untuk nama katalog, lokasi observatorium, dan istilah eksak.",
    },
    {
      key: "clip" as const,
      name: "CLIP + FAISS",
      approach: "Semantik",
      ndcg10: 0.5916,
      mrr: 0.7624,
      p10: 0.704,
      latencyMs: 24.69,
      indexSize: "15,92 MB",
      summary: "Unggul menangkap konsep visual serta morfologi gambar seperti nebula dan debu kosmik.",
    },
  ],
  highlights: [
    "CLIP unggul pada kueri visual seperti dark nebula dust clouds (1,0000 vs 0,7600) dan emission nebula (0,9306 vs 0,6744).",
    "BM25 unggul pada entitas bernama seperti Messier 87 black hole (0,8263 vs 0,0000) dan La Silla Observatory (0,9432 vs 0,4151).",
  ],
};
