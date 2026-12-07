import type { SearchResult } from "../features/search/types";

const ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

/**
 * Strip raw HTML tags/entities from ESO metadata descriptions into safe plain text.
 * Never renders raw HTML into the DOM (prevents XSS per DATA_CARD.md).
 */
export function sanitizePlainText(raw: string | null | undefined): string {
  if (!raw) return "";
  const withoutTags = raw.replace(/<[^>]*>/g, " ");
  const decoded = withoutTags.replace(
    /&(?:amp|lt|gt|quot|#39|apos|nbsp);/gi,
    (match) => ENTITY_MAP[match.toLowerCase()] ?? " "
  );
  return decoded.replace(/\s+/g, " ").trim();
}

export function isValidExternalUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isAllowedTunnelBaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    if (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".trycloudflare.com")
    ) {
      return true;
    }
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function resolveImageSrc(
  item: SearchResult,
  assetBaseUrl: string,
  size: "thumb" | "full",
  isRecordedDemo = false
): string | null {
  if (isRecordedDemo) {
    return isValidExternalUrl(item.source_image_url) ? item.source_image_url : null;
  }
  if (!item.local_image_url) {
    return null;
  }
  if (item.local_image_url.startsWith("http://") || item.local_image_url.startsWith("https://")) {
    return item.local_image_url;
  }
  const cleanBase = assetBaseUrl.replace(/\/+$/, "");
  const cleanPath = item.local_image_url.startsWith("/")
    ? item.local_image_url
    : `/${item.local_image_url}`;
  const sep = cleanPath.includes("?") ? "&" : "?";
  return `${cleanBase}${cleanPath}${sep}size=${size}`;
}

export function formatScoreNumber(score: number): string {
  if (!Number.isFinite(score)) return "0";
  return score.toFixed(4).replace(/\.?0+$/, "");
}

export function formatScoreLabel(method: "bm25" | "clip", score: number): string {
  const formatted = formatScoreNumber(score);
  return method === "bm25"
    ? `Skor BM25: ${formatted}`
    : `Kemiripan CLIP: ${formatted}`;
}

export function formatCompactLicense(license: string | null | undefined): string {
  if (!license) return "CC BY 4.0";
  const match = license.match(/CC\s*BY(?:-[A-Z]+)?\s*[0-9.]+/i);
  if (match) return match[0].toUpperCase();
  return license.length > 36 ? `${license.slice(0, 33).trim()}...` : license;
}
