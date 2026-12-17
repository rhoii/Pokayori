import { bingeApiUrl } from '@/lib/media/providers';
import type {
  ProviderHealth,
  StreamingProvider,
  StreamingRequest,
  StreamingResponse,
} from '../types';
import { getStreamingConfig } from '../config';

/**
 * Preserved BingeBang integration.
 * BingeBang operates as a TMDB-driven embedded player rather than a raw .m3u8 API,
 * so it sits alongside HLS-first providers as an independently configurable fallback.
 */
export const bingebangProvider: StreamingProvider = {
  id: 'bingebang',
  name: 'BingeBang',
  get enabled() {
    return getStreamingConfig().bingebangEnabled;
  },
  priority: 5,
  capabilities: {
    movies: true,
    tv: true,
    anime: false,
    hls: false,
    mp4: false,
    subtitles: true,
    multipleAudio: false,
    embedOnly: true,
  },

  async getSources(request: StreamingRequest): Promise<StreamingResponse> {
    if (!request.tmdbId || (request.mediaType !== 'movie' && request.mediaType !== 'tv')) {
      return { provider: 'bingebang', sources: [], subtitles: [], audioTracks: [] };
    }
    const url = bingeApiUrl(
      request.mediaType,
      request.tmdbId,
      request.season ?? 1,
      request.episode ?? 1
    );
    return {
      provider: 'bingebang',
      sources: [],
      subtitles: [],
      audioTracks: [],
      embedUrl: url,
    };
  },

  async checkHealth(): Promise<ProviderHealth> {
    return {
      status: this.enabled ? 'healthy' : 'unavailable',
      checkedAt: Date.now(),
      reason: this.enabled ? 'Configured embed fallback' : 'Disabled via BINGEBANG_ENABLED',
    };
  },
};
