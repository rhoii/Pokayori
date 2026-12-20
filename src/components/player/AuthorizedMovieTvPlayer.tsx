'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useOptionalShelf } from '@/lib/store/shelfStore';
import type { MovieTvFeedResult, MovieTvIdentity } from '@/lib/media/authorizedMovieTv';
import type { StoryItem } from '@/types/story';
import { ArtHlsPlayer } from './ArtHlsPlayer';

export function AuthorizedMovieTvPlayer({ story, identity, resumeKey, autoNext, onEnded, onFallback, onPlaybackProgress, onPlaybackComplete, resumeAt, onPlaybackReady, onPlaybackPause, autoplayOnMount, onToggleFullscreen, onOpenEpisodes, screeningFullscreen }: {
  story: StoryItem;
  identity: MovieTvIdentity;
  resumeKey: string;
  autoNext: boolean;
  onEnded: () => void;
  onFallback: () => void;
  onPlaybackProgress?: (time: number, duration?: number, force?: boolean) => void;
  onPlaybackComplete?: (time: number, duration?: number) => void;
  resumeAt?: number;
  onPlaybackReady?: () => void;
  onPlaybackPause?: () => void;
  autoplayOnMount?: boolean;
  onToggleFullscreen?: () => void;
  onOpenEpisodes?: () => void;
  screeningFullscreen?: boolean;
}) {
  const shelf = useOptionalShelf();
  const [result, setResult] = useState<MovieTvFeedResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const query = new URLSearchParams({
    type: identity.type, id: String(identity.id),
    ...(identity.type === 'tv' ? { season: String(identity.season), episode: String(identity.episode) } : {}),
  }).toString();

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    const timeout = setTimeout(() => controller.abort(), 10000);
    setResult(null);
    fetch(`/api/movie-tv/authorized?${query}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Unavailable');
        return await response.json() as MovieTvFeedResult;
      })
      .then(data => { if (current) setResult(data); })
      .catch(() => {
        if (current) setResult({ sources: [], subtitles: [], error: 'Authorized playback is temporarily unavailable.' });
      })
      .finally(() => clearTimeout(timeout));
    return () => { current = false; clearTimeout(timeout); controller.abort(); };
  }, [query, attempt]);

  if (!result) return <div role="status" className="grid aspect-video place-items-center rounded-xl bg-surface text-muted">Loading stream…</div>;
  if (!result.sources.length) return (
    <div role="status" className="flex aspect-video flex-col items-center justify-center gap-3 rounded-xl bg-surface p-4 text-center">
      <p className="text-muted">{result.error || 'No authorized streams are available for this title.'}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setAttempt(n => n + 1)}>Retry</Button>
        <Button size="sm" variant="secondary" onClick={onFallback}>Use Sadaharu</Button>
      </div>
    </div>
  );
  return <ArtHlsPlayer movieTvSeeking title={story.title} poster={story.bannerImage ?? story.coverImage}
    sources={result.sources} subtitles={result.subtitles} resumeKey={resumeKey} autoNext={autoNext}
    onPlaybackProgress={onPlaybackProgress} onPlaybackComplete={onPlaybackComplete}
    resumeAt={resumeAt}
    onPlaybackReady={onPlaybackReady}
    onPlaybackPause={onPlaybackPause}
    autoplayOnMount={autoplayOnMount}
    onToggleFullscreen={onToggleFullscreen} onOpenEpisodes={onOpenEpisodes} screeningFullscreen={screeningFullscreen}
    onEnded={onEnded} onWatchStarted={() => shelf?.upsertFromStory(story, 'in_progress')}
    onRetry={() => setAttempt(n => n + 1)} />;
}
