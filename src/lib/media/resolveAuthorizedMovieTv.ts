import { dedupeInFlight } from './providerHealth';
import { readBoundedText } from './proxySecurity';
import { movieTvFeedConfig, parseMovieTvFeed, type MovieTvIdentity, type MovieTvFeedResult } from './authorizedMovieTv';

const cache = new Map<string, { result: MovieTvFeedResult; until: number }>();

export async function resolveAuthorizedMovieTv(identity: MovieTvIdentity): Promise<MovieTvFeedResult> {
  const config = movieTvFeedConfig();
  if (!config) return { sources: [], subtitles: [], error: 'Authorized playback is not configured.' };
  const key = JSON.stringify(identity);
  const cached = cache.get(key);
  if (cached && cached.until > Date.now()) return cached.result;
  cache.delete(key);
  return dedupeInFlight(`authorized-movie-tv:${key}`, async () => {
    try {
      const token = process.env.AUTHORIZED_MOVIE_TV_FEED_TOKEN?.trim();
      const response = await fetch(config.url, {
        method: 'POST', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.timeout(8000),
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(identity),
      });
      if (!response.ok) throw new Error('Feed unavailable');
      const body = await readBoundedText(response, 256 * 1024);
      if (!body.ok) throw new Error('Feed too large');
      const raw: unknown = JSON.parse(body.text);
      const result = parseMovieTvFeed(raw, identity, config.hosts);
      if (!result.sources.length) return { ...result, error: 'No matching authorized streams are available.' };
      // Avoid caching signed URLs with an unknown or imminent expiration.
      const sources = (raw as { sources?: { expiresAt?: number }[] }).sources || [];
      const expiry = Math.min(Date.now() + 60_000, ...sources.map(s => s.expiresAt || 0));
      if (expiry > Date.now() + 5000) {
        if (cache.size >= 128) cache.delete(cache.keys().next().value!);
        cache.set(key, { result, until: expiry - 5000 });
      }
      return result;
    } catch {
      return { sources: [], subtitles: [], error: 'Authorized playback is temporarily unavailable.' };
    }
  });
}
