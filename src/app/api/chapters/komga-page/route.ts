import { getKomgaConfig } from '@/lib/manga/providers/komga';

const SAFE_BOOK_ID = /^[A-Za-z0-9_-]{1,64}$/;

export async function GET(req: Request) {
  const cfg = getKomgaConfig();
  if (!cfg) {
    return Response.json({ error: 'Komga not configured' }, { status: 404 });
  }

  const params = new URL(req.url).searchParams;
  const bookId = params.get('bookId')?.trim() ?? '';
  const page = Number(params.get('page'));

  if (!SAFE_BOOK_ID.test(bookId) || !Number.isInteger(page) || page < 1 || page > 10000) {
    return Response.json({ error: 'Invalid page request' }, { status: 400 });
  }

  try {
    const upstream = await fetch(
      `${cfg.baseUrl}/api/v1/books/${encodeURIComponent(bookId)}/pages/${page}`,
      {
        headers: { 'X-API-Key': cfg.apiKey },
        signal: AbortSignal.any([AbortSignal.timeout(9000), req.signal]),
        cache: 'no-store',
      }
    );

    if (!upstream.ok) {
      return new Response(null, { status: upstream.status === 404 ? 404 : 502 });
    }

    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      return Response.json({ error: 'Unsupported media type' }, { status: 502 });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return Response.json({ error: 'Komga page unavailable' }, { status: 502 });
  }
}
