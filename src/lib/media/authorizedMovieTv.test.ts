import { afterEach, describe, expect, it, vi } from 'vitest';
import { movieTvFeedConfig, parseMovieTvFeed, parseMovieTvIdentity } from './authorizedMovieTv';
import { resolveAuthorizedMovieTv } from './resolveAuthorizedMovieTv';

const hosts = ['media.example.org'];
const source = { url: 'https://media.example.org/master.m3u8', type: 'hls', label: 'Main' };
const movie = { type: 'movie' as const, id: 123 };
const tv = { type: 'tv' as const, id: 123, season: 2, episode: 3 };

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('authorized movie and TV feed', () => {
  it('validates movie and episode identities independently', () => {
    expect(parseMovieTvIdentity(new URLSearchParams('type=movie&id=123'))).toEqual(movie);
    expect(parseMovieTvIdentity(new URLSearchParams('type=tv&id=123&season=2&episode=3'))).toEqual(tv);
    expect(parseMovieTvIdentity(new URLSearchParams('type=tv&id=123&season=0&episode=3'))).toBeNull();
    expect(parseMovieTvIdentity(new URLSearchParams('type=anime&id=123'))).toBeNull();
  });

  it('rejects mismatches, unapproved URLs and expired streams', () => {
    const data = { identity: tv, sources: [source,
      { ...source, url: 'https://other.example.org/a.m3u8' },
      { ...source, url: 'https://media.example.org/expired.m3u8', expiresAt: 1 }],
      subtitles: [{ url: 'https://media.example.org/en.vtt', label: 'English' }] };
    expect(parseMovieTvFeed(data, movie, hosts).sources).toEqual([]);
    expect(parseMovieTvFeed(data, { ...tv, episode: 4 }, hosts).sources).toEqual([]);
    const result = parseMovieTvFeed(data, tv, hosts);
    expect(result.sources).toHaveLength(1);
    expect(result.subtitles).toHaveLength(1);
  });

  it('requires configuration and resolves exact identities with server-side credentials', async () => {
    vi.stubEnv('AUTHORIZED_MOVIE_TV_FEED_URL', '');
    vi.stubEnv('AUTHORIZED_MOVIE_TV_STREAM_HOSTS', '');
    expect(movieTvFeedConfig()).toBeNull();
    vi.stubEnv('AUTHORIZED_MOVIE_TV_FEED_URL', 'https://feed.example.org/resolve');
    vi.stubEnv('AUTHORIZED_MOVIE_TV_STREAM_HOSTS', hosts[0]);
    vi.stubEnv('AUTHORIZED_MOVIE_TV_FEED_TOKEN', 'secret');
    const fetcher = vi.fn(async (_url: string, init: RequestInit) =>
      Response.json({ identity: JSON.parse(String(init.body)), sources: [source], subtitles: [] }));
    vi.stubGlobal('fetch', fetcher);
    expect((await resolveAuthorizedMovieTv(movie)).sources).toHaveLength(1);
    expect((await resolveAuthorizedMovieTv(tv)).sources).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenLastCalledWith('https://feed.example.org/resolve',
      expect.objectContaining({ body: JSON.stringify(tv), redirect: 'error',
        headers: expect.objectContaining({ Authorization: 'Bearer secret' }) }));
  });
});
