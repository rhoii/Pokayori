import { fetchCineProSources } from '@/lib/media/cinepro';
import { checkProxyRateLimit, getClientIp, mediaSecurityHeaders } from '@/lib/media/proxySecurity';

const RATE_MAX_REQUESTS = 40;

export async function GET(req: Request) {
  const headers = mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' });
  const clientIp = getClientIp(req);

  if (!checkProxyRateLimit(clientIp, 'cinepro-api', RATE_MAX_REQUESTS)) {
    return Response.json(
      {
        sources: [],
        subtitles: [],
        backendConfigured: true,
        code: 'RATE_LIMITED',
        error: 'Too many requests. Please wait a moment.',
      },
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
      {
        sources: [],
        subtitles: [],
        backendConfigured: false,
        code: 'INVALID_PARAMS',
        error: 'Invalid TMDB media parameters.',
      },
      { status: 400, headers }
    );
  }

  const result = await fetchCineProSources({
    type,
    id,
    season,
    episode,
    signal: req.signal,
  });
  const status = !result.backendConfigured
    ? 503
    : result.sources.length > 0
      ? 200
      : result.code === 'TIMEOUT'
        ? 504
        : 404;
  return Response.json(result, { status, headers });
}
