import { parseMovieTvIdentity } from '@/lib/media/authorizedMovieTv';
import { resolveAuthorizedMovieTv } from '@/lib/media/resolveAuthorizedMovieTv';
import { checkProxyRateLimit, getClientIp } from '@/lib/media/proxySecurity';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!checkProxyRateLimit(getClientIp(request), 'authorized-movie-tv', 40)) {
    return Response.json({ error: 'Too many requests.' }, { status: 429, headers });
  }
  const identity = parseMovieTvIdentity(new URL(request.url).searchParams);
  if (!identity) return Response.json({ error: 'Invalid TMDB identity.' }, { status: 400, headers });
  const result = await resolveAuthorizedMovieTv(identity);
  return Response.json(result, { status: result.sources.length ? 200 : 503, headers });
}
