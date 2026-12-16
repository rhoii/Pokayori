const PRIVATE_OR_LOCAL_HOST =
  /^(?:localhost|.*\.localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|0\.|\[?::1?\]?|\[?fe80:|\[?fc[0-9a-f]{2}:|\[?fd[0-9a-f]{2}:|\[?::ffff:)/i;

// Block pure integer / octal / hex IP representations (e.g. http://2130706433 or 0x7f000001)
const OBFUSCATED_IP = /^(?:0x[0-9a-f]+|\d+|0[0-7]+(?:\.0?[0-7]+)*)$/i;

export const MAX_PLAYLIST_BYTES = 1024 * 1024; // 1 MiB
export const MAX_REDIRECTS = 3;

const BLOCKED_CONTENT_TYPES =
  /(?:text\/html|application\/xhtml\+xml|application\/javascript|text\/javascript|image\/svg\+xml)/i;

const ALLOWED_MEDIA_CONTENT_TYPES =
  /(?:mpegurl|video\/|audio\/|text\/vtt|text\/vnd\.trolltech\.linguist|application\/x-subrip|application\/octet-stream|binary\/octet-stream|application\/vnd\.apple\.mpegurl|application\/dash\+xml|image\/jpeg|image\/png|image\/webp|image\/gif|image\/x-icon|text\/plain)/i;

export interface SafeUrlOptions {
  /** Additional exact origins (e.g. self-hosted CinePro backend) permitted even on HTTP/localhost. */
  allowedOrigins?: string[];
  /** Optional comma-separated hostname suffixes (e.g. from STREAM_PROXY_ALLOWED_HOSTS). */
  allowedHostSuffixes?: string[];
}

export function getConfiguredAllowedHosts(): string[] {
  const raw = process.env.STREAM_PROXY_ALLOWED_HOSTS?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/^\.+/, ''))
    .filter(Boolean);
}

export function isSafeUpstreamUrl(raw: string | null, options: SafeUrlOptions = {}): URL | null {
  if (!raw || raw.length > 4096) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  if (url.username || url.password) return null;

  const allowedOrigins = options.allowedOrigins ?? [];
  if (allowedOrigins.includes(url.origin)) {
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  }

  if (url.protocol !== 'https:') return null;

  const host = url.hostname.toLowerCase();
  if (!host || !host.includes('.')) return null;
  if (PRIVATE_OR_LOCAL_HOST.test(host) || OBFUSCATED_IP.test(host)) return null;

  const suffixes = options.allowedHostSuffixes ?? getConfiguredAllowedHosts();
  if (suffixes.length > 0) {
    const allowed = suffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
    if (!allowed) return null;
  }

  return url;
}

export function isAllowedMediaContentType(contentType: string, pathname: string): boolean {
  const ct = contentType.trim().toLowerCase();
  if (BLOCKED_CONTENT_TYPES.test(ct)) return false;
  if (!ct) return true; // Some CDNs omit Content-Type on .ts/.m4s segments
  if (ALLOWED_MEDIA_CONTENT_TYPES.test(ct)) return true;
  // Allow known media/subtitle/disguised-segment extensions when CDN mislabels MIME type
  return /\.(?:m3u8|ts|m4s|mp4|webm|vtt|srt|key|aac|mp3|jpg|jpeg|png|webp|txt|ico)(?:$|\?)/i.test(pathname);
}

export async function fetchWithSafeRedirects(
  initialTarget: URL,
  baseHeaders: Record<string, string>,
  options: SafeUrlOptions & {
    timeoutMs?: number;
    authOrigin?: string | null;
    authHeader?: string | null;
    signal?: AbortSignal;
  } = {}
): Promise<{ response: Response; finalUrl: URL } | { error: string; status: number }> {
  let currentUrl = initialTarget;
  const timeoutMs = options.timeoutMs ?? 12_000;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const headers: Record<string, string> = { ...baseHeaders };
    if (options.authHeader && options.authOrigin && currentUrl.origin === options.authOrigin) {
      headers.Authorization = options.authHeader;
    }

    const signals: AbortSignal[] = [AbortSignal.timeout(timeoutMs)];
    if (options.signal) signals.push(options.signal);
    const combinedSignal = signals.length > 1 ? AbortSignal.any(signals) : signals[0];

    let res: Response;
    try {
      res = await fetch(currentUrl, {
        headers,
        redirect: 'manual',
        signal: combinedSignal,
        cache: 'no-store',
      });
    } catch (err) {
      const timedOut =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      return {
        error: timedOut ? 'Upstream stream request timed out' : 'Upstream stream unavailable',
        status: timedOut ? 504 : 502,
      };
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        return { error: 'Upstream returned an invalid redirect', status: 502 };
      }
      let nextRaw: string;
      try {
        nextRaw = new URL(location, currentUrl).href;
      } catch {
        return { error: 'Upstream redirect URL was malformed', status: 502 };
      }
      const validated = isSafeUpstreamUrl(nextRaw, options);
      if (!validated) {
        return { error: 'Upstream redirect target is not allowed', status: 403 };
      }
      currentUrl = validated;
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  return { error: 'Too many upstream redirects', status: 502 };
}

export async function readBoundedText(
  res: Response,
  maxBytes = MAX_PLAYLIST_BYTES
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const declaredLen = Number(res.headers.get('content-length'));
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return { ok: false, error: 'Upstream playlist exceeds maximum allowed size' };
  }

  if (!res.body) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      return { ok: false, error: 'Upstream playlist exceeds maximum allowed size' };
    }
    return { ok: true, text };
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, error: 'Upstream playlist exceeds maximum allowed size' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, error: 'Failed while reading upstream playlist' };
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder('utf-8').decode(merged) };
}

export function rewriteHlsPlaylist(
  content: string,
  base: URL,
  proxyPath: '/api/hls' | '/api/cinepro/proxy',
  refParam?: string | null,
  options: SafeUrlOptions = {}
): string {
  const toProxy = (rawRef: string) => {
    try {
      const resolved = new URL(rawRef, base);
      if (!isSafeUpstreamUrl(resolved.href, options)) return rawRef;
      const params = new URLSearchParams({ url: resolved.href });
      if (refParam) params.set('ref', refParam);
      return `${proxyPath}?${params.toString()}`;
    } catch {
      return rawRef;
    }
  };

  return content
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_, uri: string) => `URI="${toProxy(uri)}"`);
      }
      return toProxy(trimmed);
    })
    .join('\n');
}

export function isValidM3u8Content(content: string): boolean {
  return content.trimStart().startsWith('#EXTM3U');
}

export function mediaSecurityHeaders(extra: Record<string, string> = {}): Headers {
  const headers = new Headers({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    ...extra,
  });
  return headers;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkProxyRateLimit(
  clientIp: string,
  bucket: string,
  maxRequests: number,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  // Periodic pruning to prevent unbounded Map growth
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const key = `${bucket}:${clientIp}`;
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

export function getClientIp(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'local'
  );
}

export function isValidRangeHeader(range: string | null): range is string {
  if (!range) return false;
  return /^bytes=\d*-\d*(?:,\s*\d*-\d*)*$/i.test(range.trim());
}
