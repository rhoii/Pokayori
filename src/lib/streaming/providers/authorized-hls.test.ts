import { afterEach, describe, expect, it, vi } from 'vitest';
import { authorizedFeedUrl, authorizedHlsProvider, parseAuthorizedFeed } from './authorized-hls';
import type { StreamingRequest } from '../types';

const request: StreamingRequest = { mediaType: 'anime', anilistId: 123, malId: 456, season: 2, episode: 3 };
const feed = {
  identity: { anilistId: 123, malId: 456, season: 2, episode: 3 },
  sources: [
    { url: 'https://cdn.example/sub.m3u8', audio: 'sub', quality: 'Auto', isMasterPlaylist: true },
    { url: 'https://cdn.example/dub.m3u8', audio: 'dub', quality: '720p' },
    { url: 'https://cdn.example/video.mp4', audio: 'sub' },
  ],
  subtitles: [{ url: 'https://cdn.example/en.vtt', label: 'English', language: 'en', format: 'vtt' }],
};

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('authorized HLS feed', () => {
  it('requires exact entry, season and episode identity and filters non-HLS sources', () => {
    expect(parseAuthorizedFeed(feed, request).sources).toHaveLength(2);
    for (const mismatch of [{ anilistId: 999 }, { malId: 999 }, { season: 1 }, { episode: 4 }]) {
      expect(parseAuthorizedFeed({ ...feed, identity: { ...feed.identity, ...mismatch } }, request).sources).toEqual([]);
    }
    expect(parseAuthorizedFeed(feed, { ...request, preferredLanguage: 'dub' }).sources.map(s => s.language)).toEqual(['dub']);
    expect(parseAuthorizedFeed(feed, request).subtitles[0].label).toBe('English');
  });

  it('only calls an operator-configured HTTPS endpoint and sends exact identity', async () => {
    vi.stubEnv('AUTHORIZED_ANIME_HLS_FEED_URL', 'http://feed.example');
    expect(authorizedFeedUrl()).toBeUndefined();
    expect(authorizedHlsProvider.enabled).toBe(false);
    vi.stubEnv('AUTHORIZED_ANIME_HLS_FEED_URL', 'https://feed.example/resolve');
    vi.stubEnv('AUTHORIZED_ANIME_HLS_FEED_TOKEN', 'test-token');
    const fetchMock = vi.fn().mockResolvedValue(Response.json(feed));
    vi.stubGlobal('fetch', fetchMock);
    expect((await authorizedHlsProvider.getSources(request)).sources).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith('https://feed.example/resolve', expect.objectContaining({
      redirect: 'error', headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
      body: JSON.stringify({ anilistId: 123, malId: 456, season: 2, episode: 3 }),
    }));
    expect((await authorizedHlsProvider.getSources({ mediaType: 'anime', title: 'Unknown' })).sources).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
