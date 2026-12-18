'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Lamp,
  Monitor,
  RotateCw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react';
import type { StoryItem, StoryRelation } from '@/types/story';
import { anilistId, aniXoUrl, bingeApiUrl, cineSrcUrl, embedUrl, justPlayUrl, megaPlayUrl, megaVidUrl, providerId, vidNestUrl, vixSrcUrl } from '@/lib/media/providers';
import { getEpisodeStates, markEpisodeInProgress, markEpisodeWatched, toggleEpisodeWatched, type EpisodeWatchMap } from '@/lib/media/watched';
import { loadPlayerPrefs, savePlayerPrefs } from '@/lib/media/playerPrefs';
import { EpisodePicker } from './EpisodePicker';
import { AnimePahe } from './AnimePahe';
import { CineProPlayer } from './CineProPlayer';
import { TvEpisodePanel, type TvEpisodeInfo } from './TvEpisodePanel';
import { ServerSelector, type ServerOptionItem } from './ServerSelector';
import { Select } from '@/components/ui/Select';
import {
  LocalScreeningVideo,
  OtherWaysAccordion,
  ScreeningToggleSwitch,
} from './ScreeningControls';
import { useStreamingProviders } from '@/hooks/useStreamingSources';
import { Button } from '../ui/Button';

const SERVER_LABELS: Record<string, string> = {
  Episodes: 'Yorozuya',
  Miruro: 'Shinpachi',
  BingeAPI: 'Sadaharu',
  VixSrc: 'Otae',
  CineSrc: 'Takasugi',
  VidSrc: 'Hijikata',
  VidLink: 'Katsura',
  MegaPlay: 'Gintoki',
  MegaVid: 'Kagura',
  AniXo: 'Okita',
  JustPlay: 'Elizabeth',
};
const serverLabel = (name: string) => SERVER_LABELS[name] ?? name;

function saved(key: string) {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}
function remember(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* Private session */
  }
}

