'use client';

import React, { useEffect, useRef, useState } from 'react';
import type Artplayer from 'artplayer';
import type Hls from 'hls.js';
import type { CineProSource, CineProSubtitle } from '@/lib/media/cinepro';
import { loadPlayerPrefs, savePlayerPrefs } from '@/lib/media/playerPrefs';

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
}: ArtHlsPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<Artplayer | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const watchMarkedRef = useRef(false);
  const preservedTimeRef = useRef(0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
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
    setLoading(true);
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
      const defaultSub = subs.find((s) => s.default) || subs[0];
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
      const art = new ArtplayerCtor({
        container: el,
        url: currentSourceUrl!,
        type: currentSourceType === 'hls' ? 'm3u8' : 'mp4',
        poster: poster || '',
        theme: '#f4a261',
        volume: prefs.volume,
        isLive: false,
        muted: prefs.muted,
        autoplay: prefs.autoplay,
        pip: true,
        autoSize: false,
        autoMini: false,
        screenshot: false,
        setting: true,
        playbackRate: true,
        aspectRatio: false,
        fullscreen: true,
        fullscreenWeb: true,
        subtitleOffset: subs.length > 0,
        miniProgressBar: true,
        mutex: true,
        backdrop: true,
        playsInline: true,
        autoPlayback: false,
        airplay: true,
        hotkey: true,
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
                setLoading(false);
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
                    }));
                  instance.setting.add({
                    name: 'pokayori-quality',
                    html: 'Quality',
                    tooltip: 'Auto',
                    selector: [{ html: 'Auto', levelIndex: -1, default: true }, ...sortedLevels],
                    onSelect(item) {
                      hls.currentLevel = Number(item.levelIndex);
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

      art.on('ready', () => {
        if (cancelled) return;
        setLoading(false);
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
          const savedTime = Number(localStorage.getItem(resumeKey));
          if (
            Number.isFinite(savedTime) &&
            savedTime > 5 &&
            (!Number.isFinite(art.duration) || savedTime < art.duration - 15)
          ) {
            art.currentTime = savedTime;
          }
        } catch {}
      });

      art.on('video:volumechange', () => {
        savePlayerPrefs({ volume: art.volume, muted: art.muted });
      });

      art.on('video:ratechange', () => {
        if (Number.isFinite(art.playbackRate) && art.playbackRate > 0) {
          savePlayerPrefs({ speed: art.playbackRate });
        }
      });

      let lastSaved = 0;
      art.on('video:timeupdate', () => {
        const now = Math.floor(art.currentTime || 0);
        if (now >= 5 && !watchMarkedRef.current) {
          watchMarkedRef.current = true;
          onWatchStartedRef.current?.();
        }
        if (Math.abs(now - lastSaved) >= 5) {
          lastSaved = now;
          try {
            localStorage.setItem(resumeKey, String(now));
          } catch {}
        }
      });

      art.on('video:ended', () => {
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

    void mountPlayer();

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (artRef.current) {
        artRef.current.destroy(false);
        artRef.current = null;
      }
    };
  }, [currentSourceUrl, currentSourceType, currentSourceLabel, poster, resumeKey, reloadNonce, subtitlesKey, activeIndex]);

  return (
    <div className="space-y-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-black shadow-cozy">
        <div
          ref={containerRef}
          aria-label={`${title} video player`}
          className="h-full w-full"
        />

        {loading && !error && (
          <div
            role="status"
            className="animate-pk-fade pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/70 text-sm text-[#f2ebe1]"
          >
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-border border-t-accent" />
            <span>Loading {currentSource?.label || 'stream'}...</span>
          </div>
        )}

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
          {fallbackNotice}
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
