'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ArtHlsPlayer } from './ArtHlsPlayer';
import { useOptionalShelf } from '@/lib/store/shelfStore';
import type { StoryItem } from '@/types/story';
import type { CineProLookupResult } from '@/lib/media/cinepro';

export type PlaybackState =
  | 'idle'
  | 'resolving'
  | 'loading-manifest'
  | 'buffering'
  | 'ready'
  | 'playing'
  | 'switching-provider'
  | 'failed';

interface DiagnosticSnapshot {
  provider: string;
  stage: string;
  status: string;
  durationMs: number;
  attempt: number;
  fallback: string;
  detail?: string;
}

interface CineProPlayerProps {
  story: StoryItem;
  tmdbId: number;
  season: number;
  episode: number;
  maxEpisode: number;
  onSelect: (season: number, episode: number) => void;
  onSwitchServer?: () => void;
  hideEpisodeBar?: boolean;
  movieTvSeeking?: boolean;
  onPlaybackProgress?: (time: number, duration?: number, force?: boolean) => void;
  onPlaybackComplete?: (time: number, duration?: number) => void;
  resumeAt?: number;
  onPlaybackEnded?: () => void;
  onPlaybackReady?: () => void;
  onPlaybackPause?: () => void;
  autoplayOnMount?: boolean;
  onToggleFullscreen?: () => void;
  onOpenEpisodes?: () => void;
  screeningFullscreen?: boolean;
}

const RESOLUTION_TIMEOUT_MS = 10_000;

