import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkCineProHealth,
  clearCineProCache,
  fetchCineProSources,
  normalizeOmssResponse,
} from './cinepro';

describe('CinePro Core OMSS client', () => {
  const originalUrl = process.env.CINEPRO_API_URL;
  const originalToken = process.env.CINEPRO_API_TOKEN;

  beforeEach(() => {
    clearCineProCache();
    delete process.env.CINEPRO_API_URL;
    delete process.env.CINEPRO_API_TOKEN;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (originalUrl !== undefined) process.env.CINEPRO_API_URL = originalUrl;
    else delete process.env.CINEPRO_API_URL;
    if (originalToken !== undefined) process.env.CINEPRO_API_TOKEN = originalToken;
    else delete process.env.CINEPRO_API_TOKEN;
  });

  it('reports backendConfigured=false when CINEPRO_API_URL is unset', async () => {
    const res = await fetchCineProSources({ type: 'movie', id: 27205 });
    expect(res.backendConfigured).toBe(false);
    expect(res.sources).toEqual([]);
  });

  it('normalizes OMSS sources and subtitles through the local proxy with English first', () => {
    const res = normalizeOmssResponse(
      {
        sources: [
          {
            url: '/v1/proxy?data=abc',
            type: 'hls',
            quality: '1080p',
            provider: 'ProviderA',
          },
          {
            url: 'https://cdn.example.com/video.mp4',
            format: 'mp4',
            quality: '720p',
            provider: 'ProviderB',
          },
        ],
        subtitles: [
          { url: 'https://subs.example.com/es.vtt', label: 'Spanish' },
          { url: 'https://subs.example.com/en.vtt', label: 'English', default: true },
        ],
      },
      'http://127.0.0.1:4000'
    );

    expect(res.sources).toHaveLength(2);
    expect(res.sources[0]).toMatchObject({
      type: 'hls',
      label: 'ProviderA · 1080p',
      url: '/api/cinepro/proxy?url=http%3A%2F%2F127.0.0.1%3A4000%2Fv1%2Fproxy%3Fdata%3Dabc',
    });
    expect(res.sources[1]).toMatchObject({
      type: 'mp4',
      label: 'ProviderB · 720p',
    });
    expect(res.subtitles[0]?.label).toBe('English');
  });

  it('calls verified OMSS v1 TV endpoint with Bearer token and caches successful responses', async () => {
    process.env.CINEPRO_API_URL = 'http://127.0.0.1:4000';
    process.env.CINEPRO_API_TOKEN = 'secret-token';

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          sources: [
            { url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', type: 'hls', provider: 'Mux' },
          ],
          subtitles: [],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchCineProSources({ type: 'tv', id: 1399, season: 1, episode: 2 });
    const second = await fetchCineProSources({ type: 'tv', id: 1399, season: 1, episode: 2 });

    expect(first.sources).toHaveLength(1);
    expect(second.sources).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:4000/v1/tv/1399/seasons/1/episodes/2',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer secret-token' }),
      })
    );
  });

  it('checks /v1 health and version endpoint', async () => {
    process.env.CINEPRO_API_URL = 'http://127.0.0.1:4000';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ status: 'operational', version: '1.0.0', endpoints: { movie: '/v1/movies/{id}' } }),
          { status: 200 }
        )
      )
    );

    const health = await checkCineProHealth();
    expect(health).toEqual({
      ok: true,
      configured: true,
      status: 'operational',
      version: '1.0.0',
      endpoints: { movie: '/v1/movies/{id}' },
    });
  });
});
