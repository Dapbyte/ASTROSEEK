import { isAllowedTunnelBaseUrl } from "../../lib/utils";
import type {
  ApiErrorPayload,
  HealthResponse,
  SearchRequest,
  SearchResponse,
} from "./types";

const TUNNEL_STORAGE_KEY = "astroseek_tunnel_origin";
const HEALTH_TIMEOUT_MS = 4000;
const SEARCH_TIMEOUT_MS = 40000;

export class ApiClientError extends Error {
  status: number | null;
  code: string;

  constructor(code: string, message: string, status: number | null = null) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function getDefaultApiBaseUrl(): string {
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  return envUrl ? envUrl.replace(/\/+$/, "") : "http://127.0.0.1:8000/api";
}

function getDefaultAssetBaseUrl(apiBaseUrl: string): string {
  const envAsset = (import.meta.env.VITE_ASSET_BASE_URL as string | undefined)?.trim();
  if (envAsset) return envAsset.replace(/\/+$/, "");
  return apiBaseUrl.replace(/\/api\/?$/, "");
}

export function getRuntimeTunnelOrigin(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const qp = params.get("tunnel")?.trim();
    if (qp && isAllowedTunnelBaseUrl(qp)) {
      const clean = qp.replace(/\/+$/, "");
      window.localStorage.setItem(TUNNEL_STORAGE_KEY, clean);
      return clean;
    }
    const stored = window.localStorage.getItem(TUNNEL_STORAGE_KEY)?.trim();
    if (stored && isAllowedTunnelBaseUrl(stored)) {
      return stored;
    }
  } catch {
    // ignore storage errors in restricted environments
  }
  return null;
}

export function setRuntimeTunnelOrigin(origin: string | null): void {
  try {
    if (!origin) {
      window.localStorage.removeItem(TUNNEL_STORAGE_KEY);
      return;
    }
    const clean = origin.trim().replace(/\/+$/, "");
    if (!isAllowedTunnelBaseUrl(clean)) {
      throw new Error("Origin harus diawali https://*.trycloudflare.com atau http://localhost.");
    }
    window.localStorage.setItem(TUNNEL_STORAGE_KEY, clean);
  } catch (err) {
    if (err instanceof Error) throw err;
  }
}

export function getApiBaseUrl(): string {
  const override = getRuntimeTunnelOrigin();
  if (override) return `${override}/api`;
  return getDefaultApiBaseUrl();
}

export function getAssetBaseUrl(): string {
  const override = getRuntimeTunnelOrigin();
  if (override) return override;
  return getDefaultAssetBaseUrl(getDefaultApiBaseUrl());
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiClientError("API_UNAVAILABLE", "Server backend tidak merespons tepat waktu.");
    }
    throw new ApiClientError("API_UNAVAILABLE", "Server backend lokal sedang offline.");
  } finally {
    window.clearTimeout(timer);
  }
}

async function parseErrorResponse(resp: Response): Promise<never> {
  let code = `HTTP_${resp.status}`;
  let message = `Permintaan gagal dengan status HTTP ${resp.status}.`;
  try {
    const json = (await resp.json()) as ApiErrorPayload;
    if (json?.detail && typeof json.detail === "object") {
      code = json.detail.code || code;
      message = json.detail.message || message;
    }
  } catch {
    // non-JSON response (e.g. 502/503 tunnel gateway)
  }
  if (resp.status === 502 || resp.status === 504) {
    code = "API_UNAVAILABLE";
    message = "Terowongan Quick Tunnel atau server backend lokal tidak terjangkau.";
  }
  throw new ApiClientError(code, message, resp.status);
}

export async function fetchHealth(): Promise<HealthResponse> {
  const resp = await fetchWithTimeout(
    `${getApiBaseUrl()}/health`,
    { method: "GET", headers: { Accept: "application/json" } },
    HEALTH_TIMEOUT_MS
  );
  if (!resp.ok) {
    return parseErrorResponse(resp);
  }
  return (await resp.json()) as HealthResponse;
}

export async function searchImages(req: SearchRequest): Promise<SearchResponse> {
  const resp = await fetchWithTimeout(
    `${getApiBaseUrl()}/search`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(req),
    },
    SEARCH_TIMEOUT_MS
  );
  if (!resp.ok) {
    return parseErrorResponse(resp);
  }
  return (await resp.json()) as SearchResponse;
}
