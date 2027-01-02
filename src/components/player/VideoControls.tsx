import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Gauge,
  Maximize,
  Minimize,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  Server,
  Settings,
  SkipForward,
  SlidersHorizontal,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatPlaybackTime,
  loadPlayerPrefs,
  savePlayerPrefs,
  type SubStylePrefs,
} from '@/lib/media/playerPrefs';
import { activeSubtitleText, parseHlsSubtitleTracks, parseSubtitleCues, type ParsedSubtitleCue } from './subtitleCues';
import { bufferedRangeAtTime, readBufferedRanges, type BufferedRange } from './animeBuffering';

function subtitleOriginRefererFallback(src: string) {
  try {
    const url = new URL(src, window.location.href);
    if (url.origin !== window.location.origin || url.pathname !== '/api/hls') return null;
    const upstream = url.searchParams.get('url');
    if (!upstream) return null;
    const fallback = `${new URL(upstream).origin}/`;
    if (url.searchParams.get('ref') === fallback) return null;
    url.searchParams.set('ref', fallback);
    return url.href;
  } catch {
    return null;
  }
}

export interface QualityLevel {
  index: number;
  label: string;
}

export interface SubtitleTrackOption {
  src: string;
  label: string;
  language?: string;
}

export interface StreamOption {
  label: string;
}

interface VideoControlsProps {
  srcKey?: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  levels: QualityLevel[];
  getLevels?: () => QualityLevel[];
  quality: number;
  activeQualityLabel?: string;
  onQualityChange: (level: number) => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  tracks: SubtitleTrackOption[];
  subtitleTrackScope?: 'stream' | 'watch';
  subtitleReferer?: string;
  subtitlePreference?: string | null;
  onSubtitlePreferenceChange?: (preference: string | null) => void;
  options?: StreamOption[];
  selectedOption?: number;
  onSelectOption?: (index: number) => void;
  sourceOptions?: Array<{ value: string; label: string; disabled?: boolean }>;
  activeSourceValue?: string;
  activeSourceLabel?: string;
  onSourceChange?: (value: string) => void;
  audio?: 'sub' | 'dub';
  hasSub?: boolean;
  hasDub?: boolean;
  onAudioChange?: (audio: 'sub' | 'dub') => void;
  autoNext?: boolean;
  onAutoNextChange?: (auto: boolean) => void;
  autoplay?: boolean;
  onAutoplayChange?: (autoplay: boolean) => void;
  theaterMode?: boolean;
  onToggleTheater?: () => void;
  resumeSeconds?: number;
  onResume?: () => void;
  onStartOver?: () => void;
  intro?: { start: number; end: number } | null;
  outro?: { start: number; end: number } | null;
}

type ActiveMenu = 'none' | 'settings' | 'sources' | 'subtitles' | 'quality' | 'servers' | 'playback';
type SubStyle = SubStylePrefs;
const subtitleKey = (track: SubtitleTrackOption) => `${track.language ?? ''}:${track.label}`;
function findSubtitleTrack(tracks: SubtitleTrackOption[], preference: string) {
  const exact = tracks.findIndex((track) => subtitleKey(track) === preference);
  if (exact >= 0) return exact;
  const language = preference.split(':', 1)[0];
  return language && language !== 'und' ? tracks.findIndex((track) => track.language === language) : -1;
}

