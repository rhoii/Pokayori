import { useEffect, useState } from 'react';
import type { EpisodeInfo } from './EpisodePicker';

interface TvSeason {
  number: number;
  name: string;
  episodeCount: number;
}

interface TvEpisode {
  number: number;
  name: string;
  still: string | null;
  airDate: string | null;
  runtime?: number | null;
  overview?: string | null;
}

export interface EpisodeMetadata {
  episodes: EpisodeInfo[];
  total: number | null;
}

export function useWatchEpisodes({
  anime, animeFormat, tvId, aniId, malId, season, enabled, cache,
}: {
  anime: boolean;
  animeFormat?: string | null;
  tvId: number | null;
  aniId: number | null;
  malId: number | null;
  season: number;
  enabled: boolean;
  cache?: Map<string, EpisodeMetadata>;
}) {
  const params = new URLSearchParams();
  if (aniId) params.set('anilistId', String(aniId));
  if (malId) params.set('malId', String(malId));
  if (anime && (animeFormat === 'SPECIAL' || animeFormat === 'OVA' || animeFormat === 'ONA')) {
    params.set('format', animeFormat);
  }
  const url = enabled && anime && (aniId || malId)
    ? `/api/anime/episodes?${params}`
    : enabled && tvId ? `/api/tmdb/tv?id=${tvId}&season=${season}` : null;

  const [metadata, setMetadata] = useState<Record<string, EpisodeMetadata>>({});
  const [seasons, setSeasons] = useState<TvSeason[]>([]);

  useEffect(() => {
    if (!url || metadata[url] || cache?.has(url)) return;
    const controller = new AbortController();
    async function load(requestUrl: string) {
      let episodes: EpisodeInfo[] = [];
      let total: number | null = null;
      try {
        let response = await fetch(requestUrl, { signal: controller.signal }).catch((error: unknown) => {
          if (!anime || controller.signal.aborted) throw error;
          return fetch(requestUrl, { signal: controller.signal });
        });
        // A temporary AniZip failure can return an empty list. Retry the
        // metadata once before caching it; playback does not depend on this.
        if (anime && !controller.signal.aborted) {
          const data = response.ok ? await response.clone().json().catch(() => null) : null;
          if (!response.ok || !Array.isArray(data?.episodes) || data.episodes.length === 0) {
            response = await fetch(requestUrl, { signal: controller.signal });
          }
        }
        if (response.ok) {
          const data = await response.json();
          if (controller.signal.aborted) return;
          if (anime) {
            episodes = Array.isArray(data?.episodes) ? data.episodes : [];
            total = data?.totalEpisodes || null;
          } else {
            const tvEpisodes: TvEpisode[] = Array.isArray(data?.episodes) ? data.episodes : [];
            const tvSeasons: TvSeason[] = Array.isArray(data?.seasons) ? data.seasons : [];
            if (tvSeasons.length) setSeasons(tvSeasons);
            episodes = tvEpisodes.map(({ number, name, still, airDate, runtime, overview }) => ({ number, title: name, image: still, airDate, runtime, overview }));
            total = tvSeasons.find((item) => item.number === season)?.episodeCount || null;
          }
        }
      } catch {
        // Episode metadata can fail independently of playback.
      }
      if (controller.signal.aborted) return;
      const valid = episodes.filter((entry) => Number.isSafeInteger(entry.number) && entry.number > 0);
      if (!Number.isSafeInteger(total) || (total ?? 0) < 1) total = null;
      for (const entry of valid) total = Math.max(total ?? 0, entry.number);
      const result = { episodes: valid, total };
      cache?.set(requestUrl, result);
      setMetadata((current) => ({ ...current, [requestUrl]: result }));
    }
    void load(url);
    return () => controller.abort();
  }, [anime, cache, metadata, season, url]);

  return {
    seasons,
    episodeMetadata: url ? metadata[url] ?? cache?.get(url) : undefined,
    metadataLoading: Boolean(url && !metadata[url] && !cache?.has(url)),
  };
}
