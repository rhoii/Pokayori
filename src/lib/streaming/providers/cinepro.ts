import { checkCineProHealth, fetchCineProSources, getCineProBaseUrl } from '@/lib/media/cinepro';
import type {
  ProviderHealth,
  StreamingProvider,
  StreamingRequest,
  StreamingResponse,
} from '../types';
import { getStreamingConfig } from '../config';
import { StreamingError } from '../errors';

export const cineproProvider: StreamingProvider = {
  id: 'cinepro',
  name: 'CinePro Core',
  get enabled() {
    return getStreamingConfig().cineproEnabled && Boolean(getCineProBaseUrl());
  },
  priority: 20,
  capabilities: {
    movies: true,
    tv: true,
    anime: false,
    hls: true,
    mp4: true,
    subtitles: true,
    multipleAudio: false,
  },

  async getSources(request: StreamingRequest): Promise<StreamingResponse> {
    if (!request.tmdbId) {
      throw new StreamingError('INVALID_REQUEST', 'CinePro Core requires a TMDB ID.', {
        provider: 'cinepro',
        statusCode: 400,
      });
    }
    if (request.mediaType !== 'movie' && request.mediaType !== 'tv') {
      return { provider: 'cinepro', sources: [], subtitles: [], audioTracks: [] };
    }

    const res = await fetchCineProSources({
      type: request.mediaType,
      id: request.tmdbId,
      season: request.season,
      episode: request.episode,
    });

    if (!res.backendConfigured) {
      throw new StreamingError('PROVIDER_UNAVAILABLE', 'CinePro Core backend is not configured.', {
        provider: 'cinepro',
        statusCode: 503,
      });
    }
    if (res.error && res.sources.length === 0) {
      throw new StreamingError('UPSTREAM_ERROR', res.error, {
        provider: 'cinepro',
        statusCode: 502,
      });
    }

    return {
      provider: 'cinepro',
      sources: res.sources
        .filter((s) => s.type === 'hls')
        .map((s) => ({
          id: s.id,
          provider: s.provider || 'CinePro Core',
          url: s.url,
          type: 'hls' as const,
          quality: s.quality,
          label: s.label,
        })),
      subtitles: res.subtitles.map((sub, idx) => ({
        id: `cinepro-sub-${idx}`,
        url: sub.url,
        language: sub.lang || 'en',
        label: sub.label,
        format: 'vtt',
        isDefault: sub.default,
      })),
      audioTracks: [],
    };
  },

  async checkHealth(): Promise<ProviderHealth> {
    if (!this.enabled) {
      return {
        status: 'unavailable',
        checkedAt: Date.now(),
        reason: 'Temporarily unavailable (upstream scrapers returned 0 sources; set CINEPRO_ENABLED=true to re-enable)',
      };
    }
    const started = Date.now();
    if (!getCineProBaseUrl()) {
      return {
        status: 'unavailable',
        checkedAt: Date.now(),
        reason: 'CINEPRO_API_URL is not configured',
      };
    }
    const health = await checkCineProHealth();
    return {
      status: health.ok ? 'healthy' : 'unavailable',
      latencyMs: Date.now() - started,
      checkedAt: Date.now(),
      ...(health.error ? { reason: health.error } : {}),
    };
  },
};
