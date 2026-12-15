import { fetchCineProSources } from '@/lib/media/cinepro';

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 40;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || entry.resetAt <= now) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) return false;
  entry.count += 1;
  return true;
}

export async function GET(req: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const clientIp =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'local';

  if (!checkRateLimit(clientIp)) {
    return Response.json(
      { sources: [], subtitles: [], backendConfigured: true, error: 'Too many requests. Please wait a moment.' },
      { status: 429, headers }
    );
  }

  const params = new URL(req.url).searchParams;
  const type = params.get('type');
  const id = Number(params.get('id'));
  const season = Number(params.get('season') || '1');
  const episode = Number(params.get('episode') || '1');

  if (
    (type !== 'movie' && type !== 'tv') ||
    !Number.isInteger(id) ||
    id <= 0 ||
    !Number.isInteger(season) ||
    season < 1 ||
    season > 999 ||
    !Number.isInteger(episode) ||
    episode < 1 ||
    episode > 9999
  ) {
    return Response.json(
      { sources: [], subtitles: [], backendConfigured: false, error: 'Invalid TMDB media parameters.' },
      { status: 400, headers }
    );
  }

  const result = await fetchCineProSources({ type, id, season, episode });
  const status = !result.backendConfigured ? 503 : result.sources.length > 0 ? 200 : 404;
  return Response.json(result, { status, headers });
}