export function CineProPlayer({
  story,
  tmdbId,
  season,
  episode,
  maxEpisode,
  onSelect,
  onSwitchServer,
  hideEpisodeBar = false,
  movieTvSeeking = false,
  onPlaybackProgress,
  onPlaybackComplete,
  resumeAt,
  onPlaybackEnded,
  onPlaybackReady,
  onPlaybackPause,
  autoplayOnMount,
  onToggleFullscreen,
  onOpenEpisodes,
  screeningFullscreen,
}: CineProPlayerProps) {
  const shelf = useOptionalShelf();
  const [state, setState] = useState<PlaybackState>('resolving');
  const [data, setData] = useState<CineProLookupResult | null>(null);
  const [diagnostic, setDiagnostic] = useState<DiagnosticSnapshot | null>(null);
  const [autoNext, setAutoNext] = useState(true);
  const [attempt, setAttempt] = useState(1);

  // Stable refs prevent re-renders from cancelling bounded fallback or causing stale closures
  const onSwitchServerRef = useRef(onSwitchServer);
  onSwitchServerRef.current = onSwitchServer;
  const requestIdRef = useRef(0);
  const fallbackAttemptedRef = useRef(false);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const isTv = story.mediaType === 'tv';
  const resumeKey = `pokayori:cinepro:${story.id}:s${season}:e${episode}`;

  // Reset per-episode fallback guard whenever the target media changes
  useEffect(() => {
    fallbackAttemptedRef.current = false;
    setAttempt(1);
  }, [isTv, tmdbId, season, episode]);

  // Clear any pending fallback timer on unmount
  useEffect(() => {
    return () => {
      clearTimeout(fallbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    clearTimeout(fallbackTimerRef.current);
    const reqId = ++requestIdRef.current;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), RESOLUTION_TIMEOUT_MS);
    const started = Date.now();

    setState('resolving');
    setData(null);
    setDiagnostic(null);

    const params = new URLSearchParams({
      type: isTv ? 'tv' : 'movie',
      id: String(tmdbId),
      ...(isTv ? { season: String(season), episode: String(episode) } : {}),
    });

    const transitionToFailureOrFallback = (
      payload: CineProLookupResult,
      statusLabel: string
    ) => {
      if (requestIdRef.current !== reqId) return;
      const durationMs = Date.now() - started;
      const canAutoFallback = Boolean(onSwitchServerRef.current) && !fallbackAttemptedRef.current;

      setData(payload);
      setDiagnostic({
        provider: 'CinePro Core',
        stage: 'Source resolution',
        status: statusLabel,
        durationMs,
        attempt,
        fallback: canAutoFallback ? 'Sadaharu (BingeBang)' : 'None (manual selection)',
        detail: payload.error,
      });

      if (canAutoFallback) {
        fallbackAttemptedRef.current = true;
        setState('switching-provider');
        fallbackTimerRef.current = setTimeout(() => {
          if (requestIdRef.current !== reqId) return;
          if (onSwitchServerRef.current) {
            onSwitchServerRef.current();
          }
          // Guarantee we never remain stuck in 'switching-provider' if parent does not unmount
          setState('failed');
        }, 350);
      } else {
        setState('failed');
      }
    };

    fetch(`/api/cinepro?${params.toString()}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => res.json() as Promise<CineProLookupResult>)
      .then((payload) => {
        if (requestIdRef.current !== reqId) return;
        const hlsSources = (payload.sources ?? []).filter((s) => s.type === 'hls');
        if (hlsSources.length > 0) {
          setData({ ...payload, sources: hlsSources });
          setState('loading-manifest');
        } else {
          const statusLabel = !payload.backendConfigured
            ? 'Backend unreachable'
            : payload.code === 'TIMEOUT'
              ? 'Request timeout'
              : 'No HLS sources';
          transitionToFailureOrFallback(
            { ...payload, sources: [] },
            statusLabel
          );
        }
      })
      .catch((err) => {
        if (requestIdRef.current !== reqId) return;
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        transitionToFailureOrFallback(
          {
            sources: [],
            subtitles: [],
            backendConfigured: true,
            code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
            error: isTimeout
              ? `CinePro Core did not respond within ${Math.round(RESOLUTION_TIMEOUT_MS / 1000)}s.`
              : 'Could not reach Pokayori stream API.',
          },
          isTimeout ? 'Request timeout' : 'Backend unreachable'
        );
      })
      .finally(() => {
        clearTimeout(timeoutId);
      });

    return () => {
      clearTimeout(timeoutId);
      clearTimeout(fallbackTimerRef.current);
      controller.abort();
    };
  }, [isTv, tmdbId, season, episode, attempt]);

  const handleWatchStarted = useCallback(() => {
    setState('playing');
    shelf?.upsertFromStory(story, 'in_progress');
  }, [story, shelf]);

  const handleEnded = useCallback(() => {
    if (onPlaybackEnded) { onPlaybackEnded(); return; }
    if (isTv && episode < maxEpisode) {
      onSelect(season, episode + 1);
    }
  }, [isTv, episode, maxEpisode, onSelect, season, onPlaybackEnded]);

  const handleManualRetry = () => {
    clearTimeout(fallbackTimerRef.current);
    fallbackAttemptedRef.current = true; // Respect manual retry without immediately overriding
    setAttempt((n) => n + 1);
  };

  const handleManualSwitch = () => {
    clearTimeout(fallbackTimerRef.current);
    fallbackAttemptedRef.current = true;
    onSwitchServerRef.current?.();
  };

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

      {state === 'resolving' ? (
        <div
          role="status"
          aria-label="Loading stream"
          className="flex aspect-video w-full flex-col items-center justify-center gap-3.5 rounded-2xl border border-border bg-surface px-6 text-center"
        >
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-border border-t-accent" />
          <div className="space-y-1">
            <p className="line-clamp-1 font-display text-base font-medium text-ink">
              {story.title}
            </p>
            <p className="text-xs tracking-wide text-muted">
              {isTv ? `Getting S${season} · Episode ${episode} ready…` : 'Preparing your story…'}
            </p>
          </div>
        </div>
      ) : data && data.sources.length > 0 ? (
    <ArtHlsPlayer screeningFullscreen={screeningFullscreen}
          movieTvSeeking={movieTvSeeking}
          title={isTv ? `${story.title} · S${season}E${episode}` : story.title}
          poster={story.bannerImage ?? story.coverImage}
          sources={data.sources}
          subtitles={data.subtitles}
          resumeKey={resumeKey}
          autoNext={autoNext}
          onEnded={handleEnded}
          onPlaybackProgress={onPlaybackProgress}
          onPlaybackComplete={onPlaybackComplete}
          resumeAt={resumeAt}
          onPlaybackReady={onPlaybackReady}
          onPlaybackPause={onPlaybackPause}
          autoplayOnMount={autoplayOnMount}
          onToggleFullscreen={onToggleFullscreen}
          onOpenEpisodes={onOpenEpisodes}
          onWatchStarted={handleWatchStarted}
          onRetry={handleManualRetry}
        />
      ) : (
        <div
          role="status"
          data-playback-state={state}
          className="animate-pk-fade flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface p-6 text-center"
        >
          <h3 className="font-display text-lg font-semibold text-ink">
            {state === 'switching-provider'
              ? 'Switching streaming server…'
              : 'Your story is temporarily unavailable.'}
          </h3>
          <p className="max-w-md text-xs text-muted">
            {state === 'switching-provider'
              ? 'Finding another stream for your story (Sadaharu)…'
              : 'No available HLS streams could be loaded. Please try again or switch servers.'}
          </p>
          {diagnostic && (
            <details className="w-full max-w-md rounded-xl border border-border bg-bg px-3.5 py-2.5 text-left text-xs text-muted">
              <summary className="cursor-pointer font-medium text-ink">Technical diagnostics</summary>
              <dl className="mt-2 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-[11px]">
                <dt className="text-muted">Provider:</dt>
                <dd className="text-ink">{diagnostic.provider}</dd>
                <dt className="text-muted">Stage:</dt>
                <dd className="text-ink">{diagnostic.stage}</dd>
                <dt className="text-muted">Status:</dt>
                <dd className="text-ink">{diagnostic.status}</dd>
                <dt className="text-muted">Duration:</dt>
                <dd className="tabular-nums text-ink">{diagnostic.durationMs}ms</dd>
                <dt className="text-muted">Attempt:</dt>
                <dd className="tabular-nums text-ink">{diagnostic.attempt}</dd>
                <dt className="text-muted">Fallback:</dt>
                <dd className="text-ink">{diagnostic.fallback}</dd>
              </dl>
              {diagnostic.detail && (
                <p className="mt-2 border-t border-border pt-1.5 break-words text-[11px] text-muted">
                  {diagnostic.detail}
                </p>
              )}
            </details>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button size="sm" onClick={handleManualRetry}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
            {onSwitchServer && (
              <Button variant="secondary" size="sm" onClick={handleManualSwitch}>
                Change server (Sadaharu)
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
