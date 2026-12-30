import {
  checkProxyRateLimit,
  fetchWithSafeRedirects,
  getClientIp,
  isSafeUpstreamUrl,
  mediaSecurityHeaders,
} from '@/lib/media/proxySecurity';

const RATE_LIMIT_PER_MIN = 300;
const REQUEST_TIMEOUT_MS = 14_000;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MiB

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const ALLOWED_IMAGE_MIME = /^image\/(?:jpeg|jpg|png|webp|gif|avif|bmp|x-ms-bmp)$/i;
const BLOCKED_MIME = /(?:text\/html|application\/xhtml|application\/json|text\/plain|javascript|image\/svg)/i;

function sniffImageMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  // GIF: GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif';
  }
  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // AVIF / HEIF: ....ftypavif or ....ftypavis
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') return 'image/avif';
  }
  // BMP: BM
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  return null;
}

function inferMimeFromExtension(pathname: string): string | null {
  const lower = pathname.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return null;
}

function looksLikeTextOrHtml(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.length, 64);
  let i = 0;
  while (i < sampleLen && (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d)) {
    i += 1;
  }
  if (i >= sampleLen) return true;
  const head = String.fromCharCode(...bytes.slice(i, Math.min(sampleLen, i + 16))).toLowerCase();
  return head.startsWith('<!doctype') || head.startsWith('<html') || head.startsWith('<?xml') || head.startsWith('<svg') || head.startsWith('{') || head.startsWith('error');
}

function resolveRefererForProvider(provider: string | null, host: string): string | null {
  if (provider === 'mangakatana' || host.endsWith('mangakatana.com')) {
    return 'https://mangakatana.com/';
  }
  if (provider === 'atsumaru' || host.endsWith('atsu.moe')) {
    return 'https://atsu.moe/';
  }
  return null;
}

export async function GET(request: Request) {
  const clientIp = getClientIp(request);
  if (!checkProxyRateLimit(clientIp, 'chapter-page-proxy', RATE_LIMIT_PER_MIN)) {
    return new Response('Too many page requests', {
      status: 429,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const reqUrl = new URL(request.url);
  const target = isSafeUpstreamUrl(reqUrl.searchParams.get('url'));
  if (!target) {
    return new Response('Invalid or disallowed page image URL', {
      status: 400,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const provider = reqUrl.searchParams.get('provider')?.trim().toLowerCase() || null;
  const referer = resolveRefererForProvider(provider, target.hostname.toLowerCase());

  const headers: Record<string, string> = {
    'User-Agent': USER_AGENT,
    Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8',
  };
  if (referer) {
    headers.Referer = referer;
  }

  let fetched: Awaited<ReturnType<typeof fetchWithSafeRedirects>> | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (request.signal.aborted) break;
    fetched = await fetchWithSafeRedirects(target, headers, {
      timeoutMs: REQUEST_TIMEOUT_MS,
      signal: request.signal,
    });
    const transientError =
      'error' in fetched
        ? fetched.status === 502 || fetched.status === 504
        : fetched.response.status === 429 ||
          fetched.response.status === 502 ||
          fetched.response.status === 503 ||
          fetched.response.status === 504;
    if (attempt === 1 || !transientError) break;
    if (!('error' in fetched)) {
      await fetched.response.body?.cancel().catch(() => {});
    }
    await new Promise((resolve) => setTimeout(resolve, 450));
  }

  if (!fetched || 'error' in fetched) {
    return new Response(fetched && 'error' in fetched ? fetched.error : 'Upstream image unavailable', {
      status: fetched && 'error' in fetched ? fetched.status : 502,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const { response: upstream, finalUrl } = fetched;
  if (!upstream.ok) {
    const status =
      upstream.status === 403 || upstream.status === 404 || upstream.status === 429
        ? upstream.status
        : 502;
    return new Response(`Upstream image returned HTTP ${upstream.status}`, {
      status,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const declaredType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (declaredType && BLOCKED_MIME.test(declaredType)) {
    return new Response('Upstream returned non-image error content', {
      status: 502,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const contentLength = Number(upstream.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
    return new Response('Image exceeds maximum supported size', {
      status: 413,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await upstream.arrayBuffer();
  } catch {
    return new Response('Failed reading upstream image data', {
      status: 502,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
    return new Response('Upstream returned empty or oversized image', {
      status: buffer.byteLength === 0 ? 502 : 413,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  const bytes = new Uint8Array(buffer);
  const sniffed = sniffImageMime(bytes);
  const extensionMime =
    (!declaredType || declaredType === 'application/octet-stream' || declaredType === 'binary/octet-stream') &&
    !looksLikeTextOrHtml(bytes)
      ? inferMimeFromExtension(finalUrl.pathname)
      : null;
  const finalContentType =
    sniffed ?? (ALLOWED_IMAGE_MIME.test(declaredType) ? declaredType : extensionMime);

  if (!finalContentType) {
    return new Response('Upstream payload is not a valid image', {
      status: 502,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    });
  }

  return new Response(buffer, {
    status: 200,
    headers: mediaSecurityHeaders({
      'Content-Type': finalContentType,
      'Content-Length': String(buffer.byteLength),
      'Cache-Control': 'private, max-age=300',
    }),
  });
}
