import { resolveMiruro } from '@/lib/scraper/miruro';
import type {
  AudioTrack,
  ProviderHealth,
  StreamingProvider,
  StreamingRequest,
  StreamingResponse,
  StreamingSource,
  SubtitleTrack,
} from '../types';
import { getStreamingConfig } from '../config';
import { StreamingError } from '../errors';

export const miruroHlsProvider: StreamingProvider = {
  id: 'miruro-hls',
  name: 'Miruro Anime HLS',
  get enabled() {
    return getStreamingConfig().miruroHlsEnabled;
  },
  priority: 15,
  capabilities: {
    movies: false,
    tv: false,
    anime: true,
    hls: true,
    mp4: false,
    subtitles: true,
    multipleAudio: true,
  },

  async getSources(request: StreamingRequest): Promise<StreamingResponse> {
    if (request.mediaType !== 'anime') {
      return { provider: 'miruro-hls', sources: [], subtitles: [], audioTracks: [] };
    }
    if (!request.title && !request.anilistId && !request.malId) {
      throw new StreamingError(
        'INVALID_CONFIGURATION',
        'Miruro Anime HLS requires a title, AniList ID, or MAL ID.',
        { provider: 'miruro-hls', statusCode: 400 }
      );
    }

    const resolved = await resolveMiruro(
      request.title ?? '',
      request.episode ?? 1,
      request.anilistId,
      request.malId
    );

    if (!resolved) {
      return { provider: 'miruro-hls', sources: [], subtitles: [], audioTracks: [] };
    }

    const sources: StreamingSource[] = [];
    const subtitles: SubtitleTrack[] = [];
    const audioTracks: AudioTrack[] = [];
    const seenAudio = new Set<string>();

    for (let i = 0; i < resolved.options.length; i += 1) {
      const opt = resolved.options[i];
      if (!opt.url || !opt.hls) continue;
      const isDub = /dub/i.test(opt.label);
      const audioLang = isDub ? 'en' : 'ja';

      // Respect requested language strictly — never silently switch dub <-> sub
      if (request.preferredLanguage) {
        const wantDub = /^dub|en/i.test(request.preferredLanguage);
        if (wantDub !== isDub) continue;
      }

      sources.push({
        id: `miruro-hls-${i}`,
        provider: 'Miruro Anime HLS',
        url: opt.url,
        type: 'hls',
        quality: 'Auto',
        language: audioLang,
        label: opt.label,
        isMasterPlaylist: true,
      });

      if (!seenAudio.has(audioLang)) {
        seenAudio.add(audioLang);
        audioTracks.push({
          id: `miruro-audio-${audioLang}`,
          language: audioLang,
          label: isDub ? 'English (Dub)' : 'Japanese (Sub)',
          isDefault: !isDub,
        });
      }

      for (let j = 0; j < (opt.tracks?.length ?? 0); j += 1) {
        const sub = opt.tracks![j];
        if (!sub.src) continue;
        subtitles.push({
          id: `miruro-sub-${i}-${j}`,
          url: sub.src,
          language: /^english/i.test(sub.label) ? 'en' : 'und',
          label: sub.label || 'Subtitles',
          format: 'vtt',
          isDefault: /^english/i.test(sub.label),
        });
      }
    }

    if (request.preferredLanguage && sources.length === 0 && resolved.options.some((o) => o.hls)) {
      throw new StreamingError(
        'LANGUAGE_UNAVAILABLE',
        `Requested ${request.preferredLanguage} audio is not available on Miruro for this episode.`,
        { provider: 'miruro-hls', statusCode: 404 }
      );
    }

    return {
      provider: 'miruro-hls',
      sources,
      subtitles,
      audioTracks,
    };
  },

  async checkHealth(): Promise<ProviderHealth> {
    return {
      status: this.enabled ? 'healthy' : 'unavailable',
      checkedAt: Date.now(),
      reason: this.enabled
        ? 'Miruro API v2.0 HLS resolver active'
        : 'Disabled via MIRURO_HLS_ENABLED',
    };
  },
};
