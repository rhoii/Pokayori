import type { CineProSource, CineProSubtitle } from './cinepro';
import { isSafeUpstreamUrl } from './proxySecurity';

export type MovieTvIdentity =
  | { type: 'movie'; id: number }
  | { type: 'tv'; id: number; season: number; episode: number };

export interface MovieTvFeedResult {
  sources: CineProSource[];
  subtitles: CineProSubtitle[];
  error?: string;
}

const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));

export function parseMovieTvIdentity(params: URLSearchParams): MovieTvIdentity | null {
  const type = params.get('type');
  const id = Number(params.get('id'));
  if (!Number.isSafeInteger(id) || id < 1) return null;
  if (type === 'movie') return { type, id };
  const season = Number(params.get('season'));
  const episode = Number(params.get('episode'));
  if (type !== 'tv' || !Number.isSafeInteger(season) || season < 1 || season > 999 ||
      !Number.isSafeInteger(episode) || episode < 1 || episode > 9999) return null;
  return { type, id, season, episode };
}

export function movieTvFeedConfig() {
  try {
    const url = new URL(process.env.AUTHORIZED_MOVIE_TV_FEED_URL || '');
    const hosts = (process.env.AUTHORIZED_MOVIE_TV_STREAM_HOSTS || '')
      .split(',').map(h => h.trim().toLowerCase()).filter(Boolean);
    if (url.protocol !== 'https:' || url.username || url.password || !hosts.length) return null;
    return { url: url.href, hosts };
  } catch { return null; }
}

function allowedUrl(value: unknown, hosts: string[]): value is string {
  if (typeof value !== 'string' || value.length > 8192) return false;
  try {
    const url = new URL(value);
    return Boolean(isSafeUpstreamUrl(value, { allowedHostSuffixes: hosts })) &&
      url.protocol === 'https:' && !url.username && !url.password &&
      hosts.includes(url.hostname.toLowerCase()) && !url.port;
  } catch { return false; }
}

export function parseMovieTvFeed(data: unknown, identity: MovieTvIdentity, hosts: string[]): MovieTvFeedResult {
  const empty: MovieTvFeedResult = { sources: [], subtitles: [] };
  if (!record(data) || !record(data.identity)) return empty;
  const actual = data.identity;
  if (actual.type !== identity.type || actual.id !== identity.id ||
      (identity.type === 'tv' && (actual.season !== identity.season || actual.episode !== identity.episode))) return empty;
  const seen = new Set<string>();
  for (const item of Array.isArray(data.sources) ? data.sources.slice(0, 20) : []) {
    if (!record(item) || !allowedUrl(item.url, hosts) || !['hls', 'mp4'].includes(String(item.type)) ||
        seen.has(item.url) || (typeof item.expiresAt === 'number' && item.expiresAt <= Date.now() + 5000)) continue;
    seen.add(item.url);
    empty.sources.push({ id: `authorized-${empty.sources.length}`, url: item.url, type: item.type as 'hls' | 'mp4',
      label: typeof item.label === 'string' && item.label.trim() ? item.label.slice(0, 80) : `Server ${empty.sources.length + 1}` });
  }
  for (const item of Array.isArray(data.subtitles) ? data.subtitles.slice(0, 50) : []) {
    if (!record(item) || !allowedUrl(item.url, hosts) || typeof item.label !== 'string' ||
        !item.label.trim() || !/\.vtt(?:$|[?#])/i.test(item.url)) continue;
    empty.subtitles.push({ url: item.url, label: item.label.slice(0, 80), default: item.default === true });
  }
  return empty;
}
