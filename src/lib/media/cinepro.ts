export interface CineProSource {
  id: string;
  url: string;
  type: 'hls' | 'mp4';
  label: string;
  quality?: string;
  provider?: string;
}

export interface CineProSubtitle {
  url: string;
  label: string;
  lang?: string;
  default?: boolean;
}

export interface CineProLookupResult {
  sources: CineProSource[];
  subtitles: CineProSubtitle[];
  backendConfigured: boolean;
  responseId?: string;
  code?: string;
  error?: string;
}

export interface CineProHealthResult {
  ok: boolean;
  configured: boolean;
  status?: string;
  version?: string;
  endpoints?: Record<string, string>;
  error?: string;
}

interface RawOmssSource {
  url?: string;
  file?: string;
  type?: string;
  format?: string;
  quality?: string | number;
  label?: string;
  name?: string;
  provider?: string;
  headers?: Record<string, string>;
}

interface RawOmssSubtitle {
  url?: string;
  file?: string;
  label?: string;
  language?: string;
  lang?: string;
  default?: boolean;
}

interface RawOmssResponse {
  responseId?: string;
  sources?: RawOmssSource[];
  subtitles?: RawOmssSubtitle[];
  error?: { code?: string; message?: string };
}

interface CacheEntry {
  value: CineProLookupResult;
  expiresAt: number;
}

import { dedupeInFlight, logStreamDiagnostic } from '@/lib/media/providerHealth';

const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 35_000;
const lookupCache = new Map<string, CacheEntry>();

export function clearCineProCache() {
  lookupCache.clear();
}

export function getCineProBaseUrl(): string | null {
  const raw = process.env.CINEPRO_API_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href.replace(/\/$/, '');
  } catch {
    return null;
  }
}

function buildProxyUrl(rawUrl: string, baseUrl: string, referer?: string): string | null {
  try {
    const resolved = new URL(rawUrl, `${baseUrl}/`);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    const params = new URLSearchParams({ url: resolved.href });
    if (referer && /^https?:\/\//i.test(referer)) {
      params.set('ref', referer);
    }
    return `/api/cinepro/proxy?${params.toString()}`;
  } catch {
    return null;
  }
}

export function normalizeOmssResponse(
  payload: RawOmssResponse,
  baseUrl: string
): CineProLookupResult {
  const rawSources = Array.isArray(payload.sources) ? payload.sources : [];
  const rawSubs = Array.isArray(payload.subtitles) ? payload.subtitles : [];

  const seenUrls = new Set<string>();
  const sources: CineProSource[] = [];

  for (let i = 0; i < rawSources.length; i += 1) {
    const item = rawSources[i];
    const directUrl = item.url || item.file;
    if (!directUrl || typeof directUrl !== 'string') continue;

    const referer = item.headers?.Referer || item.headers?.referer;
    const proxied = buildProxyUrl(directUrl, baseUrl, referer);
    if (!proxied || seenUrls.has(proxied)) continue;
    seenUrls.add(proxied);

    const fmt = `${item.type || ''} ${item.format || ''}`.toLowerCase();
    const isMp4 = fmt.includes('mp4') || /\.mp4(?:$|\?)/i.test(directUrl);
    const quality = item.quality ? String(item.quality) : undefined;
    const provider = item.provider || item.name || item.label || `Server ${sources.length + 1}`;
    const label = quality && !provider.includes(quality) ? `${provider} · ${quality}` : provider;

    sources.push({
      id: `cinepro-${i}-${sources.length}`,
      url: proxied,
      type: isMp4 ? 'mp4' : 'hls',
      label,
      quality,
      provider,
    });
  }

  const seenSubs = new Set<string>();
  const subtitles: CineProSubtitle[] = [];
  for (const sub of rawSubs) {
    const rawSubUrl = sub.url || sub.file;
    if (!rawSubUrl || typeof rawSubUrl !== 'string') continue;
    const proxied = buildProxyUrl(rawSubUrl, baseUrl);
    if (!proxied || seenSubs.has(proxied)) continue;
    seenSubs.add(proxied);
    subtitles.push({
      url: proxied,
      label: sub.label || sub.language || sub.lang || 'Subtitles',
      lang: sub.lang || sub.language,
      default: Boolean(sub.default),
    });
  }

  subtitles.sort((a, b) => Number(/^English/i.test(b.label)) - Number(/^English/i.test(a.label)));

  return {
    sources,
    subtitles,
    backendConfigured: true,
    responseId: typeof payload.responseId === 'string' ? payload.responseId : undefined,
    error: !sources.length
      ? payload.error?.message || 'No playable streaming sources returned by CinePro Core.'
      : undefined,
  };
}

