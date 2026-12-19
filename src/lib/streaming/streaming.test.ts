import { afterEach, describe, expect, it, vi } from 'vitest';
import * as miruroScraper from '@/lib/scraper/miruro';
import * as anikotoScraper from '@/lib/scraper/anikoto';
import { miruroHlsProvider } from './providers/miruro-hls';
import { animeHlsProvider } from './providers/anime-hls';
import { ProviderManager } from './provider-manager';
import { StreamingCache } from './cache';
import { ProviderHealthMonitor } from './health-monitor';
import { resolveWithFallback } from './fallback-manager';
import {
  calculatePrequelEpisodeOffset,
  diceCoefficient,
  extractCourOrPartNumber,
  extractExplicitSeasonNumber,
  isSafeAnimeTitleMatch,
  matchEpisodeEntry,
  scoreAnimeTitleMatch,
} from './anime-matcher';
import {
  clearAnimeCrossMappingCache,
  normalizeCrossMapping,
  resolveAnimeCrossMapping,
} from './anime-metadata';
import { normalizeStreamingResponse } from './source-normalizer';
import {
  detectStreamFormat,
  isStrictHlsSource,
  isValidHlsManifestText,
  validateStreamingRequest,
} from './source-validator';
import type { StreamingProvider, StreamingResponse } from './types';

function makeMockProvider(
  overrides: Partial<StreamingProvider> & { id: string; name: string }
): StreamingProvider {
  return {
    enabled: true,
    priority: 10,
    capabilities: {
      movies: true,
      tv: true,
      anime: false,
      hls: true,
      mp4: true,
      subtitles: true,
      multipleAudio: false,
    },
    getSources: vi.fn(async () => ({
      provider: overrides.id,
      sources: [],
      subtitles: [],
      audioTracks: [],
    })),
    checkHealth: vi.fn(async () => ({
      status: 'healthy' as const,
      latencyMs: 42,
      checkedAt: Date.now(),
    })),
    ...overrides,
  };
}

