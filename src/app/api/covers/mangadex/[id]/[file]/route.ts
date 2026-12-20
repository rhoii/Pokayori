import { mangaDexCoverUpstream } from '@/lib/catalog/mangadexCoverPath';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function GET(_request: Request, context: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await context.params;
  const url = mangaDexCoverUpstream(id, file);
  if (!url) return new Response(null, { status: 400 });
  try {
    const upstream = await fetch(url, {
      headers: { 'User-Agent': 'Pokayori/1.0 (+https://pokayori.vercel.app)', Accept: 'image/jpeg,image/png,image/webp' },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(6500),
    });
    const type = upstream.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (!upstream.ok || !type || !TYPES.has(type) || !upstream.body ||
        Number(upstream.headers.get('content-length') || 0) > MAX_BYTES) {
      await upstream.body?.cancel();
      return new Response(null, { status: 404 });
    }
    const reader = upstream.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return new Response(null, { status: 404 });
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    if (!size) return new Response(null, { status: 404 });
    return new Response(bytes, { headers: {
      'Content-Type': type,
      'Content-Length': String(size),
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    } });
  } catch {
    return new Response(null, { status: 502 });
  }
}
