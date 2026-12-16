import { getCineProBaseUrl } from '@/lib/media/cinepro';
import {
  checkProxyRateLimit,
  fetchWithSafeRedirects,
  getClientIp,
  isAllowedMediaContentType,
  isSafeUpstreamUrl,
  isValidM3u8Content,
  isValidRangeHeader,
  MAX_PLAYLIST_BYTES,
  mediaSecurityHeaders,
  readBoundedText,
  rewriteHlsPlaylist,
} from '@/lib/media/proxySecurity';

const RATE_LIMIT_PER_MIN = 360;

export async function GET(request: Request) {
  const clientIp = getClientIp(request);
  if (!checkProxyRateLimit(clientIp, 'cinepro-proxy', RATE_LIMIT_PER_MIN)) {
    return new Response('Too many media requests', {
      status: 429,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const reqUrl = new URL(request.url);
  const cineProBase = getCineProBaseUrl();
  const cineProOrigin = cineProBase ? new URL(cineProBase).origin : null;
  const urlOptions = { allowedOrigins: cineProOrigin ? [cineProOrigin] : [] };

  const target = isSafeUpstreamUrl(reqUrl.searchParams.get('url'), urlOptions);
  if (!target) {
    return new Response('Invalid or disallowed stream URL', {
      status: 400,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const customRef = isSafeUpstreamUrl(reqUrl.searchParams.get('ref'), urlOptions);
  const fetchHeaders: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  };
  if (customRef) {
    fetchHeaders.Referer = customRef.href;
    fetchHeaders.Origin = customRef.origin;
  }

  const range = request.headers.get('range');
  if (isValidRangeHeader(range)) {
    fetchHeaders.Range = range;
  }

  const token = process.env.CINEPRO_API_TOKEN?.trim();
  const fetched = await fetchWithSafeRedirects(target, fetchHeaders, {
    ...urlOptions,
    timeoutMs: 15_000,
    authOrigin: cineProOrigin,
    authHeader: token ? `Bearer ${token}` : null,
    signal: request.signal,
  });

  if ('error' in fetched) {
    return new Response(fetched.error, {
      status: fetched.status,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const { response: upstream, finalUrl } = fetched;
  if (!upstream.ok && upstream.status !== 206) {
    return new Response('Upstream stream unavailable', {
      status: upstream.status >= 400 ? upstream.status : 502,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const contentType = upstream.headers.get('content-type') || '';
  if (!isAllowedMediaContentType(contentType, finalUrl.pathname + finalUrl.search)) {
    return new Response('Disallowed upstream media content type', {
      status: 415,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const isPlaylist =
    /mpegurl/i.test(contentType) || /\.m3u8(?:$|\?)/i.test(finalUrl.pathname + finalUrl.search);

  if (isPlaylist) {
    const bounded = await readBoundedText(upstream, MAX_PLAYLIST_BYTES);
    if (!bounded.ok) {
      return new Response(bounded.error, {
        status: 413,
        headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
      });
    }
    if (!isValidM3u8Content(bounded.text)) {
      return new Response('Upstream returned an invalid HLS playlist', {
        status: 502,
        headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
      });
    }
    const rewritten = rewriteHlsPlaylist(
      bounded.text,
      finalUrl,
      '/api/cinepro/proxy',
      customRef?.href,
      urlOptions
    );
    return new Response(rewritten, {
      status: 200,
      headers: mediaSecurityHeaders({
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'private, no-store',
      }),
    });
  }

  const outHeaders = mediaSecurityHeaders({
    'Content-Type': contentType || 'application/octet-stream',
    'Cache-Control': 'private, no-store',
  });
  for (const h of ['content-length', 'content-range', 'accept-ranges', 'etag']) {
    const val = upstream.headers.get(h);
    if (val) outHeaders.set(h, val);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}
