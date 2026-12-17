import { resolveAnikoto } from '@/lib/scraper/anikoto';
import { resolveAnimeCrossMapping } from '../anime-metadata';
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

export const animeHlsProvider: StreamingProvider = {
  id: 'anime-hls',
  name: 'Pokayori Anime HLS',
  get enabled() {
    return getStreamingConfig().animeHlsEnabled;
  },
  priority: 5,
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
      return { provider: 'anime-hls', sources: [], subtitles: [], audioTracks: [] };
    }
    if (!request.title && !request.anilistId && !request.malId) {
      throw new StreamingError('INVALID_REQUEST', 'Anime streaming requires a title, AniList ID, or MAL ID.', {
        provider: 'anime-hls',
        statusCode: 400,
      });
    }

    // Optional fast cross-ID enrichment via ARM/AniZip when MAL ID is missing;
    // failures or timeouts never block playback.
    let resolvedMalId = request.malId;
    if (!resolvedMalId && request.anilistId) {
      const mapped = await resolveAnimeCrossMapping(
        { anilistId: request.anilistId },
        { timeoutMs: 2_500 }
      ).catch(() => null);
      if (mapped?.malId) {
        resolvedMalId = mapped.malId;
      }
    }

    const resolved = await resolveAnikoto(
      request.title ?? '',
      request.episode ?? 1,
      undefined,
      resolvedMalId
    );

    if (!resolved) {
      return { provider: 'anime-hls', sources: [], subtitles: [], audioTracks: [] };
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
        id: `anime-hls-${i}`,
        provider: 'Pokayori Anime HLS',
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
          id: `audio-${audioLang}`,
          language: audioLang,
          label: isDub ? 'English (Dub)' : 'Japanese (Sub)',
          isDefault: !isDub,
        });
      }

      for (let j = 0; j < (opt.tracks?.length ?? 0); j += 1) {
        const sub = opt.tracks![j];
        if (!sub.src) continue;
        subtitles.push({
          id: `anime-sub-${i}-${j}`,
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
        `Requested ${request.preferredLanguage} audio is not available on AniKoto for this episode.`,
        { provider: 'anime-hls', statusCode: 404 }
      );
    }

    return {
      provider: 'anime-hls',
      sources,
      subtitles,
      audioTracks,
    };
  },

  async checkHealth(): Promise<ProviderHealth> {
    return {
      status: this.enabled ? 'healthy' : 'unavailable',
      checkedAt: Date.now(),
      reason: this.enabled ? 'HLS anime resolver active' : 'Disabled via ANIME_HLS_ENABLED',
    };
  },
};