export function StoryPlayer({
  story,
  onlineEnabled = false,
  relations = [],
}: {
  story: StoryItem;
  trailer?: string | null;
  onlineEnabled?: boolean;
  relations?: StoryRelation[];
}) {
  const id = providerId(story);
  const aniId = anilistId(story);
  const type = story.mediaType;
  const key = 'pokayori:play:' + story.id;
  const [season, setSeason] = useState(() => saved(key + ':season') || 1);

  const [dub, setDub] = useState(false);
  const solo = type === 'anime' && id === 52299;
  const anime = type === 'anime';
  const isAnimeLike =
    anime ||
    Boolean(aniId) ||
    (story.genres ?? []).some((g) => /^anime$/i.test(g.trim())) ||
    (story.originalLanguage?.toLowerCase() === 'ja' &&
      (story.genres ?? []).some((g) => /animation/i.test(g))) ||
    ['spirited-away-movie', 'a-silent-voice-movie', 'look-back-movie'].includes(story.id);
  const [seasonMax, setSeasonMax] = useState<number | null>(null);
  const [activeTvEpisode, setActiveTvEpisode] = useState<TvEpisodeInfo | null>(null);
  const max = solo
    ? 12
    : type === 'tv' && seasonMax
      ? seasonMax
      : anime && story.totalUnits
        ? story.totalUnits
        : 9999;
  const [episode, setEpisode] = useState(() => Math.min(saved(key + ':episode') || 1, max));
  const [watchStates, setWatchStates] = useState<EpisodeWatchMap>(() => ({}));
  const [server, setServer] = useState(anime ? 'Episodes' : isAnimeLike ? 'Yorozuya' : 'BingeAPI');
  const position = key + ':' + season + ':' + episode;
  const [showPlayers, setShowPlayers] = useState(false);
  const [dimLights, setDimLights] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsMenuRef = useRef<HTMLDivElement>(null);

  const [localMovieFile, setLocalMovieFile] = useState<File | null>(null);
  const [localTvFiles, setLocalTvFiles] = useState<Record<number, File>>({});
  const [localNotice, setLocalNotice] = useState('');

  const streamMediaType = type === 'movie' || type === 'tv' ? type : 'anime';
  const { providers: liveProviders } = useStreamingProviders(streamMediaType);
  const [auto, setAuto] = useState(() => loadPlayerPrefs().autoNext);
  // Capture theme once on mount so theme switching never reloads the active iframe mid-playback
  const [bingeTheme] = useState<'midnight-lamp' | 'warm-sepia' | 'sunlit-paper'>(() => {
    if (typeof document === 'undefined') return 'midnight-lamp';
    const attr = document.documentElement.getAttribute('data-theme');
    return attr === 'warm-sepia' || attr === 'sunlit-paper' ? attr : 'midnight-lamp';
  });
  const [theaterMode, setTheaterMode] = useState(() => loadPlayerPrefs().theaterMode);
  const frame = useRef<HTMLIFrameElement>(null);
  const lastIframeSaveRef = useRef<number>(-1);

  useEffect(() => {
    if (!dimLights) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDimLights(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dimLights]);

  useEffect(() => {
    if (!prefsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPrefsOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (prefsMenuRef.current && !prefsMenuRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [prefsOpen]);

  function toggleTheaterMode() {
    setTheaterMode((prev) => {
      const next = !prev;
      savePlayerPrefs({ theaterMode: next });
      return next;
    });
  }

  function handleAutoChange(next: boolean) {
    setAuto(next);
    savePlayerPrefs({ autoNext: next });
  }

  const next = type !== 'movie' && episode < max;
  const [start, setStart] = useState(() => saved(position));
  const legacy = !id && !aniId && !anime;
  const [hardSub, setHardSub] = useState(false);
  const [reload, setReload] = useState(0);
  const [failoverNote, setFailoverNote] = useState('');

  const url =
    (id || aniId) && server === 'MegaPlay'
      ? megaPlayUrl(episode, dub, id, aniId)
      : aniId && server === 'AniXo'
        ? aniXoUrl(aniId, episode, dub)
        : id && server === 'MegaVid'
          ? megaVidUrl(id, episode, dub)
          : aniId && server === 'VidNest'
            ? vidNestUrl(aniId, episode, dub)
            : solo && server === 'BingeAPI'
              ? bingeApiUrl('tv', 127532, 1, episode, { theme: bingeTheme })
              : solo && server === 'VidSrc'
                ? embedUrl('tv', 127532, 1, episode, false, true, 0)
                : id && server === 'BingeAPI'
                  ? bingeApiUrl(type, id, season, episode, { theme: bingeTheme })
                  : id && server === 'VixSrc'
                    ? vixSrcUrl(type, id, season, episode)
                    : id && server === 'CineSrc'
                      ? cineSrcUrl(type, id, season, episode)
                      : id && server === 'JustPlay'
                        ? justPlayUrl(id, episode, dub, hardSub)
                        : id
                          ? embedUrl(type, id, season, episode, dub, server === 'VidSrc', start)
                          : '';

  const handleCineProFallback = useCallback(() => {
    setServer('BingeAPI');
    setFailoverNote('CinePro Core had no direct HLS stream right now — switched to Sadaharu.');
  }, []);

  const select = useCallback(
    (s: number, e: number) => {
      setSeason(s);
      setEpisode(e);
      setStart(saved(key + ':' + s + ':' + e));
      remember(key + ':season', s);
      remember(key + ':episode', e);
    },
    [key]
  );

  useEffect(() => {
    if (type === 'movie') return;
    setWatchStates(getEpisodeStates(story.id));
  }, [story.id, type]);

  // For external iframe servers that don't expose <video> timeupdate, mark as in_progress on open.
  useEffect(() => {
    if (type === 'movie') return;
    if (server === 'Episodes' || server === 'Yorozuya' || server === 'Miruro' || server === 'CinePro') return;
    setWatchStates(markEpisodeInProgress(story.id, season, episode));
  }, [story.id, type, server, season, episode]);

  function handleProgress(s: number, e: number, fraction: number) {
    setWatchStates(markEpisodeInProgress(story.id, s, e, fraction));
  }

  function handleComplete(s: number, e: number) {
    setWatchStates(markEpisodeWatched(story.id, s, e));
  }

  function handleToggleWatched(s: number, e: number) {
    setWatchStates(toggleEpisodeWatched(story.id, s, e));
  }

  function handleTvLocalFolder(fileList: FileList) {
    const videos = Array.from(fileList)
      .filter((f) => /\.(mp4|m4v|webm|mov|mkv)$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!videos.length) {
      setLocalNotice('No video files found in the selected folder.');
      return;
    }
    const mapped: Record<number, File> = {};
    videos.forEach((video, i) => {
      const match = video.name.match(/(?:s\d+e|episode[ ._-]*|ep[ ._-]*|^| - )0*(\d{1,4})(?!\d)/i);
      const n = match ? +match[1] : i + 1;
      if (n >= 1) mapped[n] = video;
    });
    setLocalTvFiles((prev) => ({ ...prev, ...mapped }));
    setLocalNotice('');
    if (!mapped[episode]) {
      const firstEp = Math.min(...Object.keys(mapped).map(Number));
      if (Number.isFinite(firstEp)) select(season, firstEp);
    }
  }

  useEffect(() => {
    if (legacy || (server !== 'VidLink' && server !== 'BingeAPI')) return;
    function receive(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      if (server === 'BingeAPI') {
        if (event.origin !== 'https://bingeapi.st' || event.data?.source !== 'bingeapi_player') return;
        if (event.data.event === 'ended') {
          remember(position, 0);
          handleComplete(season, episode);
          if (auto && next) select(season, episode + 1);
        } else if (event.data.event === 'time' && Number.isFinite(event.data.info) && event.data.info >= 0) {
          const sec = Math.floor(event.data.info);
          if (lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
            lastIframeSaveRef.current = sec;
            remember(position, sec);
          }
        } else if (event.data.event === 'error') {
          setFailoverNote('Sadaharu could not load this title right now. Try reloading or checking Other ways to watch.');
        }
        return;
      }
      if (event.origin !== 'https://vidlink.pro' || event.data?.type !== 'PLAYER_EVENT') return;
      const data = event.data.data;
      if (data?.event === 'ended') {
        remember(position, 0);
        handleComplete(season, episode);
        if (auto && next) select(season, episode + 1);
      } else if (Number.isFinite(data?.currentTime) && data.currentTime >= 0) {
        const sec = Math.floor(data.currentTime);
        if (lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
          lastIframeSaveRef.current = sec;
          remember(position, sec);
        }
        if (Number.isFinite(data?.duration) && data.duration > 0) {
          handleProgress(season, episode, data.currentTime / data.duration);
        }
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  });

  if (story.status === 'upcoming') {
    return (
      <section aria-label="Upcoming release" className="rounded-2xl border border-border bg-surface p-6 text-center">
        <h2 className="font-display text-xl font-semibold">Not released yet</h2>
        <p className="mt-2 text-sm text-muted">
          {story.title} hasn&apos;t aired yet
          {story.releaseDate ? ` (scheduled ${story.releaseDate})` : story.year ? ` (${story.year})` : ''}.
          {type === 'movie' ? ' It will be available to watch once released.' : ' Episodes will appear once it releases.'}
        </p>
      </section>
    );
  }

  const providerHealthById = new Map(liveProviders.map((p) => [p.id, p]));
  const rawServerList =
    type === 'anime'
      ? [
          'Episodes',
          'Miruro',
          ...(id || aniId ? ['MegaPlay'] : []),
          ...(aniId ? ['AniXo'] : []),
          ...(id ? ['MegaVid'] : []),
          ...(solo ? ['BingeAPI', 'VidSrc'] : []),
        ]
      : isAnimeLike
        ? ['Yorozuya', 'Miruro', 'BingeAPI', 'VixSrc', 'CineSrc', 'VidSrc', 'VidLink', 'CinePro']
        : ['BingeAPI', 'VixSrc', 'CineSrc', 'VidSrc', 'VidLink', 'CinePro'];

  const selectorOptions: ServerOptionItem[] = rawServerList.map((name) => {
    if (name === 'CinePro') {
      const p = providerHealthById.get('cinepro');
      return {
        id: name,
        name: 'Pokayori HLS (CinePro)',
        format: 'HLS',
        status: p ? (p.enabled ? p.health.status : 'unavailable') : 'unavailable',
        latencyMs: p?.health.latencyMs,
      };
    }
    if (name === 'BingeAPI') {
      const p = providerHealthById.get('bingebang');
      return {
        id: name,
        name: serverLabel(name),
        format: 'Embed',
        status: p ? (p.enabled ? p.health.status : 'unavailable') : 'healthy',
        latencyMs: p?.health.latencyMs,
      };
    }
    if (name === 'Episodes' || name === 'Yorozuya') {
      const p = providerHealthById.get('anime-hls');
      return {
        id: name,
        name: serverLabel(name),
        format: 'HLS',
        status: p ? (p.enabled ? p.health.status : 'unavailable') : 'healthy',
        latencyMs: p?.health.latencyMs,
      };
    }
    if (name === 'Miruro') {
      const p = providerHealthById.get('miruro-hls');
      return {
        id: name,
        name: serverLabel(name),
        format: 'HLS',
        status: p ? (p.enabled ? p.health.status : 'unavailable') : 'healthy',
        latencyMs: p?.health.latencyMs,
      };
    }
    return {
      id: name,
      name: serverLabel(name),
      format: 'Embed',
      status: 'healthy',
    };
  });

  const quickSources = (
    type === 'anime'
      ? selectorOptions.filter((o) => o.id === 'Episodes' || o.id === 'Miruro')
      : isAnimeLike
        ? selectorOptions.filter((o) => o.id === 'Yorozuya' || o.id === 'Miruro' || o.id === 'BingeAPI')
        : selectorOptions.filter((o) => o.id === 'BingeAPI' || o.id === 'CinePro')
  ).filter((o) => o.status !== 'unavailable' || o.id === server);

  const activeServerOption = selectorOptions.find((o) => o.id === server);
  const activeServerFormat = activeServerOption?.format ?? 'Embed';

  const handleSelectServer = (name: string) => {
    setShowPlayers(false);
    setLocalMovieFile(null);
    setServer(name);
    setFailoverNote('');
    setStart(saved(position));
  };

  // Shared Screening Room Server + Preferences Toolbar for Movie & TV
  const renderServerSection = () => {
    // When only one server is enabled (e.g. Sadaharu), render a quiet single active state
    if (quickSources.length <= 1) {
      return (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
            <span>{serverLabel(server)}</span>
          </span>
          <span aria-hidden="true" className="text-border">·</span>
          <span>{activeServerFormat}</span>
          <span aria-hidden="true" className="text-border">·</span>
          <span className="text-accent">Active</span>
        </div>
      );
    }

    return (
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted">Streaming server</p>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Streaming server">
          {quickSources.map((opt) => {
            const active = opt.id === server;
            const unavailable = opt.disabled || opt.status === 'unavailable';
            return (
              <button
                key={opt.id}
                type="button"
                disabled={unavailable}
                aria-pressed={active}
                onClick={() => handleSelectServer(opt.id)}
                className={`flex min-w-[7.5rem] flex-col gap-0.5 rounded-lg border px-3.5 py-2 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? 'border-accent bg-surface text-ink'
                    : 'border-border bg-bg text-muted hover:border-accent hover:bg-surface hover:text-ink'
                }`}
              >
                <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span>{opt.name}</span>
                  {active && <Check size={12} className="text-accent" aria-hidden="true" />}
                </span>
                <span className="text-[10px] text-muted">
                  {opt.format}
                  {active ? ' · Active' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderViewingPrefsControls = () => (
    <div className="relative flex flex-wrap items-center gap-1.5" ref={prefsMenuRef}>
      <button
        type="button"
        aria-pressed={dimLights}
        onClick={() => setDimLights((v) => !v)}
        className={`inline-flex min-h-10 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 sm:min-h-8 ${
          dimLights ? 'bg-surface text-accent' : 'text-muted hover:bg-surface hover:text-ink'
        }`}
      >
        <Lamp size={14} aria-hidden="true" />
        <span>{dimLights ? 'Lights on' : 'Dim lights'}</span>
      </button>
      <button
        type="button"
        aria-pressed={theaterMode}
        onClick={toggleTheaterMode}
        className={`hidden min-h-8 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 lg:inline-flex ${
          theaterMode ? 'bg-surface text-accent' : 'text-muted hover:bg-surface hover:text-ink'
        }`}
      >
        <Monitor size={14} aria-hidden="true" />
        <span>{theaterMode ? 'Exit cinema' : 'Cinema'}</span>
      </button>
      <button
        type="button"
        aria-label="Playback preferences"
        aria-expanded={prefsOpen}
        onClick={() => setPrefsOpen((v) => !v)}
        className={`inline-flex h-10 w-10 items-center justify-center rounded-md transition-colors duration-150 sm:h-8 sm:w-8 ${
          prefsOpen ? 'bg-surface text-accent' : 'text-muted hover:bg-surface hover:text-ink'
        }`}
      >
        <SlidersHorizontal size={14} aria-hidden="true" />
      </button>

      {prefsOpen && (
        <div
          role="dialog"
          aria-label="Playback preferences"
          className="absolute bottom-full right-0 z-30 mb-2 w-64 space-y-2.5 rounded-lg border border-border bg-surface p-3.5 text-xs shadow-cozy-lg"
        >
          <div className="flex items-center justify-between">
            <span className="font-medium text-ink">Playback preferences</span>
            <strong className="font-medium text-accent">{serverLabel(server)}</strong>
          </div>
          <p className="text-[11px] leading-relaxed text-muted">
            Quality, audio and subtitle controls are managed inside the {serverLabel(server)} player.
          </p>
          <div className="space-y-1 border-t border-border pt-2">
            {url && server !== 'CinePro' && server !== 'Yorozuya' && server !== 'Miruro' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setReload((n) => n + 1);
                    setPrefsOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-muted transition-colors hover:bg-elevated hover:text-ink"
                >
                  <RotateCw size={12} aria-hidden="true" />
                  <span>Reload player</span>
                </button>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setPrefsOpen(false)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-muted transition-colors hover:bg-elevated hover:text-ink"
                >
                  <ExternalLink size={12} aria-hidden="true" />
                  <span>Open in new tab</span>
                </a>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );

  // 1. Anime Native HLS Screening Room (Approved Reference — Unchanged)
  if (server === 'Episodes' || server === 'Miruro') {
    return (
      <div className="space-y-4">
        <div className="min-w-0 space-y-4">
          {failoverNote && <p role="status" className="text-xs text-accent">{failoverNote}</p>}
          <EpisodePicker
            preferredSource={server === 'Miruro' ? 'miruro' : 'auto'}
            onSelectSource={handleSelectServer}
            showAlternatePlayers={showPlayers}
            onToggleAlternatePlayers={() => setShowPlayers((v) => !v)}
            alternatePlayersSlot={
              <ServerSelector
                options={selectorOptions}
                selectedId={server}
                onSelect={handleSelectServer}
              />
            }
            onlineEnabled={onlineEnabled}
            story={story}
            solo={solo}
            episode={episode}
            select={(n) => select(1, n)}
            watchStates={watchStates}
            onProgress={(n, frac) => handleProgress(1, n, frac)}
            onComplete={(n) => handleComplete(1, n)}
            onToggleWatched={(n) => handleToggleWatched(1, n)}
            relations={relations}
            onUseServer={id || aniId ? handleSelectServer : undefined}
          />
        </div>
      </div>
    );
  }

  // 2. TV Shows Screening Room (Matches Approved Anime Layout & Cinematic Episode Collection)
  if (type === 'tv' && id) {
    const activeTvFile = localTvFiles[episode];
    const currentEpTitle = activeTvEpisode?.name || `Episode ${episode}`;

    return (
      <div className="space-y-4">
        {dimLights && (
          <div
            aria-hidden="true"
            onClick={() => setDimLights(false)}
            className="fixed inset-0 z-20 bg-black/75 transition-opacity"
          />
        )}

        {failoverNote && <p role="status" className="text-xs text-accent">{failoverNote}</p>}

        <div
          className={`grid grid-cols-1 gap-6 ${
            theaterMode
              ? ''
              : 'lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem] lg:items-stretch'
          }`}
        >
          {/* Left / Main Screening Column */}
          <div className="min-w-0 space-y-4">
            {/* Stable Player Stage (never remounts on Cinema Mode or Dim Lights) */}
            <div className={`relative ${dimLights ? 'z-30' : ''}`}>
              {activeTvFile ? (
                <LocalScreeningVideo
                  key={episode + activeTvFile.name + activeTvFile.lastModified}
                  file={activeTvFile}
                  onNext={() => {
                    handleComplete(season, episode);
                    if (localTvFiles[episode + 1]) select(season, episode + 1);
                  }}
                  onClear={() =>
                    setLocalTvFiles((prev) => {
                      const nextFiles = { ...prev };
                      delete nextFiles[episode];
                      return nextFiles;
                    })
                  }
                />
              ) : server === 'CinePro' ? (
                <CineProPlayer
                  hideEpisodeBar
                  story={story}
                  tmdbId={id}
                  season={season}
                  episode={episode}
                  maxEpisode={max}
                  onSelect={select}
                  onSwitchServer={handleCineProFallback}
                />
              ) : server === 'Yorozuya' || server === 'Miruro' ? (
                <AnimePahe
                  key={episode}
                  preferredSource={server === 'Miruro' ? 'miruro' : 'auto'}
                  onlineEnabled={onlineEnabled}
                  story={story}
                  episode={episode}
                  onNext={next ? () => select(season, episode + 1) : undefined}
                  onUseServer={handleSelectServer}
                  theaterMode={theaterMode}
                  onToggleTheater={toggleTheaterMode}
                />
              ) : (
                <iframe
                  key={url + reload}
                  ref={frame}
                  title={story.title}
                  src={url}
                  referrerPolicy="strict-origin"
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="aspect-video w-full rounded-xl bg-black"
                />
              )}
            </div>

            {/* Consolidated Screening Room Controls */}
            <div className="space-y-4">
              {/* 1. Current Episode Information & Previous / Next Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs tabular-nums text-muted">
                    {season === 0 ? 'Specials' : `Season ${season}`} · Episode {String(episode).padStart(2, '0')}
                    {activeTvEpisode?.runtime ? ` · ${activeTvEpisode.runtime} min` : ''}
                  </p>
                  <h2 className="truncate font-display text-lg font-semibold leading-snug text-ink sm:text-xl">
                    {currentEpTitle}
                  </h2>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous"
                    title="Previous episode"
                    disabled={episode <= 1}
                    onClick={() => select(season, episode - 1)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <SkipBack size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={!next}
                    onClick={() => select(season, episode + 1)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <span>Next episode</span>
                    <SkipForward size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* 2. Streaming Server + Viewing Preferences Toolbar */}
              <div className={`flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5 ${dimLights ? 'relative z-30' : ''}`}>
                <div className="flex flex-wrap items-center gap-4">
                  {quickSources.length <= 1 ? (
                    renderServerSection()
                  ) : null}
                  {(server === 'VidLink' || server === 'BingeAPI') && (
                    <ScreeningToggleSwitch
                      checked={auto}
                      onChange={handleAutoChange}
                      label="Auto next"
                    />
                  )}
                </div>

                {renderViewingPrefsControls()}
              </div>

              {quickSources.length > 1 && (
                <div className="border-t border-border pt-3.5">
                  {renderServerSection()}
                </div>
              )}

              {/* 3. Other Ways to Watch */}
              <OtherWaysAccordion
                externalLinks={story.externalLinks}
                embedUrl={server !== 'CinePro' && server !== 'Yorozuya' && server !== 'Miruro' ? url : undefined}
                serverDisplayName={serverLabel(server)}
                onReload={
                  server !== 'CinePro' && server !== 'Yorozuya' && server !== 'Miruro'
                    ? () => setReload((n) => n + 1)
                    : undefined
                }
                onLocalFile={(picked) => {
                  setLocalTvFiles((prev) => ({ ...prev, [episode]: picked }));
                  setLocalNotice('');
                }}
                onLocalFolder={handleTvLocalFolder}
                localNotice={localNotice}
                showAlternatePlayers={showPlayers}
                onToggleAlternatePlayers={() => setShowPlayers((v) => !v)}
                alternatePlayersSlot={
                  <ServerSelector
                    options={selectorOptions}
                    selectedId={server}
                    onSelect={handleSelectServer}
                  />
                }
              />
            </div>
          </div>

          {/* Right Sidebar (default) or Full-Width Cinematic Gallery (Cinema Mode) */}
          <TvEpisodePanel
            tmdbId={id}
            season={season}
            episode={episode}
            theaterMode={theaterMode}
            storyBackdrop={story.bannerImage || story.coverImage}
            onSelect={select}
            onSeasonEpisodeCount={setSeasonMax}
            onActiveEpisodeMeta={setActiveTvEpisode}
            watchStates={watchStates}
            onToggleWatched={handleToggleWatched}
          />
        </div>
      </div>
    );
  }

  // 3. Movie Screening Room (Quiet, Centered Private Cinema — No Episode Sidebar)
  if (type === 'movie' && id) {
    return (
      <div className={`mx-auto w-full space-y-4 ${theaterMode ? 'max-w-none' : 'max-w-[68rem]'}`}>
        {dimLights && (
          <div
            aria-hidden="true"
            onClick={() => setDimLights(false)}
            className="fixed inset-0 z-20 bg-black/75 transition-opacity"
          />
        )}

        {failoverNote && <p role="status" className="text-xs text-accent">{failoverNote}</p>}

        {/* Stable Movie Screening Stage (never remounts on Cinema Mode or Dim Lights) */}
        <div className={`relative ${dimLights ? 'z-30' : ''}`}>
          {localMovieFile ? (
            <LocalScreeningVideo
              key={localMovieFile.name + localMovieFile.lastModified}
              file={localMovieFile}
              onClear={() => setLocalMovieFile(null)}
            />
          ) : server === 'CinePro' ? (
            <CineProPlayer
              story={story}
              tmdbId={id}
              season={1}
              episode={1}
              maxEpisode={1}
              onSelect={select}
              onSwitchServer={handleCineProFallback}
            />
          ) : server === 'Yorozuya' || server === 'Miruro' ? (
            <AnimePahe
              key={story.id}
              preferredSource={server === 'Miruro' ? 'miruro' : 'auto'}
              onlineEnabled={onlineEnabled}
              story={story}
              episode={1}
              onUseServer={handleSelectServer}
              theaterMode={theaterMode}
              onToggleTheater={toggleTheaterMode}
            />
          ) : (
            <iframe
              key={url + reload}
              ref={frame}
              title={story.title}
              src={url}
              referrerPolicy="strict-origin"
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              className="aspect-video w-full rounded-xl bg-black"
            />
          )}
        </div>

        {/* Movie Playback Toolbar */}
        <div className="space-y-4">
          {quickSources.length > 1 && (
            <div className="border-t border-border pt-3.5">
              {renderServerSection()}
            </div>
          )}

          <div className={`flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5 ${dimLights ? 'relative z-30' : ''}`}>
            <div>
              {quickSources.length <= 1 ? (
                renderServerSection()
              ) : (
                <span className="text-xs text-muted">
                  Playing via <span className="font-medium text-ink">{serverLabel(server)}</span>
                </span>
              )}
            </div>

            {renderViewingPrefsControls()}
          </div>

          <OtherWaysAccordion
            externalLinks={story.externalLinks}
            embedUrl={server !== 'CinePro' && server !== 'Yorozuya' && server !== 'Miruro' ? url : undefined}
            serverDisplayName={serverLabel(server)}
            onReload={
              server !== 'CinePro' && server !== 'Yorozuya' && server !== 'Miruro'
                ? () => setReload((n) => n + 1)
                : undefined
            }
            onLocalFile={(picked) => {
              setLocalMovieFile(picked);
              setLocalNotice('');
            }}
            localNotice={localNotice}
            showAlternatePlayers={showPlayers}
            onToggleAlternatePlayers={() => setShowPlayers((v) => !v)}
            alternatePlayersSlot={
              <ServerSelector
                options={selectorOptions}
                selectedId={server}
                onSelect={handleSelectServer}
              />
            }
          />
        </div>
      </div>
    );
  }

  // 4. Fallback / Anime Alternate Embed Players (Gintoki, Kagura, Okita, etc.)
  return (
    <div className="space-y-4">
      {(id || aniId || type === 'anime') && (
        <div className="min-w-0 space-y-4">
          {failoverNote && <p role="status" className="text-xs text-accent">{failoverNote}</p>}
          {solo && episode === 1 && (
            <a
              className="inline-block text-sm text-accent underline"
              target="_blank"
              rel="noreferrer"
              href="https://www.crunchyroll.com/watch/G9DUEMW42/im-used-to-it"
            >
              Watch episode 1 on Crunchyroll
            </a>
          )}
          {!legacy && (
            <>
              <iframe
                key={url + reload}
                ref={frame}
                title={story.title}
                src={url}
                referrerPolicy="strict-origin"
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                className="aspect-video w-full rounded-xl bg-black"
              />

              <div className="flex flex-wrap items-center gap-3 text-sm">
                {type !== 'movie' && (
                  <>
                    <Button variant="secondary" disabled={episode <= 1} onClick={() => select(season, episode - 1)}>
                      Previous
                    </Button>
                    <label>
                      Episode{' '}
                      <input
                        className="w-20 rounded bg-bg p-2"
                        type="number"
                        min={1}
                        max={max}
                        value={episode}
                        onChange={(e) => e.target.validity.valid && select(season, +e.target.value || 1)}
                      />
                    </label>
                    <Button variant="secondary" disabled={!next} onClick={() => select(season, episode + 1)}>
                      Next
                    </Button>
                    {(server === 'VidLink' || server === 'BingeAPI') && (
                      <label>
                        <input type="checkbox" checked={auto} onChange={(e) => handleAutoChange(e.target.checked)} /> Auto next
                      </label>
                    )}
                  </>
                )}
                {type === 'anime' &&
                  !(server === 'JustPlay' && hardSub) &&
                  server !== 'VidSrc' &&
                  server !== 'BingeAPI' && (
                    <Select
                      aria-label="Audio"
                      size="sm"
                      value={dub ? 'dub' : 'sub'}
                      onValueChange={(v) => setDub(v === 'dub')}
                      options={[
                        { value: 'sub', label: 'Subbed' },
                        { value: 'dub', label: 'Dubbed' },
                      ]}
                    />
                  )}
              </div>

              <details className="text-sm text-muted">
                <summary className="cursor-pointer py-2 hover:text-accent">Playback help</summary>
                <p className="text-xs text-muted">
                  External player. Availability, ads and quality controls depend on {serverLabel(server)}. If playback fails, try another source.
                </p>
                {server === 'JustPlay' && (
                  <label className="block text-sm">
                    <input type="checkbox" checked={hardSub} onChange={(e) => setHardSub(e.target.checked)} /> Use Pahe subtitles through JustPlay
                  </label>
                )}
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <button className="text-accent underline" onClick={() => setReload((n) => n + 1)}>
                    Reload player
                  </button>
                  {type === 'anime' && (
                    <button
                      className="text-accent underline"
                      onClick={() => {
                        setShowPlayers(false);
                        setServer('Episodes');
                        setStart(saved(position));
                      }}
                    >
                      Back to episodes
                    </button>
                  )}
                </div>
                <a className="inline-block text-xs text-accent underline" target="_blank" rel="noreferrer" href={url}>
                  Open {serverLabel(server)} in a new tab
                </a>
              </details>
            </>
          )}

          <div className="space-y-2.5 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 text-xs">
                <span className="mr-1.5 text-muted">Source</span>
                {!showPlayers &&
                  quickSources.map((opt) => {
                    const active = opt.id === server;
                    const unavailable = opt.disabled || opt.status === 'unavailable';
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={unavailable}
                        aria-pressed={active}
                        onClick={() => handleSelectServer(opt.id)}
                        className={`relative inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
                          active ? 'bg-surface font-semibold text-ink' : 'text-muted hover:bg-surface hover:text-ink'
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-accent"
                          />
                        )}
                        <span>{opt.name}</span>
                        <span className={`text-[10px] ${opt.format === 'HLS' ? 'text-accent' : 'text-muted opacity-75'}`}>
                          {opt.format}
                        </span>
                      </button>
                    );
                  })}
              </div>
              <button
                type="button"
                className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-muted transition-colors duration-150 hover:bg-surface hover:text-ink"
                aria-expanded={showPlayers}
                onClick={() => setShowPlayers(!showPlayers)}
              >
                {showPlayers ? 'Hide alternate players' : 'Player: ' + serverLabel(server) + ' · Change'}
              </button>
            </div>

            {showPlayers && (
              <ServerSelector options={selectorOptions} selectedId={server} onSelect={handleSelectServer} />
            )}
          </div>
        </div>
      )}

      {legacy && (
        <section aria-label="Online source availability" className="border-t border-border py-8 text-center">
          <h2 className="font-display text-xl font-semibold">No additional online player available</h2>
          <p className="mt-2 text-sm text-muted">
            Check the title&apos;s provider links below or select another streaming source above.
          </p>
          {anime && (
            <Button className="mt-4" onClick={() => setServer('Episodes')}>
              Back to episodes
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
