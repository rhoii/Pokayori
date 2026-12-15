const BLOCKED_HOST = /^(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.|\[::1?\])/i;

function parseTarget(raw: string | null): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !url.hostname.includes('.') ||
      BLOCKED_HOST.test(url.hostname)
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function rewritePlaylist(content: string, base: URL, refParam?: string | null): string {
  const proxy = (rawRef: string) => {
    try {
      const resolved = new URL(rawRef, base);
      if (resolved.protocol !== 'https:') return rawRef;
      const params = new URLSearchParams({ url: resolved.href });
      if (refParam) params.set('ref', refParam);
      return `/api/hls?${params.toString()}`;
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
        return line.replace(/URI="([^"]+)"/g, (_, uri: string) => `URI="${proxy(uri)}"`);
      }
      return proxy(trimmed);
    })
    .join('\n');
}

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const target = parseTarget(reqUrl.searchParams.get('url'));
  if (!target) {
    return new Response('Invalid stream URL', { status: 400 });
  }
  const customRef = parseTarget(reqUrl.searchParams.get('ref'));
  const referer = customRef ? customRef.href : 'https://megaplay.buzz/';
  const origin = customRef ? customRef.origin : 'https://megaplay.buzz';

  const upstream = await fetch(target, {
    headers: {
      Referer: referer,
      Origin: origin,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    },
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  }).catch(() => null);

  if (!upstream || !upstream.ok) {
    return new Response('Upstream stream unavailable', { status: upstream?.status || 502 });
  }

  const contentType = upstream.headers.get('content-type') || '';
  const isPlaylist =
    /mpegurl/i.test(contentType) || /\.m3u8(?:$|\?)/i.test(target.pathname + target.search);

  if (isPlaylist) {
    const text = await upstream.text();
    const rewritten = rewritePlaylist(text, target, customRef?.href);
    return new Response(rewritten, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'private, no-store',
      },
    });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': contentType || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'private, max-age=300',
    },
  });
}