export function VideoControls({
  srcKey,
  videoRef,
  containerRef,
  levels,
  getLevels,
  quality,
  activeQualityLabel,
  onQualityChange,
  speed,
  onSpeedChange,
  tracks,
  subtitleTrackScope,
  subtitleReferer,
  subtitlePreference: controlledSubtitlePreference,
  onSubtitlePreferenceChange,
  options = [],
  selectedOption = 0,
  onSelectOption,
  sourceOptions = [],
  activeSourceValue,
  activeSourceLabel,
  onSourceChange,
  audio,
  hasSub = false,
  hasDub = false,
  onAudioChange,
  autoNext,
  onAutoNextChange,
  autoplay,
  onAutoplayChange,
  theaterMode = false,
  onToggleTheater,
  resumeSeconds = 0,
  onResume,
  onStartOver,
  intro,
  outro,
}: VideoControlsProps) {
  const initialPrefs = useRef(loadPlayerPrefs());
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedSnapshot, setBufferedSnapshot] = useState<{ sourceKey?: string; ranges: BufferedRange[] }>({ ranges: [] });
  const seekedRef = useRef(false);
  const bufferedRanges = bufferedSnapshot.sourceKey === srcKey ? bufferedSnapshot.ranges : [];
  const [muted, setMuted] = useState(initialPrefs.current.muted);
  const [volume, setVolume] = useState(initialPrefs.current.volume);
  const [activeTrack, setActiveTrack] = useState(0);
  const localSubtitlePreference = useRef<string | null | undefined>(undefined);
  const [subtitleUnavailable, setSubtitleUnavailable] = useState(false);
  const [subtitleLoading, setSubtitleLoading] = useState(false);
  const [subtitleLoadError, setSubtitleLoadError] = useState<string | null>(null);
  const [subtitleCues, setSubtitleCues] = useState<ParsedSubtitleCue[]>([]);
  const [loadedSubtitleKey, setLoadedSubtitleKey] = useState<string | null>(null);
  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const [playlistTrackResult, setPlaylistTrackResult] = useState<{ key: string; tracks: SubtitleTrackOption[] } | null>(null);
  const subtitlePreference = onSubtitlePreferenceChange ? controlledSubtitlePreference : localSubtitlePreference.current;
  const [cueText, setCueText] = useState<string[]>([]);
  const [subStyle, setSubStyle] = useState<SubStyle>(initialPrefs.current.subStyle);
  const [menu, setMenu] = useState<ActiveMenu>('none');
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [skipStep, setSkipStep] = useState<number>(initialPrefs.current.skipStep);
  const [autoSkip, setAutoSkip] = useState<boolean>(initialPrefs.current.autoSkip);
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number>(0);
  const [seekFeedback, setSeekFeedback] = useState<{ label: string; id: number } | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const pipSupported =
    typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled);
  const autoSkippedRef = useRef<{ key?: string; intro: boolean; outro: boolean }>({
    key: srcKey,
    intro: false,
    outro: false,
  });

  useEffect(() => {
    autoSkippedRef.current = { key: srcKey, intro: false, outro: false };
  }, [srcKey]);

  const tracksKey = tracks.map((track) => `${track.language ?? ''}:${track.label}:${track.src}`).join('|');
  const streamTrackKey = `${srcKey ?? ''}\u0000${tracksKey}`;
  const playlistTrackResolving = Boolean(subtitleTrackScope) && playlistTrackResult?.key !== streamTrackKey;
  const availableTracks = subtitleTrackScope
    ? (playlistTrackResolving ? [] : playlistTrackResult?.tracks ?? [])
    : tracks;
  const availableTracksRef = useRef(availableTracks);
  availableTracksRef.current = availableTracks;
  const availableTracksKey = availableTracks.map((track) => `${track.language ?? ''}:${track.label}:${track.src}`).join('|');
  const activeSubtitleKey = activeTrack >= 0 && availableTracks[activeTrack]
    ? `${srcKey ?? ''}\u0000${availableTracks[activeTrack].src}`
    : null;
  const activeTrackLoaded = Boolean(activeSubtitleKey && loadedSubtitleKey === activeSubtitleKey && !subtitleLoading && !subtitleLoadError);

  useEffect(() => {
    if (!subtitleTrackScope || !srcKey) {
      setPlaylistTrackResult(null);
      return;
    }
    const controller = new AbortController();
    let current = true;
    setPlaylistTrackResult(null);
    setCueText([]);
    setSubtitleCues([]);
    setLoadedSubtitleKey(null);
    setSubtitleLoadError(null);
    setSubtitleLoading(false);
    setSubtitleUnavailable(false);
    const manifestUrl = new URL(srcKey, window.location.href);
    if (subtitleReferer && manifestUrl.origin === window.location.origin && manifestUrl.pathname === '/api/hls') {
      manifestUrl.searchParams.set('ref', subtitleReferer);
    }
    void fetch(manifestUrl.href, { signal: controller.signal, credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Playlist request failed (HTTP ${response.status}).`);
        const playlist = await response.text();
        const discovered = parseHlsSubtitleTracks(playlist, manifestUrl.href);
        if (!current) return;
        // Prefer subtitle renditions advertised by this exact stream. The
        // provider's corresponding stream/watch tracks are only a fallback.
        setPlaylistTrackResult({ key: streamTrackKey, tracks: discovered.length ? discovered : tracksRef.current });
      })
      .catch(() => {
        if (current && !controller.signal.aborted) {
          setPlaylistTrackResult({ key: streamTrackKey, tracks: tracksRef.current });
        }
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [srcKey, subtitleTrackScope, subtitleReferer, streamTrackKey]);
  useEffect(() => {
    setCueText([]);
    setSubtitleCues([]);
    setSubtitleLoading(false);
    setSubtitleLoadError(null);
    if (playlistTrackResolving) {
      setActiveTrack(-1);
      setSubtitleUnavailable(false);
      return;
    }
    if (subtitlePreference === null) {
      setActiveTrack(-1);
      setSubtitleUnavailable(false);
      return;
    }
    if (subtitlePreference !== undefined) {
      const wanted = subtitlePreference;
      const currentTracks = availableTracksRef.current;
      const match = findSubtitleTrack(currentTracks, wanted);
      setActiveTrack(match);
      setSubtitleUnavailable(match < 0);
      return;
    }
    setActiveTrack(availableTracksRef.current.length ? 0 : -1);
    setSubtitleUnavailable(Boolean(subtitleTrackScope) && availableTracksRef.current.length === 0);
    if (availableTracksRef.current[0]) {
      const defaultPreference = subtitleKey(availableTracksRef.current[0]);
      if (onSubtitlePreferenceChange) onSubtitlePreferenceChange(defaultPreference);
      else localSubtitlePreference.current = defaultPreference;
    }
  }, [availableTracksKey, playlistTrackResolving, subtitlePreference, subtitleTrackScope, onSubtitlePreferenceChange]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const syncCues = () => {
      setCueText(activeTrack < 0 ? [] : activeSubtitleText(subtitleCues, v.currentTime));
    };
    syncCues();
    v.addEventListener('timeupdate', syncCues);
    v.addEventListener('seeking', syncCues);
    v.addEventListener('seeked', syncCues);
    return () => {
      v.removeEventListener('timeupdate', syncCues);
      v.removeEventListener('seeking', syncCues);
      v.removeEventListener('seeked', syncCues);
    };
  }, [videoRef, activeTrack, subtitleCues, srcKey]);

  useEffect(() => {
    setSubtitleCues([]);
    setCueText([]);
    setLoadedSubtitleKey(null);
    setSubtitleLoading(false);
    if (playlistTrackResolving || activeTrack < 0) {
      return;
    }
    const selectedTrack = availableTracksRef.current[activeTrack];
    if (!selectedTrack) {
      setActiveTrack(-1);
      setSubtitleUnavailable(true);
      return;
    }
    const controller = new AbortController();
    let current = true;
    setSubtitleLoadError(null);
    setSubtitleLoading(true);
    void (async () => {
      let response = await fetch(selectedTrack.src, { signal: controller.signal, credentials: 'same-origin', cache: 'no-store' });
      if (response.status === 403 && subtitleTrackScope) {
        const fallbackUrl = subtitleOriginRefererFallback(selectedTrack.src);
        if (fallbackUrl) {
          response = await fetch(fallbackUrl, { signal: controller.signal, credentials: 'same-origin', cache: 'no-store' });
        }
      }
      if (!response.ok) throw new Error(`Subtitle request failed (HTTP ${response.status}).`);
      const cues = parseSubtitleCues(await response.text());
      if (!cues.length) throw new Error('The subtitle file did not contain valid timed cues.');
      if (!current) return;
      setSubtitleCues(cues);
      setLoadedSubtitleKey(`${srcKey ?? ''}\u0000${selectedTrack.src}`);
      setSubtitleLoading(false);
      setSubtitleUnavailable(false);
    })().catch((error: unknown) => {
      if (!current || controller.signal.aborted) return;
      setSubtitleLoadError(error instanceof Error ? error.message : 'The subtitle file could not be loaded.');
      setSubtitleUnavailable(true);
      setSubtitleLoading(false);
      setActiveTrack(-1);
      setCueText([]);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [activeTrack, availableTracksKey, playlistTrackResolving, srcKey, subtitleTrackScope]);

  const updateSubStyle = (patch: Partial<SubStyle>) => {
    setSubStyle((prev) => {
      const next = { ...prev, ...patch };
      savePlayerPrefs({ subStyle: next });
      return next;
    });
  };

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    seekedRef.current = false;
    setBufferedSnapshot({ sourceKey: srcKey, ranges: [] });
    // Apply persisted volume/mute preferences on mount/source change
    const prefs = loadPlayerPrefs();
    v.volume = prefs.volume;
    v.muted = prefs.muted;
    setPlaying(!v.paused && !v.ended);
    setCurrentTime(v.currentTime || 0);
    setDuration(Number.isFinite(v.duration) ? v.duration : 0);
    setMuted(v.muted);
    setVolume(v.volume);
    const syncPlay = () => setPlaying(!v.paused && !v.ended);
    const syncBuffered = () => {
      const currentDuration = Number.isFinite(v.duration) ? v.duration : 0;
      const ranges = readBufferedRanges(v.buffered, currentDuration);
      setBufferedSnapshot({
        sourceKey: srcKey,
        ranges,
      });
    };
    const clearBuffered = () => setBufferedSnapshot({ sourceKey: srcKey, ranges: [] });
    const syncTime = () => {
      setCurrentTime(v.currentTime || 0);
      setDuration(Number.isFinite(v.duration) ? v.duration : 0);
      syncBuffered();
    };
    const syncVol = () => {
      setMuted(v.muted);
      setVolume(v.volume);
      savePlayerPrefs({ volume: v.volume, muted: v.muted });
    };
    let seekRefreshFrame = 0;
    let seekRefreshTimers: ReturnType<typeof setTimeout>[] = [];
    const cancelSeekRefresh = () => {
      if (seekRefreshFrame) cancelAnimationFrame(seekRefreshFrame);
      seekRefreshFrame = 0;
      seekRefreshTimers.forEach(clearTimeout);
      seekRefreshTimers = [];
    };
    const refreshAfterSeek = () => {
      cancelSeekRefresh();
      seekedRef.current = true;
      syncTime();
      seekRefreshFrame = requestAnimationFrame(() => {
        seekRefreshFrame = 0;
        syncTime();
      });
      // Some media pipelines publish the post-seek TimeRanges just after the
      // seeked event and don't emit a new progress event for that update.
      for (const delay of [120, 400, 1000]) {
        seekRefreshTimers.push(setTimeout(syncTime, delay));
      }
    };
    const beginSeek = () => {
      cancelSeekRefresh();
      clearBuffered();
    };
    v.addEventListener('play', syncPlay);
    v.addEventListener('pause', syncPlay);
    v.addEventListener('ended', syncPlay);
    v.addEventListener('timeupdate', syncTime);
    v.addEventListener('progress', syncBuffered);
    v.addEventListener('loadeddata', syncBuffered);
    v.addEventListener('canplay', syncBuffered);
    v.addEventListener('playing', syncBuffered);
    v.addEventListener('waiting', syncBuffered);
    v.addEventListener('seeking', beginSeek);
    v.addEventListener('seeked', refreshAfterSeek);
    v.addEventListener('loadedmetadata', syncTime);
    v.addEventListener('durationchange', syncTime);
    v.addEventListener('volumechange', syncVol);
    syncBuffered();
    return () => {
      v.removeEventListener('play', syncPlay);
      v.removeEventListener('pause', syncPlay);
      v.removeEventListener('ended', syncPlay);
      v.removeEventListener('timeupdate', syncTime);
      v.removeEventListener('progress', syncBuffered);
      v.removeEventListener('loadeddata', syncBuffered);
      v.removeEventListener('canplay', syncBuffered);
      v.removeEventListener('playing', syncBuffered);
      v.removeEventListener('waiting', syncBuffered);
      v.removeEventListener('seeking', beginSeek);
      v.removeEventListener('seeked', refreshAfterSeek);
      cancelSeekRefresh();
      v.removeEventListener('loadedmetadata', syncTime);
      v.removeEventListener('durationchange', syncTime);
      v.removeEventListener('volumechange', syncVol);
    };
  }, [videoRef, srcKey]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), 2500);
    };
    const sleep = () => {
      clearTimeout(timer);
      setIdle(true);
    };
    wake();
    el.addEventListener('mousemove', wake);
    el.addEventListener('pointerdown', wake);
    el.addEventListener('mouseleave', sleep);
    return () => {
      clearTimeout(timer);
      el.removeEventListener('mousemove', wake);
      el.removeEventListener('pointerdown', wake);
      el.removeEventListener('mouseleave', sleep);
    };
  }, [containerRef]);

  useEffect(() => {
    if (menu === 'none') return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-player-menu]')) return;
      setMenu('none');
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu('none');
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onEscape);
    };
  }, [menu]);

  const controlsHidden = playing && idle && menu === 'none';

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.style.cursor = controlsHidden ? 'none' : '';
    return () => {
      el.style.cursor = '';
    };
  }, [containerRef, controlsHidden]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  };

  const showSeekFeedback = (label: string) => {
    setSeekFeedback({ label, id: Date.now() });
  };

  useEffect(() => {
    if (!seekFeedback) return;
    const timer = setTimeout(() => setSeekFeedback(null), 650);
    return () => clearTimeout(timer);
  }, [seekFeedback]);

  const seekBy = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    const max = Number.isFinite(v.duration) ? v.duration : (v.currentTime || 0) + Math.abs(delta);
    v.currentTime = Math.max(0, Math.min(max, (v.currentTime || 0) + delta));
    showSeekFeedback(delta > 0 ? `+${delta}s` : `${delta}s`);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onTouchEnd = (e: TouchEvent) => {
      if (e.changedTouches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, input, [data-player-menu]')) return;
      const rect = el.getBoundingClientRect();
      const x = e.changedTouches[0].clientX - rect.left;
      const ratio = x / Math.max(1, rect.width);
      if (ratio > 0.35 && ratio < 0.65) return;
      const side: 'left' | 'right' = ratio <= 0.35 ? 'left' : 'right';
      const now = Date.now();
      if (lastTapRef.current && lastTapRef.current.side === side && now - lastTapRef.current.time < 300) {
        lastTapRef.current = null;
        seekBy(side === 'left' ? -skipStep : skipStep);
      } else {
        lastTapRef.current = { time: now, side };
      }
    };
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchend', onTouchEnd);
    };
  });

  const skipTo = (targetSec: number) => {
    const v = videoRef.current;
    if (!v) return;
    const max = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : targetSec;
    v.currentTime = Math.max(0, Math.min(max, targetSec));
  };

  const inIntro = Boolean(intro && currentTime >= intro.start && currentTime < intro.end - 0.5);
  const inOutro = Boolean(!inIntro && outro && currentTime >= outro.start && currentTime < outro.end - 0.5);

  useEffect(() => {
    if (!autoSkip || !playing) return;
    if (inIntro && intro && !autoSkippedRef.current.intro) {
      autoSkippedRef.current.intro = true;
      skipTo(intro.end);
    } else if (inOutro && outro && !autoSkippedRef.current.outro) {
      autoSkippedRef.current.outro = true;
      skipTo(outro.end);
    }
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        seekBy(-skipStep);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        seekBy(skipStep);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const v = videoRef.current;
        if (v) {
          v.muted = false;
          v.volume = Math.min(1, Math.round((v.volume + 0.05) * 100) / 100);
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const v = videoRef.current;
        if (v) {
          v.volume = Math.max(0, Math.round((v.volume - 0.05) * 100) / 100);
        }
      } else if ((e.key === ' ' || e.key.toLowerCase() === 'k') && target?.tagName !== 'BUTTON') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 't' && onToggleTheater) {
        onToggleTheater();
      } else if (e.key.toLowerCase() === 'c' && availableTracks.length > 0) {
        selectTrack(activeTrack >= 0 ? -1 : 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
  };

  const selectTrack = (idx: number) => {
    const nextPreference = idx < 0 ? null : availableTracks[idx] ? subtitleKey(availableTracks[idx]) : null;
    if (onSubtitlePreferenceChange) onSubtitlePreferenceChange(nextPreference);
    else localSubtitlePreference.current = nextPreference;
    setSubtitleUnavailable(false);
    setSubtitleLoading(idx >= 0);
    setSubtitleLoadError(null);
    setActiveTrack(idx);
    if (idx < 0) setCueText([]);
  };

  const togglePiP = () => {
    const v = videoRef.current;
    if (!v || typeof document.exitPictureInPicture !== 'function') return;
    if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => {});
    else if (typeof v.requestPictureInPicture === 'function') void v.requestPictureInPicture().catch(() => {});
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (typeof el.requestFullscreen === 'function') {
      void el
        .requestFullscreen()
        .then(() => {
          const orient = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
          if (orient?.lock && window.matchMedia('(pointer: coarse)').matches) {
            void orient.lock('landscape').catch(() => {});
          }
        })
        .catch(() => {});
    }
  };

  const toggleMenu = (target: ActiveMenu) => setMenu((cur) => (cur === target ? 'none' : target));
  const activeLevels = levels.length > 0 ? levels : (getLevels?.() ?? []);
  const autoQualityLabel = activeQualityLabel ? `Auto · ${activeQualityLabel}` : 'Auto';
  const currentQualityLabel =
    activeLevels.length === 1
      ? `${activeLevels[0].label} · only quality`
      : quality === -1 ? autoQualityLabel : (activeLevels.find((l) => l.index === quality)?.label ?? autoQualityLabel);

  useEffect(() => {
    if (sleepMinutes <= 0) {
      setSleepRemainingSec(0);
      return;
    }
    setSleepRemainingSec(sleepMinutes * 60);
    const interval = setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          videoRef.current?.pause();
          setSleepMinutes(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [sleepMinutes, videoRef]);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [containerRef]);

  const subtitleOverlayRef = useRef<HTMLDivElement>(null);
  const promptStackRef = useRef<HTMLDivElement>(null);
  const subtitleLayoutKey = JSON.stringify([cueText, activeTrack, subStyle]);
  const hasPrompts = Boolean(inIntro || inOutro);

  useLayoutEffect(() => {
    const stack = promptStackRef.current;
    if (!stack || !hasPrompts) return;
    const updateClearance = () => {
      stack.style.setProperty('--prompt-clearance', '0px');
      const subtitles = subtitleOverlayRef.current;
      if (!subtitles) return;
      let clearance = 0;
      for (const prompt of Array.from(stack.children)) {
        const p = prompt.getBoundingClientRect();
        for (const line of Array.from(subtitles.children)) {
          const s = line.getBoundingClientRect();
          if (p.left < s.right && p.right > s.left && p.top < s.bottom + 8 && p.bottom > s.top - 8) {
            clearance = Math.max(clearance, p.bottom - s.top + 8);
          }
        }
      }
      stack.style.setProperty('--prompt-clearance', `${clearance}px`);
    };
    updateClearance();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateClearance);
    observer?.observe(stack);
    if (subtitleOverlayRef.current) observer?.observe(subtitleOverlayRef.current);
    if (containerRef.current) observer?.observe(containerRef.current);
    window.addEventListener('resize', updateClearance);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateClearance);
      stack.style.removeProperty('--prompt-clearance');
    };
  }, [hasPrompts, subtitleLayoutKey, inIntro, inOutro, containerRef]);

  return (
    <>
      {cueText.length > 0 && activeTrack >= 0 && (
        <div
          ref={subtitleOverlayRef}
          style={{
            bottom: controlsHidden
              ? `${subStyle.position}%`
              : `max(${subStyle.position}%, 4.75rem)`,
          }}
          className="pointer-events-none absolute inset-x-4 z-[30] flex flex-col items-center gap-1 text-center transition-[bottom] duration-200"
        >
          {cueText.map((line, i) => {
            const isMusic = /[♪♫♬]|\b(?:music|singing|song|bgm|instrumental)\b/i.test(line);
            const isSound = !isMusic && /^\s*[\[(].*[\])]\s*$/.test(line);
            return (
              <span
                key={i}
                style={{
                  fontSize: `${(subStyle.size / 8.5).toFixed(2)}cqw`,
                  backgroundColor: `rgba(0, 0, 0, ${subStyle.bgOpacity / 100})`,
                }}
                className={`inline-flex max-w-[90%] items-center gap-1.5 whitespace-pre-line rounded-md px-2.5 py-1 leading-snug text-white [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,0.95)] ${
                  subStyle.bold ? 'font-bold' : 'font-medium'
                }`}
              >
                {isMusic && <Music className="h-[0.9em] w-[0.9em] shrink-0 text-accent" aria-hidden="true" />}
                {isSound && <Volume2 className="h-[0.9em] w-[0.9em] shrink-0 text-zinc-300" aria-hidden="true" />}
                <span>{line}</span>
              </span>
            );
          })}
        </div>
      )}
      {menu === 'none' && resumeSeconds > 15 && (onResume || onStartOver) && (
        <div className="pk-player-prompt pointer-events-auto absolute left-3 top-3 z-30 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full border border-[#e59a52]/25 bg-[#17110d]/92 px-2.5 py-1 text-[11px] text-[#f4eadb] shadow-lg backdrop-blur-md">
          <span className="truncate pl-1 font-medium text-[#e5d8c6]">
            {formatPlaybackTime(resumeSeconds)}
          </span>
          {onResume && (
            <button
              type="button"
              onClick={onResume}
              className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90 active:scale-95"
            >
              Resume
            </button>
          )}
          {onStartOver && (
            <button
              type="button"
              onClick={onStartOver}
              className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium text-[#b8a590] transition-colors duration-150 hover:bg-white/10 hover:text-[#f4eadb] active:scale-95"
            >
              Start over
            </button>
          )}
        </div>
      )}
      {sleepRemainingSec > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute right-4 top-3 z-20 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur"
        >
          Sleep timer · {Math.ceil(sleepRemainingSec / 60)}m
        </div>
      )}
      {seekFeedback && (
        <div
          key={seekFeedback.id}
          aria-live="polite"
          className="animate-pk-pop pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/75 px-4 py-1.5 text-sm font-semibold text-white backdrop-blur-md"
        >
          {seekFeedback.label}
        </div>
      )}
      {menu !== 'none' && (
        <div
          aria-hidden="true"
          onClick={() => setMenu('none')}
          className="pointer-events-auto absolute inset-0 z-10"
        />
      )}
      <div className="pk-player-chrome pointer-events-none absolute inset-x-0 bottom-0 z-40 flex flex-col justify-end px-3.5 pb-3 pt-12 text-[#f6eee2]"
        data-controls-hidden={controlsHidden}>
      <div aria-hidden="true" className="pk-chrome-shade pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-[#0d0907]/95 via-[#0d0907]/50 to-transparent" />
      {menu !== 'none' && (
        <div
          data-player-menu="panel"
          style={{ maxHeight: 'max(5rem, min(65dvh, calc(56.25cqw - 6rem)))' }}
          className="animate-pk-popover-up pointer-events-auto mb-2.5 ml-auto w-[17.5rem] max-w-full overflow-y-auto overscroll-contain rounded-xl border border-[#e59a52]/20 bg-[#17110d]/95 p-2 text-xs text-[#f4eadb] shadow-[0_18px_44px_-12px_rgba(0,0,0,0.75)] backdrop-blur-xl [scrollbar-color:rgba(229,154,82,0.28)_transparent] [scrollbar-width:thin]"
        >
          {menu === 'sources' && sourceOptions.length > 0 && (
            <div className="space-y-1.5 p-1">
              <button
                type="button"
                onClick={() => setMenu('settings')}
                className="flex items-center gap-1 px-1 py-0.5 text-[11px] font-medium text-[#b8a590] transition-colors hover:text-[#f4eadb]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Source
              </button>
              <div className="max-h-52 space-y-0.5 overflow-y-auto">
                {sourceOptions.map((src) => {
                  const active = src.value === activeSourceValue;
                  return (
                    <button
                      key={src.value}
                      type="button"
                      disabled={src.disabled}
                      onClick={() => {
                        onSourceChange?.(src.value);
                        setMenu('none');
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors disabled:opacity-40 ${
                        active ? 'bg-accent font-semibold text-accent-ink' : 'hover:bg-white/[0.07]'
                      }`}
                    >
                      <span className="truncate">{src.label}</span>
                      {active && <span>✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {menu === 'quality' && (
            <div className="space-y-1.5 p-1">
              <button
                type="button"
                onClick={() => setMenu('settings')}
                className="flex items-center gap-1 px-1 py-0.5 text-[11px] font-medium text-[#b8a590] transition-colors hover:text-[#f4eadb]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Quality
              </button>
              <div className="max-h-48 space-y-0.5 overflow-y-auto">
                {activeLevels.length === 0 ? (
                  <p className="px-2.5 py-2 text-[11px] text-[#b8a590]">
                    Only one quality is available for this stream.
                  </p>
                ) : activeLevels.length === 1 ? (
                  <div className="flex w-full items-center justify-between rounded-lg bg-accent px-2.5 py-1.5 text-left font-semibold text-accent-ink">
                    <span>{activeLevels[0].label}</span>
                    <span className="text-[10px] font-medium opacity-80">Only quality</span>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onQualityChange(-1);
                        setMenu('none');
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                        quality === -1 ? 'bg-accent font-semibold text-accent-ink' : 'hover:bg-white/[0.07]'
                      }`}
                    >
                      <span>{autoQualityLabel}</span>
                      {quality === -1 && <span>✓</span>}
                    </button>
                    {activeLevels.map((lvl) => (
                      <button
                        key={lvl.index}
                        type="button"
                        onClick={() => {
                          onQualityChange(lvl.index);
                          setMenu('none');
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                          quality === lvl.index ? 'bg-accent font-semibold text-accent-ink' : 'hover:bg-white/[0.07]'
                        }`}
                      >
                        <span>{lvl.label}</span>
                        {quality === lvl.index && <span>✓</span>}
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}

          {menu === 'subtitles' && (
            <div className="space-y-2.5 p-1">
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setMenu('settings')}
                  className="flex items-center gap-1 px-1 py-0.5 text-[11px] font-medium text-[#b8a590] transition-colors hover:text-[#f4eadb]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Subtitles
                </button>
                <div className="max-h-32 space-y-0.5 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => {
                      selectTrack(-1);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                      activeTrack === -1 ? 'bg-accent font-semibold text-accent-ink' : 'hover:bg-white/[0.07]'
                    }`}
                  >
                    <span>Off</span>
                    {activeTrack === -1 && <span>✓</span>}
                  </button>
                  {subtitleLoadError ? (
                    <p role="alert" className="rounded-md bg-red-950/50 px-2.5 py-2 text-[11px] leading-snug text-red-100">
                      {subtitleLoadError} Choose another available track.
                    </p>
                  ) : subtitleUnavailable ? (
                    <p role="status" className="rounded-md bg-amber-950/50 px-2.5 py-2 text-[11px] leading-snug text-amber-100">
                      The selected subtitle is unavailable on this source. Choose another available track.
                    </p>
                  ) : subtitleLoading ? (
                    <p role="status" className="px-2.5 py-1 text-[11px] text-[#b8a590]">Loading subtitles…</p>
                  ) : null}
                  {playlistTrackResolving && <p role="status" className="px-2.5 py-1 text-[11px] text-[#b8a590]">Checking this stream&apos;s subtitles…</p>}
                  {availableTracks.map((track, idx) => (
                    <button
                      key={track.src}
                      type="button"
                      onClick={() => {
                        selectTrack(idx);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                      activeTrackLoaded && activeTrack === idx ? 'bg-accent font-semibold text-accent-ink' : 'hover:bg-white/[0.07]'
                      }`}
                    >
                      <span className="truncate">{track.label}</span>
                    {activeTrackLoaded && activeTrack === idx && <span>✓</span>}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-white/[0.08] px-1 pt-2.5">
                <label className="block space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#b8a590]">
                    <span>Position</span>
                    <span className="tabular-nums text-[#f4eadb]">{subStyle.position}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Subtitle position"
                    min={2}
                    max={40}
                    step={1}
                    value={subStyle.position}
                    onChange={(e) => updateSubStyle({ position: +e.target.value })}
                    className="h-1.5 w-full cursor-pointer accent-accent"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#b8a590]">
                    <span>Size</span>
                    <span className="tabular-nums text-[#f4eadb]">{subStyle.size}px</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Subtitle size"
                    min={12}
                    max={40}
                    step={1}
                    value={subStyle.size}
                    onChange={(e) => updateSubStyle({ size: +e.target.value })}
                    className="h-1.5 w-full cursor-pointer accent-accent"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#b8a590]">
                    <span>Background</span>
                    <span className="tabular-nums text-[#f4eadb]">{subStyle.bgOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Subtitle background"
                    min={0}
                    max={100}
                    step={5}
                    value={subStyle.bgOpacity}
                    onChange={(e) => updateSubStyle({ bgOpacity: +e.target.value })}
                    className="h-1.5 w-full cursor-pointer accent-accent"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[#f4eadb]">
                  <span>Bold</span>
                  <input
                    type="checkbox"
                    aria-label="Bold subtitles"
                    checked={subStyle.bold}
                    onChange={(e) => updateSubStyle({ bold: e.target.checked })}
                    className="accent-accent"
                  />
                </label>
              </div>
            </div>
          )}

          {menu === 'servers' && options.length > 0 && (
            <div className="space-y-1.5 p-1">
              <button
                type="button"
                onClick={() => setMenu('settings')}
                className="flex items-center gap-1 px-1 py-0.5 text-[11px] font-medium text-[#b8a590] transition-colors hover:text-[#f4eadb]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Stream &amp; Audio
              </button>
              <div className="max-h-48 space-y-0.5 overflow-y-auto">
                {options.map((opt, idx) => (
                  <button
                    key={opt.label + idx}
                    type="button"
                    onClick={() => {
                      onSelectOption?.(idx);
                      setMenu('none');
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                      selectedOption === idx ? 'bg-accent font-semibold text-accent-ink' : 'hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {selectedOption === idx && <span>✓</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {menu === 'playback' && (
            <div className="space-y-3 p-1">
              <button
                type="button"
                onClick={() => setMenu('settings')}
                className="flex items-center gap-1 px-1 py-0.5 text-[11px] font-medium text-[#b8a590] transition-colors hover:text-[#f4eadb]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Playback Settings
              </button>

              <div className="space-y-1.5 px-1">
                <p className="text-[11px] text-[#b8a590]">Speed</p>
                <div className="grid grid-cols-3 gap-1">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => onSpeedChange(rate)}
                      className={`rounded-lg py-1.5 text-center font-medium transition-colors ${
                        speed === rate ? 'bg-accent font-semibold text-accent-ink' : 'bg-white/[0.05] text-[#e7dccb] hover:bg-white/[0.1]'
                      }`}
                    >
                      {rate === 1 ? '1x' : `${rate}x`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 px-1">
                <p className="text-[11px] text-[#b8a590]">Seek interval</p>
                <div className="grid grid-cols-4 gap-1">
                  {[5, 10, 15, 30].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        setSkipStep(sec);
                        savePlayerPrefs({ skipStep: sec });
                      }}
                      className={`rounded-lg py-1.5 text-center font-medium transition-colors ${
                        skipStep === sec ? 'bg-accent font-semibold text-accent-ink' : 'bg-white/[0.05] text-[#e7dccb] hover:bg-white/[0.1]'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              {onAutoNextChange && (
                <label className="flex cursor-pointer items-center justify-between rounded-lg bg-white/[0.05] px-2.5 py-2 text-[#f4eadb]">
                  <span>Auto next episode</span>
                  <input
                    type="checkbox"
                    checked={Boolean(autoNext)}
                    onChange={(e) => onAutoNextChange(e.target.checked)}
                    className="accent-accent"
                  />
                </label>
              )}

              {onAutoplayChange && (
                <label className="flex cursor-pointer items-center justify-between rounded-lg bg-white/[0.05] px-2.5 py-2 text-[#f4eadb]">
                  <span>Autoplay on load</span>
                  <input
                    type="checkbox"
                    checked={Boolean(autoplay)}
                    onChange={(e) => onAutoplayChange(e.target.checked)}
                    className="accent-accent"
                  />
                </label>
              )}

              <div className="space-y-1.5 px-1">
                <p className="text-[11px] text-[#b8a590]">Sleep timer</p>
                <div className="grid grid-cols-5 gap-1">
                  {[0, 15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setSleepMinutes(mins)}
                      className={`rounded-lg py-1.5 text-center font-medium transition-colors ${
                        sleepMinutes === mins
                          ? 'bg-accent font-semibold text-accent-ink'
                          : 'bg-white/[0.05] text-[#e7dccb] hover:bg-white/[0.1]'
                      }`}
                    >
                      {mins === 0 ? 'Off' : `${mins}m`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {menu === 'settings' && (() => {
            const activeTrackLabel = subtitleLoadError
              ? 'Subtitle failed to load'
              : subtitleUnavailable
                ? 'Unavailable on source'
              : activeTrackLoaded && availableTracks[activeTrack] ? availableTracks[activeTrack].label : subtitleLoading ? 'Loading…' : 'Off';
            const activeServerLabel = options[selectedOption]?.label || 'Default';
            const qualitySummary = activeLevels.length === 0 ? 'Single quality' : currentQualityLabel;
            return (
              <div className="space-y-0.5">
                {sourceOptions.length > 0 && onSourceChange && (
                  <button
                    type="button"
                    onClick={() => setMenu('sources')}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.07]"
                  >
                    <span className="inline-flex shrink-0 items-center gap-2 text-[#f4eadb]">
                      <Server className="h-3.5 w-3.5 text-[#b8a590]" aria-hidden="true" />
                      Source
                    </span>
                    <span className="inline-flex min-w-0 items-center gap-1 text-[#b8a590]">
                      <span className="truncate">{activeSourceLabel || 'Automatic'}</span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                    </span>
                  </button>
                )}

                {hasSub && hasDub && onAudioChange && (
                  <div className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5">
                    <span className="inline-flex shrink-0 items-center gap-2 text-[#f4eadb]">
                      <Volume2 className="h-3.5 w-3.5 text-[#b8a590]" aria-hidden="true" />
                      Audio
                    </span>
                    <div role="group" aria-label="Audio language" className="inline-flex rounded-full bg-white/[0.07] p-0.5">
                      <button
                        type="button"
                        aria-pressed={audio !== 'dub'}
                        onClick={() => onAudioChange('sub')}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                          audio !== 'dub' ? 'bg-accent text-accent-ink font-semibold' : 'text-[#c9b8a3] hover:text-[#f4eadb]'
                        }`}
                      >
                        Sub
                      </button>
                      <button
                        type="button"
                        aria-pressed={audio === 'dub'}
                        onClick={() => onAudioChange('dub')}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                          audio === 'dub' ? 'bg-accent text-accent-ink font-semibold' : 'text-[#c9b8a3] hover:text-[#f4eadb]'
                        }`}
                      >
                        Dub
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setMenu('quality')}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.07]"
                >
                  <span className="inline-flex shrink-0 items-center gap-2 text-[#f4eadb]">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#b8a590]" aria-hidden="true" />
                    Quality
                  </span>
                  <span className="inline-flex min-w-0 items-center gap-1 text-[#b8a590]">
                    <span className="truncate">{qualitySummary}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                  </span>
                </button>

                <button
                  type="button"
                  disabled={availableTracks.length === 0 && !subtitleUnavailable && !subtitleLoadError && !playlistTrackResolving}
                  onClick={() => setMenu('subtitles')}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.07] disabled:opacity-45"
                >
                  <span className="inline-flex shrink-0 items-center gap-2 text-[#f4eadb]">
                    <Subtitles className="h-3.5 w-3.5 text-[#b8a590]" aria-hidden="true" />
                    Subtitles
                  </span>
                  <span className="inline-flex min-w-0 items-center gap-1 text-[#b8a590]">
                    <span className="truncate">{activeTrackLabel}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                  </span>
                </button>

                {options.length > 1 && onSelectOption && (
                  <button
                    type="button"
                    onClick={() => setMenu('servers')}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.07]"
                  >
                    <span className="inline-flex shrink-0 items-center gap-2 text-[#f4eadb]">
                      <Server className="h-3.5 w-3.5 text-[#b8a590]" aria-hidden="true" />
                      Stream
                    </span>
                    <span className="inline-flex min-w-0 items-center gap-1 text-[#b8a590]">
                      <span className="truncate">{activeServerLabel}</span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setMenu('playback')}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.07]"
                >
                  <span className="inline-flex shrink-0 items-center gap-2 text-[#f4eadb]">
                    <Gauge className="h-3.5 w-3.5 text-[#b8a590]" aria-hidden="true" />
                    Playback Settings
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[#b8a590]">
                    <span className="tabular-nums">{speed === 1 ? '1x' : `${speed}x`}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                  </span>
                </button>

                <div className="my-1 border-t border-white/[0.08]" />

                {onAutoNextChange && (
                  <button
                    type="button"
                    onClick={() => onAutoNextChange(!autoNext)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.07]"
                  >
                    <span className="inline-flex items-center gap-2 text-[#f4eadb]">
                      <Play className="h-3.5 w-3.5 text-[#b8a590]" aria-hidden="true" />
                      Auto next
                    </span>
                    <span
                      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                        autoNext ? 'bg-accent' : 'bg-white/20'
                      }`}
                    >
                      <span
                        className={`h-3 w-3 rounded-full bg-[#fdf8f1] shadow transition-transform ${
                          autoNext ? 'translate-x-3.5' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const next = !autoSkip;
                    setAutoSkip(next);
                    savePlayerPrefs({ autoSkip: next });
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.07]"
                >
                  <span className="inline-flex items-center gap-2 text-[#f4eadb]">
                    <SkipForward className="h-3.5 w-3.5 text-[#b8a590]" aria-hidden="true" />
                    Auto-skip OP / ED
                  </span>
                  <span
                    className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                      autoSkip ? 'bg-accent' : 'bg-white/20'
                    }`}
                  >
                    <span
                      className={`h-3 w-3 rounded-full bg-[#fdf8f1] shadow transition-transform ${
                        autoSkip ? 'translate-x-3.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
              </div>
            );
          })()}
        </div>
      )}

      <div className="pointer-events-auto flex flex-col gap-2">
        <div className="pk-timeline relative">
      {menu === 'none' && (inIntro || inOutro) && (
      <div ref={promptStackRef} className="pk-prompt-stack pointer-events-none absolute inset-x-0 z-30 flex flex-wrap items-end gap-2"
      >
        <button
          type="button"
          onClick={() => skipTo(inIntro ? intro!.end : outro!.end)}
          className="pk-player-prompt pointer-events-auto ml-auto inline-flex items-center gap-1.5 rounded-full border border-[#e59a52]/40 bg-[#17110d]/90 px-3 py-1.5 text-xs font-semibold text-accent shadow-lg backdrop-blur-md transition-colors duration-150 hover:bg-accent hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span>{inIntro ? 'Skip Intro' : 'Skip Outro'}</span>
          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      )}
        <div className="pk-timeline-track relative flex h-3 w-full items-center">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 z-0 h-0.5 -translate-y-1/2 rounded-full bg-white/30" />
          {duration > 0 && bufferedRanges.map((range, index) => {
            const start = Math.max(0, Math.min(100, (range.start / duration) * 100));
            const end = Math.max(start, Math.min(100, (range.end / duration) * 100));
            return end > start ? <span
              key={`${index}:${range.start}:${range.end}`}
              data-buffer-range="true"
              aria-hidden="true"
              title="Buffered video range"
              style={{ left: `${start}%`, width: `${end - start}%` }}
              className="pointer-events-none absolute top-1/2 z-[1] h-0.5 -translate-y-1/2 rounded-full bg-white/85"
            /> : null;
          })}
          {duration > 0 && currentTime > 0 && (
            <span
              data-played-range="true"
              aria-hidden="true"
              style={{ width: `${Math.min(100, (currentTime / duration) * 100)}%` }}
              className="pointer-events-none absolute left-0 top-1/2 z-[2] h-0.5 -translate-y-1/2 rounded-full bg-accent"
            />
          )}
          {duration > 0 &&
            [
              intro ? { ...intro, label: 'Opening' } : null,
              outro ? { ...outro, label: 'Outro' } : null,
            ]
              .filter((seg): seg is { start: number; end: number; label: string } => Boolean(seg && seg.end > seg.start))
              .map((seg) => {
                const startPct = Math.max(0, Math.min(100, (seg.start / duration) * 100));
                const endPct = Math.max(startPct, Math.min(100, (seg.end / duration) * 100));
                const widthPct = endPct - startPct;
                if (widthPct <= 0) return null;
                return (
                  <span
                    key={seg.label}
                    aria-hidden="true"
                    title={seg.label}
                    style={{ left: `${startPct}%`, width: `${widthPct}%` }}
                    className="pointer-events-none absolute top-1/2 z-[3] h-[3px] -translate-y-1/2 rounded-full bg-[#f5dcb0]/90"
                  />
                );
              })}
          <input
            type="range"
            aria-label="Seek"
            min={0}
            max={duration || 100}
            step={1}
            value={Math.min(currentTime, duration || 100)}
            onChange={(e) => {
              if (videoRef.current) videoRef.current.currentTime = +e.target.value;
            }}
            className="pk-seek-range absolute inset-0 z-20 h-3 w-full cursor-pointer bg-transparent accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
        </div>

        </div>
        <div className="pk-native-video-controls pk-playback-controls flex items-center gap-1 text-xs">
          <button
            type="button"
            aria-label={playing ? 'Pause' : 'Play'}
            data-player-primary
            onClick={togglePlay}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-[#fdf8f1] transition-colors hover:bg-white/22"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-[1px]" />}
          </button>

          <button
            type="button"
            aria-label={`Rewind ${skipStep} seconds`}
            title={`Rewind ${skipStep}s (←)`}
            onClick={() => seekBy(-skipStep)}
            className="pk-seek-step flex h-8 items-center gap-0.5 rounded-full px-2 text-[#f0e5d4] transition-colors hover:bg-white/12"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="text-[10px] font-semibold tabular-nums">{skipStep}</span>
          </button>

          <button
            type="button"
            aria-label={`Forward ${skipStep} seconds`}
            title={`Forward ${skipStep}s (→)`}
            onClick={() => seekBy(skipStep)}
            className="pk-seek-step flex h-8 items-center gap-0.5 rounded-full px-2 text-[#f0e5d4] transition-colors hover:bg-white/12"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span className="text-[10px] font-semibold tabular-nums">{skipStep}</span>
          </button>

          <button type="button" aria-label={muted ? 'Unmute' : 'Mute'} onClick={toggleMute} className="flex h-8 w-8 items-center justify-center rounded-full text-[#f0e5d4] transition-colors hover:bg-white/12">
            {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => {
              const v = videoRef.current;
              if (!v) return;
              v.muted = false;
              v.volume = +e.target.value;
            }}
            className="pk-volume hidden h-1 w-16 cursor-pointer accent-accent sm:block"
          />

          <span className="ml-1.5 whitespace-nowrap text-[11.5px] tabular-nums text-[#e5d8c6]">
            {formatPlaybackTime(currentTime)} <span className="opacity-45">/</span> {formatPlaybackTime(duration)}
          </span>

          <div data-player-menu="triggers" className="ml-auto flex items-center gap-0.5">
            {(availableTracks.length > 0 || subtitleUnavailable || subtitleLoadError || playlistTrackResolving) && (
              <button
                type="button"
                aria-label="Subtitles"
                title="Subtitles (C)"
                aria-expanded={menu === 'subtitles'}
                onClick={() => toggleMenu('subtitles')}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/12 active:scale-95 ${
                  menu === 'subtitles' || activeTrackLoaded ? 'text-accent' : 'text-[#e5d8c6]'
                }`}
              >
                <Subtitles className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              aria-label="Player settings"
              title="Settings"
              aria-expanded={menu === 'settings'}
              onClick={() => toggleMenu('settings')}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/12 active:scale-95 ${menu !== 'none' && menu !== 'subtitles' ? 'text-accent' : 'text-[#e5d8c6]'}`}
            >
              <Settings className="h-4 w-4" />
            </button>

            {pipSupported && (
              <button type="button" aria-label="Picture in picture" title="Picture in picture" onClick={togglePiP} className="flex h-8 w-8 items-center justify-center rounded-full text-[#e5d8c6] transition-colors hover:bg-white/12 active:scale-95">
                <PictureInPicture2 className="h-4 w-4" />
              </button>
            )}

            {onToggleTheater && (
              <button
                type="button"
                aria-label={theaterMode ? 'Exit theater mode' : 'Theater mode'}
                aria-pressed={theaterMode}
                title="Theater mode (T)"
                onClick={onToggleTheater}
                className={`hidden h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/12 active:scale-95 lg:inline-flex ${
                  theaterMode ? 'text-accent' : 'text-[#e5d8c6]'
                }`}
              >
                <RectangleHorizontal className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              title="Fullscreen (F)"
              onClick={toggleFullscreen}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#e5d8c6] transition-colors hover:bg-white/12 active:scale-95"
            >
              {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
