'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ArtHlsPlayer } from './ArtHlsPlayer';
import { useOptionalShelf } from '@/lib/store/shelfStore';
import type { StoryItem } from '@/types/story';
import type { CineProLookupResult } from '@/lib/media/cinepro';

interface CineProPlayerProps {
  story: StoryItem;
  tmdbId: number;
  season: number;
  episode: number;
  maxEpisode: number;
  onSelect: (season: number, episode: number) => void;
  onSwitchServer?: () => void;
  hideEpisodeBar?: boolean;
}

export function CineProPlayer({
  story,
  tmdbId,
  season,
  episode,
  maxEpisode,
  onSelect,
  onSwitchServer,
  hideEpisodeBar = false,
}: CineProPlayerProps) {
  const shelf = useOptionalShelf();
  const [data, setData] = useState<CineProLookupResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoNext, setAutoNext] = useState(true);
  const [attempt, setAttempt] = useState(0);

  const isTv = story.mediaType === 'tv';
  const resumeKey = `pokayori:cinepro:${story.id}:s${season}:e${episode}`;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setData(null);

    const params = new URLSearchParams({
      type: isTv ? 'tv' : 'movie',
      id: String(tmdbId),
      ...(isTv ? { season: String(season), episode: String(episode) } : {}),
    });

    fetch(`/api/cinepro?${params.toString()}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => res.json() as Promise<CineProLookupResult>)
      .then((payload) => {
        setData(payload);
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setData({
          sources: [],
          subtitles: [],
          backendConfigured: true,
          error: 'Could not reach Pokayori stream API.',
        });
        setLoading(false);
      });

    return () => controller.abort();
  }, [isTv, tmdbId, season, episode, attempt]);

  const handleWatchStarted = useCallback(() => {
    shelf?.upsertFromStory(story, 'in_progress');
  }, [story, shelf]);

  const handleEnded = useCallback(() => {
    if (isTv && episode < maxEpisode) {
      onSelect(season, episode + 1);
    }
  }, [isTv, episode, maxEpisode, onSelect, season]);

  return (
    <div className="space-y-4">
      {isTv && !hideEpisodeBar && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="inline-flex items-center gap-2">
            <span className="text-muted">Season</span>
            <input
              aria-label="Season"
              className="w-16 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-ink"
              type="number"
              min={1}
              max={999}
              value={season}
              onChange={(e) => e.target.validity.valid && onSelect(+e.target.value || 1, 1)}
            />
          </label>
          <Button
            variant="secondary"
            size="sm"
            disabled={episode <= 1}
            onClick={() => onSelect(season, episode - 1)}
          >
            Previous
          </Button>
          <label className="inline-flex items-center gap-2">
            <span className="text-muted">Episode</span>
            <input
              aria-label="Episode"
              className="w-20 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-ink"
              type="number"
              min={1}
              max={maxEpisode}
              value={episode}
              onChange={(e) => e.target.validity.valid && onSelect(season, +e.target.value || 1)}
            />
          </label>
          <Button
            variant="secondary"
            size="sm"
            disabled={episode >= maxEpisode}
            onClick={() => onSelect(season, episode + 1)}
          >
            Next
          </Button>
          <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={autoNext}
              onChange={(e) => setAutoNext(e.target.checked)}
              className="accent-accent"
            />
            Auto next episode
          </label>
        </div>
      )}

      {loading ? (
        <div
          role="status"
          aria-label="Loading stream"
          className="flex aspect-video w-full flex-col items-center justify-center gap-3.5 rounded-2xl border border-border bg-surface px-6 text-center"
        >
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-border border-t-accent" />
          <div className="space-y-1">
            <p className="font-display text-base font-medium text-ink line-clamp-1">
              {story.title}
            </p>
            <p className="text-xs tracking-wide text-muted">
              Preparing <span className="font-medium text-accent">{isTv ? `S${season} · Episode ${episode}` : 'stream'}</span>…
            </p>
          </div>
        </div>
      ) : data && data.sources.length > 0 ? (
        <ArtHlsPlayer
          title={isTv ? `${story.title} · S${season}E${episode}` : story.title}
          poster={story.bannerImage ?? story.coverImage}
          sources={data.sources}
          subtitles={data.subtitles}
          resumeKey={resumeKey}
          autoNext={autoNext}
          onEnded={handleEnded}
          onWatchStarted={handleWatchStarted}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : (
        <div
          role="status"
          className="animate-pk-fade flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface p-6 text-center"
        >
          <h3 className="font-display text-lg font-semibold text-ink">
            No direct stream available from CinePro Core
          </h3>
          <p className="max-w-md text-xs text-muted">
            CinePro Core did not return a playable HLS/MP4 source for this title right now. You can retry or switch to another server.
          </p>
          {(data?.error || data?.code) && (
            <details className="max-w-md rounded-xl border border-border bg-bg px-3.5 py-2 text-left text-xs text-muted">
              <summary className="cursor-pointer font-medium text-ink">Technical diagnostics</summary>
              <p className="mt-1.5 break-words">
                {data.code ? `[${data.code}] ` : ''}
                {data.error}
              </p>
            </details>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
            {onSwitchServer && (
              <Button variant="secondary" size="sm" onClick={onSwitchServer}>
                Change server (Sadaharu)
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
