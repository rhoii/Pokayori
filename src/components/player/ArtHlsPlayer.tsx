'use client';

import React, { useEffect, useRef, useState } from 'react';
import type Artplayer from 'artplayer';
import type Hls from 'hls.js';
import type { CineProSource, CineProSubtitle } from '@/lib/media/cinepro';
import { loadPlayerPrefs, savePlayerPrefs } from '@/lib/media/playerPrefs';
import { loadMovieTvSeekStep, MOVIE_TV_SEEK_STEPS, movieTvSeekTarget, saveMovieTvSeekStep } from '@/lib/media/movieTvSeek';
import { loadScreenPrefs, saveScreenPrefs } from '@/lib/media/movieTvScreenPrefs';
import { MovieTvControlMenu, MovieTvEpisodeTrigger } from './MovieTvControlMenu';
import { PlayerLoadingVisual } from './PlayerLoadingVisual';

export interface ArtHlsPlayerProps {
  title: string;
  poster?: string | null;
  sources: CineProSource[];
  subtitles?: CineProSubtitle[];
  resumeKey: string;
  autoNext?: boolean;
  onEnded?: () => void;
  onWatchStarted?: () => void;
  onRetry?: () => void;
  movieTvSeeking?: boolean;
  onPlaybackProgress?: (time: number, duration?: number, force?: boolean) => void;
  onPlaybackComplete?: (time: number, duration?: number) => void;
  resumeAt?: number;
  onPlaybackReady?: () => void;
  onPlaybackPause?: () => void;
  autoplayOnMount?: boolean;
  onToggleFullscreen?: () => void;
  onOpenEpisodes?: () => void;
  screeningFullscreen?: boolean;
}

const SUB_SIZES = ['16px', '20px', '24px', '28px'] as const;