describe('Multi-Provider Streaming Engine', () => {
  it('validates streaming requests and rejects missing identifiers or invalid mediaType', () => {
    expect(validateStreamingRequest({ mediaType: 'podcast', tmdbId: 10 }).ok).toBe(false);
    expect(validateStreamingRequest({ mediaType: 'movie' }).ok).toBe(false);
    const valid = validateStreamingRequest({
      mediaType: 'tv',
      tmdbId: '1399',
      season: '1',
      episode: '2',
      preferredProvider: 'CinePro',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.request.tmdbId).toBe(1399);
      expect(valid.request.season).toBe(1);
      expect(valid.request.episode).toBe(2);
      expect(valid.request.preferredProvider).toBe('cinepro');
    }
  });

  it('prioritizes adaptive HLS master -> single HLS -> MP4 and never mislabels MP4 as HLS', () => {
    expect(detectStreamFormat('https://cdn.example.com/movie.mp4', 'hls')).toBe('mp4');
    expect(detectStreamFormat('https://cdn.example.com/master.m3u8')).toBe('hls');

    const normalized = normalizeStreamingResponse({
      provider: 'mock',
      sources: [
        { id: '1', provider: 'mock', url: 'https://cdn.example.com/video.mp4', type: 'hls', quality: '1080p' },
        { id: '2', provider: 'mock', url: 'https://cdn.example.com/720.m3u8', type: 'hls', quality: '720p' },
        { id: '3', provider: 'mock', url: 'https://cdn.example.com/master.m3u8', type: 'hls', quality: 'Auto', isMasterPlaylist: true },
        { id: '4', provider: 'mock', url: 'https://cdn.example.com/expired.m3u8', type: 'hls', expiresAt: Date.now() - 5000 },
      ],
      subtitles: [
        { id: 's1', url: 'https://cdn.example.com/es.vtt', language: 'es', label: 'Spanish', format: 'vtt' },
        { id: 's2', url: 'https://cdn.example.com/en.vtt', language: 'en', label: 'English', format: 'vtt', isDefault: true },
      ],
      audioTracks: [],
    });

    // Expired stream filtered out; sorted Master HLS -> Single HLS -> MP4
    expect(normalized.sources.map((s) => s.id)).toEqual(['3', '2', '1']);
    expect(normalized.sources[2].type).toBe('mp4');
    expect(normalized.subtitles[0].language).toBe('en');
  });

  it('never serves expired signed URLs from StreamingCache', () => {
    const cache = new StreamingCache(60_000, 10);
    const key = cache.buildKey('mock', { mediaType: 'movie', tmdbId: 100 });
    const soonExpiring: StreamingResponse = {
      provider: 'mock',
      sources: [
        {
          id: 's1',
          provider: 'mock',
          url: 'https://cdn.example.com/stream.m3u8',
          type: 'hls',
          expiresAt: Date.now() + 10_000, // inside 30s safety margin
        },
      ],
      subtitles: [],
      audioTracks: [],
    };
    cache.set(key, soonExpiring);
    expect(cache.get(key)).toBeNull();
  });

  it('automatically falls back to the next healthy provider when primary fails and caches result', async () => {
    const failingPrimary = makeMockProvider({
      id: 'primary',
      name: 'Primary HLS',
      priority: 1,
      getSources: vi.fn(async () => {
        throw new Error('Upstream 503');
      }),
    });

    const healthyBackup = makeMockProvider({
      id: 'backup',
      name: 'Backup HLS',
      priority: 2,
      getSources: vi.fn(async (): Promise<StreamingResponse> => ({
        provider: 'backup',
        sources: [
          {
            id: 'b1',
            provider: 'Backup HLS',
            url: 'https://cdn.example.com/backup/master.m3u8',
            type: 'hls',
            quality: 'Auto',
          },
        ],
        subtitles: [],
        audioTracks: [],
      })),
    });

    const manager = new ProviderManager([failingPrimary, healthyBackup]);
    const res1 = await manager.resolveSources({ mediaType: 'movie', tmdbId: 550 });

    expect(res1.ok).toBe(true);
    expect(res1.response?.provider).toBe('backup');
    expect(res1.attempts).toHaveLength(2);
    expect(res1.attempts[0]).toMatchObject({ provider: 'primary', ok: false });
    expect(res1.attempts[1]).toMatchObject({ provider: 'backup', ok: true, sourceCount: 1 });

    // Second request for backup hits cache cleanly
    const res2 = await manager.resolveSources({
      mediaType: 'movie',
      tmdbId: 550,
      preferredProvider: 'backup',
    });
    expect(res2.ok).toBe(true);
    expect(res2.fromCache).toBe(true);
    expect(healthyBackup.getSources).toHaveBeenCalledTimes(1);
  });

  it('enforces #EXTM3U manifest validation, strict HLS filtering, and separate Anime vs Movie/TV registries', async () => {
    expect(isValidHlsManifestText('#EXTM3U\n#EXT-X-VERSION:3\n')).toBe(true);
    expect(isValidHlsManifestText('\uFEFF#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000')).toBe(true);
    expect(isValidHlsManifestText('<!DOCTYPE html><html>Error</html>')).toBe(false);

    expect(
      isStrictHlsSource({
        id: 'ok',
        provider: 'test',
        url: 'https://cdn.example.com/signed-manifest?token=abc',
        type: 'hls',
      })
    ).toBe(true);
    expect(
      isStrictHlsSource({
        id: 'mp4',
        provider: 'test',
        url: 'https://cdn.example.com/video.mp4',
        type: 'hls',
      })
    ).toBe(false);

    const animeOnly = makeMockProvider({
      id: 'anime-only',
      name: 'Anime HLS',
      capabilities: {
        movies: false,
        tv: false,
        anime: true,
        hls: true,
        mp4: false,
        subtitles: true,
        multipleAudio: true,
      },
    });
    const embedFallback = makeMockProvider({
      id: 'embed-only',
      name: 'Embed Fallback',
      capabilities: {
        movies: true,
        tv: true,
        anime: false,
        hls: false,
        mp4: false,
        subtitles: false,
        multipleAudio: false,
        embedOnly: true,
      },
      getSources: vi.fn(async () => ({
        provider: 'embed-only',
        sources: [],
        subtitles: [],
        audioTracks: [],
        embedUrl: 'https://example.com/embed/1',
      })),
    });

    const mgr = new ProviderManager([animeOnly, embedFallback]);
    expect(mgr.animeRegistry.listAll().map((p) => p.id)).toEqual(['anime-only']);
    expect(mgr.movieTvRegistry.listAll().map((p) => p.id)).toEqual(['embed-only']);

    // hlsOnly excludes embed-only providers cleanly
    const strictResult = await mgr.resolveSources(
      { mediaType: 'movie', tmdbId: 550 },
      undefined,
      { hlsOnly: true }
    );
    expect(strictResult.ok).toBe(false);
    expect(strictResult.attempts).toHaveLength(0);
    expect(strictResult.errorCode).toBe('ALL_PROVIDERS_FAILED');
  });

  it('registers AniKoto primary and Miruro secondary (both enabled) in the default anime HLS registry', () => {
    const defaultMgr = new ProviderManager();
    const animeProviders = defaultMgr.animeRegistry.listAll();
    expect(animeProviders.map((p) => p.id)).toEqual(['anime-hls', 'miruro-hls', 'authorized-hls']);
    expect(animeProviders.slice(0, 2).every((p) => p.enabled && p.capabilities.hls && !p.capabilities.embedOnly)).toBe(true);
    expect(defaultMgr.movieTvRegistry.listAll().map((p) => p.id)).toEqual(['bingebang', 'cinepro']);
  });

  it('prevents cross-season anime title mismatches via strict season matching', () => {
    expect(extractExplicitSeasonNumber("Frieren: Beyond Journey's End")).toBe(0);
    expect(extractExplicitSeasonNumber('Frieren: Beyond Journey\'s End Season 2')).toBe(2);
    expect(extractExplicitSeasonNumber('Sousou no Frieren 3rd Season')).toBe(3);

    expect(isSafeAnimeTitleMatch('Frieren: Beyond Journey\'s End', 'Frieren: Beyond Journey\'s End')).toBe(true);
    expect(
      isSafeAnimeTitleMatch('Frieren: Beyond Journey\'s End', 'Frieren: Beyond Journey\'s End Season 2')
    ).toBe(false);
    expect(
      isSafeAnimeTitleMatch('Frieren: Beyond Journey\'s End Season 2', 'Frieren: Beyond Journey\'s End Season 2')
    ).toBe(true);
  });

  it('enforces bounded overall deadline and never retries the same provider twice in one cycle', async () => {
    const slowProvider = makeMockProvider({
      id: 'slow-p',
      name: 'Slow',
      priority: 5,
      getSources: vi.fn(
        (_req, signal) =>
          new Promise<StreamingResponse>((_resolve, reject) => {
            signal?.addEventListener('abort', () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
          })
      ),
    });
    const backupProvider = makeMockProvider({
      id: 'backup-p',
      name: 'Backup',
      priority: 10,
      getSources: vi.fn(async () => ({
        provider: 'backup-p',
        sources: [{ id: 's1', provider: 'Backup', url: 'https://cdn.example.com/ok.m3u8', type: 'hls' as const }],
        subtitles: [],
        audioTracks: [],
      })),
    });

    const result = await resolveWithFallback(
      [slowProvider, slowProvider, backupProvider],
      { mediaType: 'movie', tmdbId: 550 },
      new StreamingCache(60_000, 10),
      new ProviderHealthMonitor(),
      undefined,
      { providerTimeoutMs: 60, overallDeadlineMs: 500 }
    );

    expect(result.ok).toBe(true);
    expect(result.response?.provider).toBe('backup-p');
    expect(slowProvider.getSources).toHaveBeenCalledTimes(1);
    expect(result.attempts[0]).toMatchObject({
      provider: 'slow-p',
      ok: false,
      errorCode: 'PROVIDER_TIMEOUT',
    });
  });

  it('tracks rolling EWMA latency (0.7 * prev + 0.3 * current) in ProviderHealthMonitor', () => {
    const monitor = new ProviderHealthMonitor();
    monitor.recordSuccess('anime-hls', 1000);
    expect(monitor.getHealth('anime-hls').latencyMs).toBe(1000);

    // 1000 * 0.7 + 2000 * 0.3 = 1300
    monitor.recordSuccess('anime-hls', 2000);
    expect(monitor.getHealth('anime-hls').latencyMs).toBe(1300);

    // 1300 * 0.7 + 500 * 0.3 = 1060
    monitor.recordSuccess('anime-hls', 500);
    expect(monitor.getHealth('anime-hls').latencyMs).toBe(1060);
    expect(monitor.getHealth('anime-hls').status).toBe('healthy');
  });

  it('normalizes ARM + AniZip cross-mapping and degrades gracefully on upstream failure', async () => {
    clearAnimeCrossMappingCache();
    const mapped = normalizeCrossMapping(
      { anilist: 154587, myanimelist: 52991, themoviedb: 209867, thetvdb: 424536, imdb: 'tt22248376' },
      {
        titles: { en: "Frieren: Beyond Journey's End", 'x-jat': 'Sousou no Frieren' },
        episodeCount: 28,
        specialCount: 1,
        episodes: {
          '1': { episodeNumber: 1, absoluteEpisodeNumber: 1, title: { en: "The Journey's End" }, runtime: 25 },
          S1: { episodeNumber: 1, title: { en: 'Special Recap' } },
        },
      }
    );
    expect(mapped).not.toBeNull();
    expect(mapped?.malId).toBe(52991);
    expect(mapped?.tmdbId).toBe(209867);
    expect(mapped?.episodeCount).toBe(28);
    expect(mapped?.specialCount).toBe(1);
    expect(mapped?.episodes.filter((e) => !e.isSpecial)).toHaveLength(1);
    expect(mapped?.episodes.filter((e) => e.isSpecial)).toHaveLength(1);

    // Aborted signal returns null immediately without throwing
    const ac = new AbortController();
    ac.abort();
    const failed = await resolveAnimeCrossMapping({ anilistId: 999999 }, { signal: ac.signal });
    expect(failed).toBeNull();
  });

  it('handles long-running anime (Gintama, One Piece, Bleach, Naruto), split-cour, movies, specials, and confirmed IDs', () => {
    // Dice similarity & movie vs TV penalty
    expect(diceCoefficient('One Piece', 'One Piece')).toBe(1);
    expect(scoreAnimeTitleMatch('One Piece', 'One Piece')).toBeGreaterThan(
      scoreAnimeTitleMatch('One Piece', 'One Piece Film: Red')
    );
    expect(isSafeAnimeTitleMatch('Naruto', 'Naruto: The Movie')).toBe(false);
    expect(isSafeAnimeTitleMatch('Gintama', 'Gintama OVA')).toBe(false);

    // Split-cour detection & mismatch protection
    expect(extractCourOrPartNumber('Bleach: Thousand-Year Blood War Part 2')).toBe(2);
    expect(
      isSafeAnimeTitleMatch(
        'Bleach: Thousand-Year Blood War',
        'Bleach: Thousand-Year Blood War Part 2'
      )
    ).toBe(false);
    expect(
      isSafeAnimeTitleMatch(
        'Bleach: Thousand-Year Blood War Part 2',
        'Bleach: Thousand-Year Blood War Part 2'
      )
    ).toBe(true);

    // Confirmed IDs never overridden by fuzzy title match
    expect(
      isSafeAnimeTitleMatch('Gintama', 'Gintama', [], {
        expected: { anilistId: 918 },
        candidate: { anilistId: 9969 },
      })
    ).toBe(false);
    expect(
      isSafeAnimeTitleMatch('Gintama', 'Gintama (2006)', [], {
        expected: { malId: 918 },
        candidate: { malId: 918 },
      })
    ).toBe(true);

    // Prequel traversal & absolute episode offset (e.g., Gintama S1 201 eps -> Gintama' Ep 1 = Abs 202)
    const graph = new Map([
      [918, { id: 918, episodes: 201, type: 'ANIME', prequelId: null }],
      [9969, { id: 9969, episodes: 51, type: 'ANIME', prequelId: 918 }],
      [15417, { id: 15417, episodes: 13, type: 'ANIME', prequelId: 9969 }],
    ]);
    expect(calculatePrequelEpisodeOffset(graph, 918)).toBe(0);
    expect(calculatePrequelEpisodeOffset(graph, 9969)).toBe(201);
    expect(calculatePrequelEpisodeOffset(graph, 15417)).toBe(252);

    // Episode matching: strict seasonal, absolute offset fallback, and special separation
    const eps = [
      { number: 1, isSpecial: true, title: 'OVA Special' },
      { number: 202, absoluteNumber: 202, isSpecial: false, title: 'Gintama Prime Ep 1' },
    ];
    expect(matchEpisodeEntry(eps, 1, { prequelOffset: 201 })?.title).toBe('Gintama Prime Ep 1');
    expect(matchEpisodeEntry(eps, 1, { special: true })?.title).toBe('OVA Special');
    expect(matchEpisodeEntry(eps, 1)?.title).toBeUndefined();
  });

  describe('AniKoto & Miruro regression and bidirectional failover checks', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('passes anilistId before malId to resolveMiruro (prevents swapped parameter regression) and never emits embed/iframe options', async () => {
      const spy = vi.spyOn(miruroScraper, 'resolveMiruro').mockResolvedValue({
        title: "Frieren: Beyond Journey's End",
        provider: 'Miruro',
        totalEpisodes: 28,
        options: [
          {
            url: '/api/hls?url=https%3A%2F%2Fhls.example.com%2Fmaster.m3u8',
            label: 'Subbed · VidStreaming',
            hls: true,
            tracks: [{ src: '/api/hls?url=https%3A%2F%2Fsubs.example.com%2Fen.vtt', label: 'English' }],
          },
          {
            url: 'https://embed.example.com/iframe/123',
            label: 'Subbed · Embed',
            hls: false,
          },
        ],
      });

      const res = await miruroHlsProvider.getSources({
        mediaType: 'anime',
        title: "Frieren: Beyond Journey's End",
        episode: 1,
        anilistId: 154587,
        malId: 52991,
        preferredLanguage: 'sub',
      });

      expect(spy).toHaveBeenCalledWith("Frieren: Beyond Journey's End", 1, 154587, 52991);
      expect(res.sources).toHaveLength(1);
      expect(res.sources[0].type).toBe('hls');
      expect(res.subtitles).toHaveLength(1);
    });

    it('strictly enforces Sub/Dub language across both AniKoto and Miruro without silent switching', async () => {
      vi.spyOn(anikotoScraper, 'resolveAnikoto').mockResolvedValue({
        title: 'Frieren',
        provider: 'Anikoto',
        link: 'https://anikoto.to/watch/frieren',
        totalEpisodes: 28,
        options: [{ url: '/api/hls?url=https%3A%2F%2Fhls.example.com%2Fsub.m3u8', label: 'Subbed · HLS', hls: true }],
      });
      vi.spyOn(miruroScraper, 'resolveMiruro').mockResolvedValue({
        title: 'Frieren',
        provider: 'Miruro',
        totalEpisodes: 28,
        options: [{ url: '/api/hls?url=https%3A%2F%2Fhls.example.com%2Fsub.m3u8', label: 'Subbed · VidStreaming', hls: true }],
      });

      await expect(
        animeHlsProvider.getSources({
          mediaType: 'anime',
          title: 'Frieren',
          episode: 1,
          anilistId: 154587,
          malId: 52991,
          preferredLanguage: 'dub',
        })
      ).rejects.toMatchObject({ code: 'LANGUAGE_UNAVAILABLE' });

      await expect(
        miruroHlsProvider.getSources({
          mediaType: 'anime',
          title: 'Frieren',
          episode: 1,
          anilistId: 154587,
          malId: 52991,
          preferredLanguage: 'dub',
        })
      ).rejects.toMatchObject({ code: 'LANGUAGE_UNAVAILABLE' });
    });

    it('automatically falls back from AniKoto to Miruro on AniKoto failure, and from Miruro to AniKoto on Miruro failure', async () => {
      // 1. Simulate AniKoto failure -> automatic fallback to Miruro
      vi.spyOn(anikotoScraper, 'resolveAnikoto').mockRejectedValueOnce(new Error('AniKoto upstream timeout'));
      vi.spyOn(miruroScraper, 'resolveMiruro').mockResolvedValueOnce({
        title: 'Frieren',
        provider: 'Miruro',
        totalEpisodes: 28,
        options: [{ url: '/api/hls?url=https%3A%2F%2Fhls.example.com%2Fmiruro.m3u8', label: 'Subbed · VidStreaming', hls: true }],
      });

      const mgr1 = new ProviderManager([animeHlsProvider, miruroHlsProvider]);
      const fallbackToMiruro = await mgr1.resolveSources({
        mediaType: 'anime',
        title: 'Frieren',
        episode: 1,
        anilistId: 154587,
        malId: 52991,
      });
      expect(fallbackToMiruro.ok).toBe(true);
      expect(fallbackToMiruro.response?.provider).toBe('miruro-hls');
      expect(fallbackToMiruro.attempts.map((a) => [a.provider, a.ok])).toEqual([
        ['anime-hls', false],
        ['miruro-hls', true],
      ]);

      // 2. Simulate Miruro failure -> automatic fallback to AniKoto
      vi.spyOn(miruroScraper, 'resolveMiruro').mockRejectedValueOnce(new Error('Miruro upstream 503'));
      vi.spyOn(anikotoScraper, 'resolveAnikoto').mockResolvedValueOnce({
        title: 'Frieren',
        provider: 'Anikoto',
        link: 'https://anikoto.to/watch/frieren',
        totalEpisodes: 28,
        options: [{ url: '/api/hls?url=https%3A%2F%2Fhls.example.com%2Fanikoto.m3u8', label: 'Subbed · HLS', hls: true }],
      });

      const mgr2 = new ProviderManager([animeHlsProvider, miruroHlsProvider]);
      const fallbackToAnikoto = await mgr2.resolveSources({
        mediaType: 'anime',
        title: 'Frieren',
        episode: 2,
        anilistId: 154587,
        malId: 52991,
        preferredProvider: 'miruro-hls',
      });
      expect(fallbackToAnikoto.ok).toBe(true);
      expect(fallbackToAnikoto.response?.provider).toBe('anime-hls');
      expect(fallbackToAnikoto.attempts.map((a) => [a.provider, a.ok])).toEqual([
        ['miruro-hls', false],
        ['anime-hls', true],
      ]);
    });
  });
});
