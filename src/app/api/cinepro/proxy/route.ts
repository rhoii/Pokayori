import { getCineProBaseUrl } from '@/lib/media/cinepro';

const PRIVATE_HOST = /^(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.|\[::1?\])/i;

function parseAllowedTarget(raw: string | null, cineProOrigin: string | null): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password) return null;
    if (cineProOrigin && url.origin === cineProOrigin) {
      return url;
    }
    if (url.protocol !== 'https:' || !url.hostname.includes('.') || PRIVATE_HOST.test(url.hostname)) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function rewriteHlsPlaylist(content: string, base: URL, refParam?: string | null): string {
  const toProxy = (rawRef: string) => {
    try {
      const resolved = new URL(rawRef, base);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return rawRef;
      const params = new URLSearchParams({ url: resolved.href });
      if (refParam) params.set('ref', refParam);
      return `/api/cinepro/proxy?${params.toString()}`;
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

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const cineProBase = getCineProBaseUrl();
  const cineProOrigin = cineProBase ? new URL(cineProBase).origin : null;

  const target = parseAllowedTarget(reqUrl.searchParams.get('url'), cineProOrigin);
  if (!target) {
    return new Response('Invalid or disallowed stream URL', { status: 400 });
  }

  const customRef = parseAllowedTarget(reqUrl.searchParams.get('ref'), cineProOrigin);
  const fetchHeaders: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  };
  if (customRef) {
    fetchHeaders.Referer = customRef.href;
    fetchHeaders.Origin = customRef.origin;
  }
  const range = request.headers.get('range');
  if (range) {
    fetchHeaders.Range = range;
  }
  const token = process.env.CINEPRO_API_TOKEN?.trim();
  if (token && cineProOrigin && target.origin === cineProOrigin) {
    fetchHeaders.Authorization = `Bearer ${token}`;
  }

  const upstream = await fetch(target, {
    headers: fetchHeaders,
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  }).catch(() => null);

  if (!upstream || (!upstream.ok && upstream.status !== 206)) {
    return new Response('Upstream stream unavailable', { status: upstream?.status || 502 });
  }

  const contentType = upstream.headers.get('content-type') || '';
  const isPlaylist =
    /mpegurl/i.test(contentType) || /\.m3u8(?:$|\?)/i.test(target.pathname + target.search);

  if (isPlaylist) {
    const text = await upstream.text();
    const rewritten = rewriteHlsPlaylist(text, target, customRef?.href);
    return new Response(rewritten, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'private, no-store',
      },
    });
  }

  const outHeaders = new Headers({
    'Content-Type': contentType || 'application/octet-stream',
    'Cache-Control': 'private, no-store',
  });
  for (const h of ['content-length', 'content-range', 'accept-ranges']) {
    const val = upstream.headers.get(h);
    if (val) outHeaders.set(h, val);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}