export function ArtHlsPlayer({
  title,
  poster,
  sources,
  subtitles = [],
  resumeKey,
  autoNext = true,
  onEnded,
  onWatchStarted,
  onRetry,
  movieTvSeeking = false,
  onPlaybackProgress,
  onPlaybackComplete,
  resumeAt,
  onPlaybackReady,
  onPlaybackPause,
  autoplayOnMount = false,
  onToggleFullscreen,
  onOpenEpisodes,
  screeningFullscreen = false,
}: ArtHlsPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<Artplayer | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const watchMarkedRef = useRef(false);
  const preservedTimeRef = useRef(0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [bufferingVisual, setBufferingVisual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [seekFlash, setSeekFlash] = useState<{ label: string; count: number } | null>(null);

  useEffect(() => {
    if (!seekFlash) return;
    const timer = window.setTimeout(() => setSeekFlash(null), 650);
    return () => window.clearTimeout(timer);
  }, [seekFlash]);

  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const progressRef = useRef(onPlaybackProgress);
  progressRef.current = onPlaybackProgress;
  const completeRef = useRef(onPlaybackComplete);
  completeRef.current = onPlaybackComplete;
  const resumeAtRef = useRef(resumeAt);
  resumeAtRef.current = resumeAt;
  const autoplayOnMountRef = useRef(autoplayOnMount);
  autoplayOnMountRef.current = autoplayOnMount;
  const fullscreenAction = useRef(onToggleFullscreen);
  fullscreenAction.current = onToggleFullscreen;
  const episodesAction = useRef(onOpenEpisodes);
  episodesAction.current = onOpenEpisodes;
  const hasEpisodeControl = Boolean(onOpenEpisodes);
  const hasFullscreenControl = Boolean(onToggleFullscreen);
  const [menuHost, setMenuHost] = useState<HTMLElement | null>(null);
  const [episodeHost, setEpisodeHost] = useState<HTMLElement | null>(null);
  const readyRef = useRef(onPlaybackReady);
  readyRef.current = onPlaybackReady;
  const pauseRef = useRef(onPlaybackPause);
  pauseRef.current = onPlaybackPause;
  const onWatchStartedRef = useRef(onWatchStarted);
  onWatchStartedRef.current = onWatchStarted;
  const autoNextRef = useRef(autoNext);
  autoNextRef.current = autoNext;
  const sourcesRef = useRef(sources);
  sourcesRef.current = sources;
  const subtitlesRef = useRef(subtitles);
  subtitlesRef.current = subtitles;

  const sourcesKey = sources.map((s) => `${s.id}:${s.url}`).join('|');
  const subtitlesKey = subtitles.map((s) => s.url).join('|');

  useEffect(() => {
    setActiveIndex(0);
    setError(null);
    setFallbackNotice(null);
    watchMarkedRef.current = false;
  }, [sourcesKey, resumeKey]);

  const currentSource = sources[activeIndex];
  const currentSourceUrl = currentSource?.url;
  const currentSourceType = currentSource?.type;
  const currentSourceLabel = currentSource?.label;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !currentSourceUrl || !currentSourceType) return;

    let cancelled = false;
    const reportForThisPlayback = progressRef.current;
    const completeForThisPlayback = completeRef.current;
    let episodeElement: HTMLDivElement | undefined;
    let removeSeekKeys: (() => void) | undefined;
    setLoading(true);
    setBufferingVisual(false);
    setError(null);

    const tryFallbackOrFail = (reason: string) => {
      if (cancelled) return;
      const list = sourcesRef.current;
      if (activeIndex + 1 < list.length) {
        const nextSource = list[activeIndex + 1];
        setFallbackNotice(`Switching from ${currentSourceLabel || 'source'} to ${nextSource.label}...`);
        setActiveIndex((idx) => idx + 1);
      } else {
        setLoading(false);
        setError(reason);
      }
    };

    async function mountPlayer() {
      const [{ default: ArtplayerCtor }, { default: HlsCtor }] = await Promise.all([
        import('artplayer'),
        import('hls.js'),
      ]);
      if (cancelled || !el) return;

      const subs = subtitlesRef.current;
      const screenPrefs = movieTvSeeking ? loadScreenPrefs() : {};
      const defaultSub = screenPrefs.subtitle === 'off' ? undefined :
        subs.find(s => s.label === screenPrefs.subtitle) || subs.find((s) => s.default) || subs[0];
      const settings: NonNullable<ConstructorParameters<typeof ArtplayerCtor>[0]['settings']> = [];

      if (subs.length > 0) {
        settings.push({
          html: 'Subtitles',
          tooltip: defaultSub?.label || 'Off',
          selector: [
            { html: 'Off', url: '', default: !defaultSub },
            ...subs.map((s) => ({
              html: s.label,
              url: s.url,
              default: defaultSub?.url === s.url,
            })),
          ],
          onSelect(item) {
            const art = artRef.current;
            if (!art) return item.html;
            if (movieTvSeeking) saveScreenPrefs({ subtitle: item.url ? String(item.html) : 'off' });
            if (!item.url) {
              art.subtitle.show = false;
            } else {
              art.subtitle.switch(String(item.url), { name: String(item.html) });
              art.subtitle.show = true;
            }
            return item.html;
          },
        });
        settings.push({
          html: 'Subtitle Size',
          tooltip: '20px',
          selector: SUB_SIZES.map((sz) => ({ html: sz, default: sz === '20px' })),
          onSelect(item) {
            artRef.current?.subtitle.style({ fontSize: String(item.html) });
            return item.html;
          },
        });
      }

      const prefs = loadPlayerPrefs();
      let seekStep = loadMovieTvSeekStep();
      const seekBy = (player: Artplayer, delta: number) => {
        const target = movieTvSeekTarget(player.currentTime, player.duration, delta);
        if (target === null) return;
        player.currentTime = target;
        setSeekFlash(previous => ({ label: `${delta < 0 ? '−' : '+'}${Math.abs(delta)}s`, count: (previous?.count ?? 0) + 1 }));
      };
      if (movieTvSeeking) {
        settings.push({
          html: 'Seek duration', tooltip: `${seekStep}s`,
          selector: MOVIE_TV_SEEK_STEPS.map(step => ({ html: `${step}s`, step, default: step === seekStep })),
          onSelect(item) {
            const step = MOVIE_TV_SEEK_STEPS.find(value => value === item.step);
            if (step) {
              seekStep = step;
              saveMovieTvSeekStep(step);
              el.querySelectorAll('[data-movie-tv-seek-step]').forEach(node => { node.textContent = `${step}s`; });
            }
          },
        });
      }
      const art = new ArtplayerCtor({
        container: el,
        url: currentSourceUrl!,
        type: currentSourceType === 'hls' ? 'm3u8' : 'mp4',
        poster: poster || '',
        theme: '#f4a261',
        volume: prefs.volume,
        isLive: false,
        muted: prefs.muted,
        autoplay: prefs.autoplay || autoplayOnMountRef.current,
        pip: !hasEpisodeControl,
        autoSize: false,
        autoMini: false,
        screenshot: false,
        setting: true,
        playbackRate: true,
        aspectRatio: false,
        fullscreen: !movieTvSeeking,
        fullscreenWeb: !movieTvSeeking,
        subtitleOffset: subs.length > 0,
        miniProgressBar: true,
        mutex: true,
        backdrop: true,
        playsInline: true,
        autoPlayback: false,
        airplay: true,
        hotkey: !movieTvSeeking,
        lang: 'en',
        ...(defaultSub
          ? {
              subtitle: {
                url: defaultSub.url,
                type: 'vtt',
                encoding: 'utf-8',
                style: {
                  color: '#f2ebe1',
                  fontSize: '20px',
                  textShadow: '0 2px 4px rgba(0,0,0,0.95)',
                },
              },
            }
          : {}),
        settings,
        ...(movieTvSeeking ? { controls: [
          { name: 'movie-tv-rewind', position: 'left', html: `<button type="button" aria-label="Rewind"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg><span data-movie-tv-seek-step>${seekStep}s</span></button>`,
            click() { seekBy(this, -seekStep); } },
          { name: 'movie-tv-forward', position: 'left', html: `<button type="button" aria-label="Forward"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg><span data-movie-tv-seek-step>${seekStep}s</span></button>`,
            click() { seekBy(this, seekStep); } },
          ...(hasFullscreenControl ? [{ name: 'movie-tv-fullscreen', position: 'right' as const,
            html: (() => { const host = document.createElement('div'); setMenuHost(host); return host; })() }] : []),
        ] } : {}),
        customType: {
          m3u8(video: HTMLVideoElement, url: string, instance: Artplayer) {
            if (hlsRef.current) {
              hlsRef.current.destroy();
              hlsRef.current = null;
            }
            if (HlsCtor.isSupported()) {
              const hls = new HlsCtor({ enableWorker: true });
              hlsRef.current = hls;
              hls.loadSource(url);
              hls.attachMedia(video);

              let recovered = false;
              hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
                if (cancelled) return;
                setFallbackNotice(null);

                // Only show Quality selector when multiple levels exist
                const uniqueHeights = new Map<number, number>();
                hls.levels.forEach((lvl, idx) => {
                  if (lvl.height && !uniqueHeights.has(lvl.height)) {
                    uniqueHeights.set(lvl.height, idx);
                  }
                });
                if (uniqueHeights.size > 1) {
                  const sortedLevels = Array.from(uniqueHeights.entries())
                    .sort((a, b) => b[0] - a[0])
                    .map(([height, levelIndex]) => ({
                      html: `${height}p`,
                      levelIndex,
                      height,
                    }));
                  const preferred = sortedLevels.find(level => level.height === screenPrefs.quality);
                  if (preferred) hls.currentLevel = preferred.levelIndex;
                  instance.setting.add({
                    name: 'pokayori-quality',
                    html: 'Quality',
                    tooltip: preferred?.html || 'Auto',
                    selector: [{ html: 'Auto', levelIndex: -1, default: !preferred }, ...sortedLevels.map(level => ({ ...level, default: level === preferred }))],
                    onSelect(item) {
                      hls.currentLevel = Number(item.levelIndex);
                      if (movieTvSeeking) saveScreenPrefs({ quality: Number(item.height) || undefined });
                      return item.html;
                    },
                  });
                }

                // Only show Audio Track selector when multiple audio tracks exist
                if (hls.audioTracks.length > 1) {
                  instance.setting.add({
                    name: 'pokayori-audio',
                    html: 'Audio',
                    tooltip: hls.audioTracks[hls.audioTrack]?.name || 'Default',
                    selector: hls.audioTracks.map((track, idx) => ({
                      html: track.name || track.lang || `Track ${idx + 1}`,
                      trackIndex: idx,
                      default: idx === hls.audioTrack,
                    })),
                    onSelect(item) {
                      hls.audioTrack = Number(item.trackIndex);
                      return item.html;
                    },
                  });
                }
              });

              hls.on(HlsCtor.Events.ERROR, (_, data) => {
                if (!data.fatal) return;
                if (!recovered && data.type === HlsCtor.ErrorTypes.NETWORK_ERROR) {
                  recovered = true;
                  hls.startLoad();
                  return;
                }
                if (!recovered && data.type === HlsCtor.ErrorTypes.MEDIA_ERROR) {
                  recovered = true;
                  hls.recoverMediaError();
                  return;
                }
                hls.destroy();
                hlsRef.current = null;
                tryFallbackOrFail('HLS stream failed to load.');
              });
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
              video.src = url;
            } else {
              tryFallbackOrFail('HLS playback is not supported in this browser.');
            }
          },
        },
      });

      artRef.current = art;
      if (hasEpisodeControl) {
        episodeElement = document.createElement('div');
        episodeElement.className = 'movie-tv-episode-trigger-host';
        el.appendChild(episodeElement);
        setEpisodeHost(episodeElement);
      }

      if (movieTvSeeking) {
        const onKey = (event: KeyboardEvent) => {
          if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          const target = event.target;
          if (!(target instanceof HTMLElement) || (target !== document.body && !el.contains(target)) ||
              target.closest('input, textarea, select, [contenteditable], [role="listbox"], [role="dialog"], [role="slider"], .art-settings, .art-setting')) return;
          if (event.key === 'Escape' && art.fullscreenWeb) { art.fullscreenWeb = false; return; }
          if (event.key === ' ' && target.tagName !== 'BUTTON' && (art.isFocus || el.contains(target))) {
            event.preventDefault();
            art.toggle();
            return;
          }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            art.volume = Math.min(1, Math.max(0, art.volume + (event.key === 'ArrowUp' ? 0.1 : -0.1)));
            return;
          }
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          seekBy(art, event.key === 'ArrowLeft' ? -seekStep : seekStep);
        };
        window.addEventListener('keydown', onKey, true);
        removeSeekKeys = () => window.removeEventListener('keydown', onKey, true);
      }

      art.on('ready', () => {
        if (cancelled) return;
        readyRef.current?.();
        if ((art.video?.readyState ?? 0) >= 2) setLoading(false);
        const savedPrefs = loadPlayerPrefs();
        if (savedPrefs.speed !== 1) {
          art.playbackRate = savedPrefs.speed;
        }
        if (preservedTimeRef.current > 3 && (!Number.isFinite(art.duration) || preservedTimeRef.current < art.duration - 10)) {
          art.currentTime = preservedTimeRef.current;
          preservedTimeRef.current = 0;
          return;
        }
        try {
          const savedTime = resumeAtRef.current ?? Number(localStorage.getItem(resumeKey));
          if (resumeAtRef.current !== undefined && savedTime > 0 && (!Number.isFinite(art.duration) || savedTime < art.duration)) {
            art.currentTime = savedTime;
          } else if (
            resumeAtRef.current === undefined &&
            Number.isFinite(savedTime) &&
            savedTime > 5 &&
            (!Number.isFinite(art.duration) || savedTime < art.duration - 15)
          ) {
            art.currentTime = savedTime;
          }
        } catch {}
      });

      art.on('video:waiting', () => { if (!cancelled) { setBufferingVisual(true); setLoading(true); } });
      art.on('video:canplay', () => { if (!cancelled) { setBufferingVisual(false); setLoading(false); } });
      art.on('video:playing', () => { if (!cancelled) { setBufferingVisual(false); setLoading(false); } });

      art.on('video:volumechange', () => {
        savePlayerPrefs({ volume: art.volume, muted: art.muted });
      });

      art.on('video:ratechange', () => {
        if (Number.isFinite(art.playbackRate) && art.playbackRate > 0) {
          savePlayerPrefs({ speed: art.playbackRate });
        }
      });

      let lastSaved = 0;
      let lastReportedSecond = -1;
      const reportProgress = (force = false) => {
        if (cancelled) return;
        const time = art.currentTime;
        if (Number.isFinite(time) && time >= 0) reportForThisPlayback?.(time, Number.isFinite(art.duration) ? art.duration : undefined, force);
      };
      art.on('video:pause', () => { reportProgress(true); pauseRef.current?.(); });
      art.on('video:seeked', () => reportProgress(true));
      art.on('video:timeupdate', () => {
        const now = Math.floor(art.currentTime || 0);
        if (movieTvSeeking && now !== lastReportedSecond) {
          lastReportedSecond = now;
          reportProgress();
        }
        if (now >= 5 && !watchMarkedRef.current) {
          watchMarkedRef.current = true;
          onWatchStartedRef.current?.();
        }
        if (Math.abs(now - lastSaved) >= 5) {
          lastSaved = now;
          if (!movieTvSeeking) reportProgress();
          try {
            if (!movieTvSeeking) localStorage.setItem(resumeKey, String(now));
          } catch {}
        }
      });

      art.on('video:ended', () => {
        if (cancelled) return;
        completeForThisPlayback?.(art.currentTime, Number.isFinite(art.duration) ? art.duration : undefined);
        try {
          localStorage.removeItem(resumeKey);
        } catch {}
        if (autoNextRef.current) {
          onEndedRef.current?.();
        }
      });

      art.on('video:error', () => {
        tryFallbackOrFail('Video playback failed.');
      });
    }

    void mountPlayer().catch(() => tryFallbackOrFail('Could not load the video player.'));

    return () => {
      cancelled = true;
      setMenuHost(null);
      setEpisodeHost(null);
      try {
        episodeElement?.remove();
      } catch {}
      removeSeekKeys?.();
      if (hlsRef.current) {
        try {
          hlsRef.current.destroy();
        } catch {}
        hlsRef.current = null;
      }
      if (artRef.current) {
        try {
          artRef.current.destroy(false);
        } catch {}
        artRef.current = null;
      }
    };
  }, [currentSourceUrl, currentSourceType, currentSourceLabel, poster, resumeKey, reloadNonce, subtitlesKey, activeIndex, movieTvSeeking, hasEpisodeControl, hasFullscreenControl]);

  return (
    <div className={`space-y-3 ${movieTvSeeking ? 'movie-tv-native-player' : ''}`}>
      {movieTvSeeking && menuHost && <MovieTvControlMenu host={menuHost} fullscreen={screeningFullscreen}
        onToggle={() => fullscreenAction.current?.()} />}
      {movieTvSeeking && episodeHost && hasEpisodeControl && <MovieTvEpisodeTrigger host={episodeHost}
        onOpen={() => episodesAction.current?.()} pipSupported={Boolean(document.pictureInPictureEnabled)}
        onPip={() => {
          const video = artRef.current?.video;
          if (!video) return;
          if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => {});
          else if (video.requestPictureInPicture) void video.requestPictureInPicture().catch(() => {});
        }} />}
      <div className="pk-art-controls relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-black shadow-cozy">
        <div
          ref={containerRef}
          aria-label={`${title} video player`}
          className="relative h-full w-full"
        />
        {movieTvSeeking && seekFlash && <div key={seekFlash.count} aria-live="polite"
          className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
          <span className="rounded-full bg-black/75 px-4 py-2 text-sm font-semibold text-white">{seekFlash.label}</span>
        </div>}

        <PlayerLoadingVisual visible={loading && !error}
          frameVisible={bufferingVisual}
          kind={bufferingVisual ? 'buffering' : fallbackNotice ? 'switching' : 'episode'} />

        {error && (
          <div
            role="alert"
            className="animate-pk-fade absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/90 p-6 text-center text-sm text-[#f2ebe1]"
          >
            <p className="font-display text-lg font-semibold">Playback unavailable</p>
            <p className="max-w-md text-xs text-muted">{error}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setReloadNonce((n) => n + 1);
                  onRetry?.();
                }}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-[#110f0d] transition-all duration-150 hover:opacity-90 active:scale-95"
              >
                Retry stream
              </button>
            </div>
          </div>
        )}
      </div>

      {fallbackNotice && (
        <p role="status" className="text-xs text-accent">
          Switching source…
        </p>
      )}

      {sources.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-bg/60 p-2.5">
          <span className="px-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
            Stream Source
          </span>
          {sources.map((src, idx) => (
            <button
              key={src.id}
              type="button"
              aria-pressed={activeIndex === idx}
              onClick={() => {
                if (artRef.current && Number.isFinite(artRef.current.currentTime) && artRef.current.currentTime > 3) {
                  preservedTimeRef.current = artRef.current.currentTime;
                }
                setFallbackNotice(null);
                setError(null);
                setActiveIndex(idx);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150 active:scale-95 ${
                activeIndex === idx
                  ? 'bg-accent font-semibold text-[#110f0d]'
                  : 'bg-surface text-muted hover:text-ink'
              }`}
            >
              {src.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