export async function checkCineProHealth(): Promise<CineProHealthResult> {
  const baseUrl = getCineProBaseUrl();
  if (!baseUrl) {
    return {
      ok: false,
      configured: false,
      error: 'CINEPRO_API_URL is not configured on the server.',
    };
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = process.env.CINEPRO_API_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;

  for (const path of ['/v1', '/health', '/']) {
    try {
      const res = await fetch(`${baseUrl}${path}`, {
        headers,
        signal: AbortSignal.timeout(5000),
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        version?: string;
        endpoints?: Record<string, string>;
      };
      return {
        ok: true,
        configured: true,
        status: json.status || 'operational',
        version: json.version,
        endpoints: json.endpoints,
      };
    } catch {
      continue;
    }
  }

  return {
    ok: false,
    configured: true,
    error: 'Could not reach CinePro Core health/version endpoint.',
  };
}

export async function refreshCineProSources(responseId: string): Promise<CineProLookupResult> {
  const baseUrl = getCineProBaseUrl();
  if (!baseUrl) {
    return {
      sources: [],
      subtitles: [],
      backendConfigured: false,
      error: 'CINEPRO_API_URL is not configured on the server.',
    };
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = process.env.CINEPRO_API_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const res = await fetch(`${baseUrl}/v1/refresh/${encodeURIComponent(responseId)}`, {
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as RawOmssResponse;
    if (!res.ok) {
      return {
        sources: [],
        subtitles: [],
        backendConfigured: true,
        error: data?.error?.message || `CinePro Core refresh returned HTTP ${res.status}.`,
      };
    }
    return normalizeOmssResponse(data, baseUrl);
  } catch {
    return {
      sources: [],
      subtitles: [],
      backendConfigured: true,
      error: 'Could not reach CinePro Core refresh endpoint.',
    };
  }
}

export async function fetchCineProSources(params: {
  type: 'movie' | 'tv';
  id: number;
  season?: number;
  episode?: number;
  signal?: AbortSignal;
}): Promise<CineProLookupResult> {
  const baseUrl = getCineProBaseUrl();
  if (!baseUrl) {
    return {
      sources: [],
      subtitles: [],
      backendConfigured: false,
      code: 'BACKEND_UNCONFIGURED',
      error: 'CINEPRO_API_URL is not configured on the server.',
    };
  }

  const { type, id, season = 1, episode = 1, signal } = params;
  const cacheKey = `${type}:${id}:${season}:${episode}`;
  const cached = lookupCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  return dedupeInFlight(`cinepro:${cacheKey}`, async () => {
    const startedAt = Date.now();
    // Verified OMSS v1 endpoints from CinePro Core
    const endpoint =
      type === 'movie'
        ? `${baseUrl}/v1/movies/${id}`
        : `${baseUrl}/v1/tv/${id}/seasons/${season}/episodes/${episode}`;

    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = process.env.CINEPRO_API_TOKEN?.trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const combinedSignal = signal ? AbortSignal.any([timeoutSignal, signal]) : timeoutSignal;
      const res = await fetch(endpoint, {
        headers,
        signal: combinedSignal,
        cache: 'no-store',
      });

      const data = (await res.json().catch(() => ({}))) as RawOmssResponse;
      if (!res.ok) {
        const result: CineProLookupResult = {
          sources: [],
          subtitles: [],
          backendConfigured: true,
          code: data?.error?.code || 'UPSTREAM_ERROR',
          error:
            data?.error?.message ||
            `CinePro Core returned HTTP ${res.status}.`,
        };
        logStreamDiagnostic('cinepro.lookup', {
          cacheKey,
          ok: false,
          status: res.status,
          code: result.code,
          durationMs: Date.now() - startedAt,
        });
        return result;
      }

      const normalized = normalizeOmssResponse(data, baseUrl);
      if (normalized.sources.length > 0) {
        lookupCache.set(cacheKey, { value: normalized, expiresAt: Date.now() + CACHE_TTL_MS });
      } else {
        normalized.code = 'NO_SOURCES';
      }
      logStreamDiagnostic('cinepro.lookup', {
        cacheKey,
        ok: normalized.sources.length > 0,
        sources: normalized.sources.length,
        durationMs: Date.now() - startedAt,
      });
      return normalized;
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      logStreamDiagnostic('cinepro.lookup', {
        cacheKey,
        ok: false,
        code: timedOut ? 'TIMEOUT' : 'UNREACHABLE',
        durationMs: Date.now() - startedAt,
      });
      return {
        sources: [],
        subtitles: [],
        backendConfigured: true,
        code: timedOut ? 'TIMEOUT' : 'UNREACHABLE',
        error: timedOut
          ? 'CinePro Core request timed out.'
          : 'Could not reach the CinePro Core backend. Ensure the service is running.',
      };
    }
  });
}
