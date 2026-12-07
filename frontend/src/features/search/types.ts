export type SearchMethod = "bm25" | "clip";
export type SearchMode = SearchMethod | "both";

export interface SearchRequest {
  query: string;
  method: SearchMethod;
  top_k: number;
}

export interface SearchResult {
  rank: number;
  image_id: string;
  score: number;
  method: SearchMethod;
  title: string | null;
  description: string | null;
  object_name: string | null;
  category: string | null;
  distance: string | null;
  release_date: string | null;
  image_key: string | null;
  local_image_url: string | null;
  source_image_url: string | null;
  source_url: string | null;
  image_credit: string;
  license_information: string | null;
  license_url: string | null;
  has_image: boolean;
}

export interface SearchResponse {
  query: string;
  method: SearchMethod;
  top_k: number;
  total: number;
  latency_ms: number;
  results: SearchResult[];
  isRecordedDemo?: boolean;
}

export interface HealthResponse {
  status: "ok";
  service: string;
  bm25_ready: boolean;
  clip_ready: boolean;
  corpus_version: string | null;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
}

export interface ApiErrorPayload {
  detail?: ApiErrorDetail | string;
}
