'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { playbackTitle } from '@/lib/media/playbackTitle';
import { usePlaybackTitle } from '@/lib/media/usePlaybackTitle';
import { ExternalLink, Lamp, Maximize, Minimize, Monitor, RotateCw, Settings2, SkipBack, SkipForward } from 'lucide-react';
import { isBingePlayerMessage } from '@/lib/media/bingeSeek';
import { STELLAR_ORIGIN, stellarMessage, stellarUrl, type StellarIdentity } from '@/lib/media/stellar';
import { FRAME_XTV_ORIGIN, frameXtvMessage, frameXtvSeek, frameXtvUrl } from '@/lib/media/frameXtv';
import { loadMovieTvSeekStep, MOVIE_TV_SEEK_STEPS, saveMovieTvSeekStep } from '@/lib/media/movieTvSeek';
import { movieTvSeekTarget } from '@/lib/media/movieTvSeek';
import { BINGE_PLAYER_ORIGIN } from '@/lib/media/bingeSeek';
import { movieTvEpisodeStates, movieTvResume, playbackProgress, saveMovieTvProgress, toggleMovieTvWatched } from '@/lib/media/movieTvProgress';
import { PROGRESS_CHANGED } from '@/lib/media/progressEvents';
import { animeRecoveryDismissed, recordAnimePlayback, savedAnimeEpisode } from '@/lib/media/animeProgress';
import { useOptionalShelf } from '@/lib/store/shelfStore';
import { useRouter } from 'next/navigation';
import type { AnimeSeasonEntry, StoryItem, StoryRelation } from '@/types/story';
import { anilistId, aniXoUrl, bingeApiUrl, cineSrcUrl, embedUrl, justPlayUrl, megaPlayUrl, megaVidUrl, providerId, vidNestUrl, vixSrcUrl } from '@/lib/media/providers';
import { episodeKey, getEpisodeStates, markEpisodeInProgress, markEpisodeWatched, toggleEpisodeWatched, type EpisodeWatchMap } from '@/lib/media/watched';
import { notifyProgressChanged } from '@/lib/media/progressEvents';
import { loadPlayerPrefs, savePlayerPrefs } from '@/lib/media/playerPrefs';
import { useStreamingProviders } from '@/hooks/useStreamingSources';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { EpisodePicker, episodeTitle, isUpcomingEpisode } from './EpisodePicker';
import { EpisodeLayoutControl, EPISODE_LAYOUT_OPTIONS } from './EpisodeLayoutControl';
import { useWatchEpisodes, type EpisodeMetadata } from './useWatchEpisodes';
import { AnimePahe, type AnimePlaybackSnapshot } from './AnimePahe';
import { CineProPlayer } from './CineProPlayer';
import { AuthorizedMovieTvPlayer } from './AuthorizedMovieTvPlayer';
import { FrameXtvEmbed } from './FrameXtvEmbed';
import { useMovieTvScreening } from './useMovieTvScreening';
import { MovieTvScreeningOverlay } from './MovieTvScreeningOverlay';
import { EmbeddedEpisodeTrigger } from './MovieTvControlMenu';
import { LocalScreeningVideo, OtherWaysAccordion, ScreeningToggleSwitch } from './ScreeningControls';
import { tvSeasonOption } from './seasonOptions';
import { adjacentTvEpisode } from '@/lib/media/tvEpisodeNavigation';
import { seasonEntryLabel, seasonSelectOptions } from '@/lib/catalog/animeSeasons';

const SERVER_LABELS: Record<string, string> = {
  Episodes: 'Automatic',
  Yorozuya: 'Automatic',
  AniKoto: 'Yorozuya',
  Miruro: 'Shinpachi',
  NativeBinge: 'Sadaharu',
  NativeOnline: 'Okita',
  AuthorizedHls: 'Authorized HLS',
  BingeAPI: 'Sadaharu',
  Stellar: 'Stellar',
  FrameXTV: 'FrameXTV (external player)',
  VixSrc: 'Otae',
  CineSrc: 'Takasugi',
  VidSrc: 'Hijikata',
  VidLink: 'Katsura',
  MegaPlay: 'Gintoki',
  MegaVid: 'Kagura',
  AniXo: 'Okita',
  JustPlay: 'Elizabeth',
  CinePro: 'CinePro',
  AuthorizedMovieTv: 'Authorized HLS',
};

const NATIVE_SOURCES: Record<string, string> = {
  Episodes: 'auto',
  Yorozuya: 'auto',
  AniKoto: 'anikoto',
  Miruro: 'miruro',
  NativeBinge: 'binge',
  NativeOnline: 'online',
  AuthorizedHls: 'authorized-hls',
};
const HEALTH_IDS: Record<string, string> = {
  AniKoto: 'anime-hls',
  Miruro: 'miruro-hls',
  BingeAPI: 'bingebang',
  CinePro: 'cinepro',
};

const soloEpisodeLinks = [
  'https://www.crunchyroll.com/watch/G9DUEMW42/im-used-to-it',
  'https://www.crunchyroll.com/watch/GVWU07D71/if-i-had-one-more-chance',
  'https://www.crunchyroll.com/watch/GE00320671ARSA/its-like-a-game',
  'https://www.crunchyroll.com/watch/GMKUXP4G5/ive-gotta-get-stronger',
  'https://www.crunchyroll.com/watch/GMKUXP091/a-pretty-good-deal',
  'https://www.crunchyroll.com/watch/GVWU071XN/the-real-hunt-begins',
  'https://www.crunchyroll.com/watch/G9DUEMQPG/lets-see-how-far-i-can-go',
  'https://www.crunchyroll.com/watch/G31UX4992/this-is-frustrating',
  'https://www.crunchyroll.com/watch/GE00320677ARSA/youve-been-hiding-your-skills',
  'https://www.crunchyroll.com/watch/G9DUEMMKW/what-is-this-a-picnic',
  'https://www.crunchyroll.com/watch/GJWU20WE3/a-knight-who-defends-an-empty-throne',
  'https://www.crunchyroll.com/watch/G14U47P54/arise',
];

function saved(key: string, min = 1) {
  try {
    const value = localStorage.getItem(key);
    const n = Number(value);
    return value !== null && Number.isSafeInteger(n) && n >= min ? n : 0;
  } catch {
    return 0;
  }
}

function remember(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
    notifyProgressChanged();
  } catch {
    // Private session
  }
}

function savedSeason(key: string) {
  try {
    return localStorage.getItem(key) === '0' ? 0 : saved(key) || 1;
  } catch {
    return 1;
  }
}

function addressNumber(name: 'season' | 'episode', minimum: number) {
  if (typeof window === 'undefined') return null;
  const value = new URLSearchParams(window.location.search).get(name);
  if (value === null || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= minimum ? number : null;
}

function seasonLabel(season: number) {
  return season === 0 ? 'Specials' : `Season ${season}`;
}

export function StoryPlayer({
  story, onlineEnabled = false, authorizedEnabled = false, movieTvFeedEnabled = false, relations = [], animeSeasons = [], children, renderContinuation,
}: {
  story: StoryItem;
  onlineEnabled?: boolean;
  authorizedEnabled?: boolean;
  movieTvFeedEnabled?: boolean;
  relations?: StoryRelation[];
  animeSeasons?: AnimeSeasonEntry[];
  children?: React.ReactNode;
  renderContinuation?: (season: number, episode: number) => React.ReactNode;
}) {
  const router = useRouter();
  const shelf = useOptionalShelf();
  const shelfRef = useRef(shelf);
  shelfRef.current = shelf;
  const id = providerId(story);
  const aniId = anilistId(story);
  const type = story.mediaType;
  const anime = type === 'anime';
  const episodic = type === 'tv' || (anime && story.unitLabel !== 'min');
  const solo = anime && id === 52299;
  const isAnimeLike =
    anime || Boolean(aniId) || (story.genres ?? []).some((g) => /^anime$/i.test(g.trim())) ||
    (story.originalLanguage?.toLowerCase() === 'ja' && (story.genres ?? []).some((g) => /animation/i.test(g))) ||
    ['spirited-away-movie', 'a-silent-voice-movie', 'look-back-movie'].includes(story.id);
  const key = 'pokayori:play:' + story.id;
  const [season, setSeason] = useState(() => type === 'tv'
    ? (!isAnimeLike ? addressNumber('season', 0) : null) ?? savedSeason(key + ':season') : 1);
  const [episode, setEpisode] = useState(() => episodic
    ? Math.min((type === 'tv' && !isAnimeLike ? addressNumber('episode', 1) : null) ??
      (anime ? savedAnimeEpisode(story.id) : saved(key + ':episode') || 1),
      solo ? 12 : anime ? story.totalUnits || Infinity : Infinity)
    : 1);
  usePlaybackTitle(playbackTitle(story.title, type === 'tv' ? 'tv' : anime && episodic ? 'anime' : undefined,
    episodic ? episode : undefined, season));
const MOVIE_TV_RESTORABLE_SERVERS = new Set(['BingeAPI', 'Stellar', 'FrameXTV', 'VixSrc', 'CineSrc', 'VidSrc', 'VidLink', 'CinePro', 'AuthorizedMovieTv']);

function loadSavedProvider(mediaType: string, fallback: string, anime: boolean, isAnimeLike: boolean): string {
  if (anime || isAnimeLike) return 'Episodes';
  try {
    const raw = localStorage.getItem(`pokayori:provider:${mediaType}`);
    if (!raw) return fallback;
    return MOVIE_TV_RESTORABLE_SERVERS.has(raw) ? raw : fallback;
  } catch {
    return fallback;
  }
}

function saveProviderPref(mediaType: string, name: string, anime: boolean, isAnimeLike: boolean) {
  if (anime || isAnimeLike) return;
  try {
    if (!MOVIE_TV_RESTORABLE_SERVERS.has(name)) {
      return;
    }
    localStorage.setItem(`pokayori:provider:${mediaType}`, name);
  } catch {
    /* Private session */
  }
}

  const [server, setServer] = useState(() =>
    loadSavedProvider(type, anime || isAnimeLike ? 'Episodes' : 'BingeAPI', anime, isAnimeLike)
  );
  useEffect(() => {
    if (anime || isAnimeLike) {
      setServer('Episodes');
    }
  }, [key, anime, isAnimeLike]);
  const nativeSource = NATIVE_SOURCES[server];
  const position = `${key}:${season}:${episode}`;
  const movieTv = !isAnimeLike && (type === 'movie' || type === 'tv');
  const screening = useMovieTvScreening(movieTv, position);
  const { active: screeningActive, startLoading, loaded, tick, pause, resume: resumeScreening, canAutoAdvance } = screening;
  const sample = useRef<{ position: string; time: number; duration?: number; observedAt: number } | null>(null);
  const currentPosition = useRef(position);
  currentPosition.current = position;
  const currentSource = useRef(server);
  currentSource.current = server;
  const [liveSample, setLiveSample] = useState<typeof sample.current>(null);
  const lastPersisted = useRef<{ position: string; time: number } | null>(null);
  const [movieTvNextPlay, setMovieTvNextPlay] = useState(false);
  const resumeAt = useCallback((s: number, e: number) => movieTv && id && (type === 'movie' || type === 'tv')
    ? movieTvResume({ type, id, storyId: story.id, season: s, episode: e }) : saved(`${key}:${s}:${e}`),
  [movieTv, id, type, story.id, key]);
  const [start, setStart] = useState(() => resumeAt(season, episode));
  const [dub, setDub] = useState(false);
  const [nativeAudio, setNativeAudio] = useState<'sub' | 'dub'>('sub');
  const [snapshot, setSnapshot] = useState<AnimePlaybackSnapshot | null>(null);
  const [nativeTotal, setNativeTotal] = useState<number | null>(null);
  const [watchStates, setWatchStates] = useState<EpisodeWatchMap>(() => movieTv && (type === 'movie' || type === 'tv')
    ? movieTvEpisodeStates(story.id, type, id) : getEpisodeStates(story.id));
  const displayWatchStates = useMemo(() => {
    if (!movieTv || !liveSample || liveSample.position !== position || liveSample.time <= 0) return watchStates;
    const key = episodeKey(season, episode);
    const progress = playbackProgress(liveSample.time, liveSample.duration ?? watchStates[key]?.duration);
    return progress ? { ...watchStates, [key]: { ...progress,
      status: 'in_progress' as const } } : watchStates;
  }, [movieTv, liveSample, position, season, episode, watchStates]);
  useEffect(() => {
    if (!movieTv || (type !== 'movie' && type !== 'tv')) return;
    const sync = () => setWatchStates(movieTvEpisodeStates(story.id, type, id));
    window.addEventListener(PROGRESS_CHANGED, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PROGRESS_CHANGED, sync);
      window.removeEventListener('storage', sync);
    };
  }, [movieTv, type, story.id, id]);
  const [localMovieFile, setLocalMovieFile] = useState<File | null>(null);
  const [localFiles, setLocalFiles] = useState<Record<string, File>>({});
  const [localNotice, setLocalNotice] = useState('');
  const [dimLights, setDimLights] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [episodeLayout, setEpisodeLayout] = useState(() => loadPlayerPrefs().episodeLayout);
  const [desktop, setDesktop] = useState(false);
  const exitCinema = useRef<HTMLButtonElement>(null);
  const cinemaTrigger = useRef<HTMLButtonElement>(null);
  const [auto, setAuto] = useState(() => loadPlayerPrefs().autoNext);
  const [managedBingeEpisodes, setManagedBingeEpisodes] = useState(() => loadPlayerPrefs().bingebangManagedEpisodes);
  const [autoplay, setAutoplay] = useState(() => loadPlayerPrefs().autoplay);
  const [externalFrameXtv] = useState(() => loadPlayerPrefs().externalFrameXtv);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsMenu = useRef<HTMLDivElement>(null);
  const prefsButton = useRef<HTMLButtonElement>(null);
  const prefsId = useId();
  const frame = useRef<HTMLIFrameElement>(null);
  const lastIframeSaveRef = useRef(-1);
  const movieTvBingeDuration = useRef<number | null>(null);
  const nativeBingeIdentityUncertain = useRef(false);
  const nativeBingeNextDuration = useRef<number | null>(null);
  const bingeTime = useRef(0);
  const bingePlaying = useRef(false);
  const bingeFinished = useRef(false);
  const bingeSeekNearEnd = useRef(false);
  const nearEndSeek = useRef<{ time: number; at: number } | null>(null);
  const bingeRestore = useRef<{ time: number; sentAt: number } | null>(null);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState('');
  const [stellarReady, setStellarReady] = useState(false);
  const [stellarNextPlay, setStellarNextPlay] = useState(false);
  const stellarStarted = useRef('');
  const [frameXtvReady, setFrameXtvReady] = useState(false);
  const [frameXtvNextPlay, setFrameXtvNextPlay] = useState(false);
  const frameXtvInternalTarget = useRef<string | null>(null);
  const frameXtvRestore = useRef(0);
  const frameXtvStarted = useRef('');
  const [seekStep, setSeekStep] = useState(loadMovieTvSeekStep);
  const [hardSub, setHardSub] = useState(false);
  const [range, setRange] = useState<number | null>(null);
  const [browsedTvSeason, setBrowsedTvSeason] = useState<number | null>(null);
  const sidebarSeason = browsedTvSeason ?? season;
  const [bingeTheme] = useState<'midnight-lamp' | 'warm-sepia' | 'sunlit-paper'>(() => {
    const theme = typeof document === 'undefined' ? null : document.documentElement.getAttribute('data-theme');
    return theme === 'warm-sepia' || theme === 'sunlit-paper' ? theme : 'midnight-lamp';
  });

  const { providers } = useStreamingProviders(type === 'movie' || type === 'tv' ? type : 'anime');
  const tvMetadataCache = useRef(new Map<string, EpisodeMetadata>());
  const { seasons, episodeMetadata, metadataLoading } = useWatchEpisodes({
    anime, animeFormat: story.animeFormat, tvId: type === 'tv' ? id : null, aniId, malId: anime ? id : null, season,
    enabled: episodic && story.status !== 'upcoming',
    cache: movieTv && type === 'tv' ? tvMetadataCache.current : undefined,
  });
  const { episodeMetadata: browsedMetadata, metadataLoading: browsingLoading } = useWatchEpisodes({
    anime: false, tvId: movieTv && type === 'tv' ? id : null, aniId: null, malId: null,
    season: sidebarSeason, enabled: movieTv && type === 'tv' && sidebarSeason !== season,
    cache: tvMetadataCache.current,
  });
  const knownTotal = solo ? 12 : anime
    ? nativeTotal ?? story.totalUnits ?? episodeMetadata?.total
    : episodeMetadata?.total ?? seasons.find((item) => item.number === season)?.episodeCount;
  const fallbackTotal = type === 'tv' ? 12 : 24;
  const max = episodic ? knownTotal || Math.max(fallbackTotal, episode) : 1;
  const active = episodeMetadata?.episodes.find((item) => item.number === episode);
  const movieTvSeries = movieTv && type === 'tv';
  const nextTv = useMemo(() => movieTvSeries ? adjacentTvEpisode(1, { season, episode }, knownTotal ?? max, knownTotal ? seasons : []) : null,
    [movieTvSeries, season, episode, knownTotal, max, seasons]);
  const previousTv = useMemo(() => movieTvSeries ? adjacentTvEpisode(-1, { season, episode }, knownTotal, seasons) : null,
    [movieTvSeries, season, episode, knownTotal, seasons]);
  const canAdvance = episodic && (movieTvSeries ? Boolean(nextTv) : episode < max) &&
    !isUpcomingEpisode(episodeMetadata?.episodes.find((item) => item.number === episode + 1)?.airDate);
  const previousAvailable = episodic && (movieTvSeries ? Boolean(previousTv) : episode > 1) &&
    !isUpcomingEpisode(episodeMetadata?.episodes.find((item) => item.number === episode - 1)?.airDate);
  const upcoming = episodic && isUpcomingEpisode(active?.airDate);
  const local = episodic ? localFiles[episodeKey(season, episode)] : localMovieFile;
  const usesIframeEvents = server === 'BingeAPI' || server === 'VidLink' || server === 'Stellar' || server === 'FrameXTV';
  const isNative = Boolean(nativeSource && !local && !upcoming);

  const rangeSize = 60;
  const rangeStart = (range ?? Math.floor((episode - 1) / rangeSize)) * rangeSize + 1;
  const episodes = useMemo(() => {
    if (!episodic || (metadataLoading && type === 'tv' && (movieTvSeries || !knownTotal))) return [];
    const byNumber = new Map(episodeMetadata?.episodes.map((item) => [item.number, item]));
    return Array.from({ length: Math.max(0, Math.min(rangeSize, max - rangeStart + 1)) }, (_, index) => {
      const number = rangeStart + index;
      return byNumber.get(number) ?? { number, image: null, title: null, airDate: null };
    });
  }, [episodeMetadata, episodic, knownTotal, max, metadataLoading, movieTvSeries, rangeStart, type]);
  const browsingOtherSeason = movieTvSeries && sidebarSeason !== season;
  const sidebarMax = browsingOtherSeason
    ? browsedMetadata?.total ?? seasons.find(item => item.number === sidebarSeason)?.episodeCount ?? 0 : max;
  const sidebarRangeStart = browsingOtherSeason ? (range ?? 0) * rangeSize + 1 : rangeStart;
  const sidebarEpisodes = browsingOtherSeason
    ? (browsedMetadata?.episodes ?? []).filter(item => item.number >= sidebarRangeStart && item.number < sidebarRangeStart + rangeSize)
    : episodes;

  const notePlayback = useCallback((time: number, duration?: number) => {
    if (!movieTv || currentPosition.current !== position || currentSource.current !== server || !Number.isFinite(time) || time < 0) return;
    const next = { position, time: Math.floor(time), duration: duration ?? sample.current?.duration, observedAt: Date.now() };
    sample.current = next;
    setLiveSample(previous => previous?.position === position && previous.time === next.time && previous.duration === next.duration ? previous : next);
    resumeScreening();
    loaded();
    if (canAdvance) tick(time, sample.current.duration);
  }, [movieTv, loaded, position, server, canAdvance, tick, resumeScreening]);

  const select = useCallback((s: number, e: number) => {
    // All navigation paths share this lock, including an ended event racing a click.
    if (movieTv && (currentPosition.current !== position || (s === season && e === episode))) return;
    if (movieTv && id && (type === 'movie' || type === 'tv') && sample.current?.position === position && sample.current.time > 0) {
      const states = saveMovieTvProgress({ type, id, storyId: story.id, season, episode }, sample.current.time, sample.current.duration, false, sample.current.observedAt);
      if (states) setWatchStates(states);
    }
    sample.current = null;
    currentPosition.current = `${key}:${s}:${e}`;
    setLiveSample(null);
    lastPersisted.current = null;
    setMovieTvNextPlay(movieTv && screeningActive);
    if (screeningActive) startLoading();
    setStellarNextPlay(false);
    setFrameXtvNextPlay(false);
    if (!frameXtvInternalTarget.current) {
      setFrameXtvReady(false);
      frameXtvRestore.current = 0;
    }
    setSeason(s);
    setEpisode(e);
    setBrowsedTvSeason(null);
    setRange(null);
    setStart(resumeAt(s, e));
    setSnapshot(null);
    setNotice('');
    lastIframeSaveRef.current = -1;
    remember(key + ':season', s);
    remember(key + ':episode', e);
    remember(key + ':' + s + ':episode', e);
    if (movieTv && type === 'tv' && typeof window !== 'undefined') {
      const address = new URL(window.location.href);
      address.searchParams.set('season', String(s));
      address.searchParams.set('episode', String(e));
      window.history.replaceState(window.history.state, '', address);
    }
  }, [key, resumeAt, movieTv, id, type, story.id, season, episode, position, screeningActive, startLoading]);

  const selectNext = useCallback(() => {
    if (movieTvSeries) {
      if (nextTv) select(nextTv.season, nextTv.episode);
    } else select(season, episode + 1);
  }, [movieTvSeries, nextTv, select, season, episode]);

  const selectPrevious = useCallback(() => {
    if (movieTvSeries) {
      if (previousTv) select(previousTv.season, previousTv.episode);
    } else select(season, episode - 1);
  }, [movieTvSeries, previousTv, select, season, episode]);

  const recordMovieTv = useCallback((time: number, duration?: number, ended = false, force = false) => {
    if (!movieTv || currentPosition.current !== position || currentSource.current !== server || !id || (type !== 'movie' && type !== 'tv')) return;
    // Initial zero-time events can arrive before the saved position is restored.
    if (time === 0 && !force && !ended) return;
    const seek = nearEndSeek.current;
    if (!force && !ended && seek && time >= seek.time + 1 && Date.now() - seek.at >= 1000) {
      bingeSeekNearEnd.current = false;
      nearEndSeek.current = null;
    }
    if (force && duration && Number.isFinite(duration)) {
      const previous = sample.current?.position === position ? sample.current.time : 0;
      if (duration - time > 5) { bingeSeekNearEnd.current = false; nearEndSeek.current = null; }
      else if (time - previous > 5) { bingeSeekNearEnd.current = true; nearEndSeek.current = { time, at: Date.now() }; }
    }
    const last = lastPersisted.current;
    const shouldSave = ended || force || !last || last.position !== position || Math.abs(time - last.time) >= 5;
    const states = shouldSave ? saveMovieTvProgress({ type, id, storyId: story.id, season, episode }, time, duration, ended && !bingeSeekNearEnd.current) : null;
    if (shouldSave && states) lastPersisted.current = { position, time };
    if (ended && states?.[episodeKey(season, episode)]?.status === 'watched') {
      sample.current = null; setLiveSample(null); pause();
    }
    else if (ended) { notePlayback(time, duration); pause(); }
    else notePlayback(time, duration);
    if (states) setWatchStates(states);
    const currentShelf = shelfRef.current;
    const entry = currentShelf?.getEntry(story.id);
    if (ended && type === 'movie' && states?.[episodeKey(season, episode)]?.status === 'watched') currentShelf?.upsertFromStory(story, 'completed');
    else if (!ended && time > 0 && (!entry || entry.status === 'plan_to' || entry.status === 'completed')) {
      currentShelf?.upsertFromStory(story, 'in_progress');
    }
  }, [movieTv, id, type, story, season, episode, position, server, notePlayback, pause]);

  useEffect(() => {
    if (!movieTv || !id || (type !== 'movie' && type !== 'tv')) return;
    const flush = () => {
      const latest = sample.current;
      if (!latest || latest.position !== position || latest.time <= 0) return;
      saveMovieTvProgress({ type, id, storyId: story.id, season, episode }, latest.time, latest.duration, false, latest.observedAt);
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [movieTv, id, type, story.id, season, episode, position, server, reload]);

  useEffect(() => {
    if (!movieTv) return;
    sample.current = null;
    lastPersisted.current = null;
    setLiveSample(null);
  }, [movieTv, server, reload]);

  function toggleWatched(n: number) {
    if (movieTv && id && type === 'tv') setWatchStates(toggleMovieTvWatched({ type, id, storyId: story.id, season, episode: n }));
    else setWatchStates(toggleEpisodeWatched(story.id, season, n));
  }

  useEffect(() => {
    if (knownTotal && episode > knownTotal) select(season, 1);
  }, [episode, knownTotal, season, select]);

  useEffect(() => {
    if (!prefsOpen && !dimLights) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (prefsOpen) {
        setPrefsOpen(false);
        prefsButton.current?.focus();
      } else {
        setDimLights(false);
      }
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (prefsOpen && !prefsMenu.current?.contains(target) && !target.closest('[role="listbox"]')) setPrefsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [dimLights, prefsOpen]);

  const handleSelectServer = useCallback((name: string) => {
    setStellarNextPlay(false);
    setFrameXtvNextPlay(false);
    setMovieTvNextPlay(false);
    setFrameXtvReady(false);
    frameXtvInternalTarget.current = null;
    frameXtvRestore.current = 0;
    setServer(name);
    saveProviderPref(type, name, anime, isAnimeLike);
    setNotice('');
    setSnapshot(null);
    setStart(resumeAt(season, episode));
    lastIframeSaveRef.current = -1;
  }, [resumeAt, season, episode]);

  function changeSource(name: string) {
    if (local) clearLocal();
    if (name !== server) handleSelectServer(name);
  }

  const handleCineProFallback = useCallback(() => {
    setServer('BingeAPI');
    setNotice('CinePro could not load this title. Switched to Sadaharu.');
  }, []);

  function handleAutoChange(next: boolean) {
    setAuto(next);
    savePlayerPrefs({ autoNext: next });
  }

  function handleAutoplayChange(next: boolean) {
    if (server === 'Stellar') {
      setStart(saved(position));
      setStellarNextPlay(false);
    }
    setAutoplay(next);
    savePlayerPrefs({ autoplay: next });
  }

  function toggleCinema() {
    setPrefsOpen(false);
    setTheaterMode(current => !current);
  }

  useEffect(() => {
    const media = window.matchMedia?.("(min-width: 1024px)");
    if (!media) return;
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!theaterMode) return;
    const position = { x: window.scrollX, y: window.scrollY };
    const trigger = cinemaTrigger.current;
    document.body.classList.add("watch-cinema");
    exitCinema.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setTheaterMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("watch-cinema");
      window.scrollTo(position.x, position.y);
      trigger?.focus({ preventScroll: true });
    };
  }, [theaterMode]);

  function changeEpisodeLayout(value: "below" | "beside") {
    setEpisodeLayout(value);
    savePlayerPrefs({ episodeLayout: value });
  }

  const url =
    (id || aniId) && server === 'MegaPlay' ? megaPlayUrl(episode, dub, id, aniId)
    : aniId && server === 'AniXo' ? aniXoUrl(aniId, episode, dub)
    : id && server === 'MegaVid' ? megaVidUrl(id, episode, dub)
    : aniId && server === 'VidNest' ? vidNestUrl(aniId, episode, dub)
    : solo && server === 'BingeAPI' ? bingeApiUrl('tv', 127532, 1, episode, { theme: bingeTheme })
    : solo && server === 'VidSrc' ? embedUrl('tv', 127532, 1, episode, false, true, 0)
    : id && server === 'Stellar' && (type === 'movie' || type === 'tv')
      ? stellarUrl(type === 'movie' ? { type, id } : { type, id, season, episode }, { autoplay: autoplay || stellarNextPlay || movieTvNextPlay, startAt: start })
    : id && server === 'FrameXTV' && externalFrameXtv && !isAnimeLike && (type === 'movie' || type === 'tv')
      ? frameXtvUrl(type === 'movie' ? { type, id } : { type, id, season, episode },
        { autoplay: autoplay || frameXtvNextPlay || movieTvNextPlay, startAt: start, muted: loadPlayerPrefs().muted })
    : id && server === 'BingeAPI' ? bingeApiUrl(type, id, season, episode, {
      theme: bingeTheme, autoplay: movieTv && (autoplay || movieTvNextPlay),
      ...(!isAnimeLike && type === 'tv' && !managedBingeEpisodes ? { hideEpisodes: false, hideNext: false, autoNext: auto } : {}),
    })
    : id && server === 'VixSrc' ? vixSrcUrl(type, id, season, episode)
    : id && server === 'CineSrc' ? cineSrcUrl(type, id, season, episode)
    : id && server === 'JustPlay' ? justPlayUrl(id, episode, dub, hardSub)
    : id ? embedUrl(type, id, season, episode, dub, server === 'VidSrc', start) : '';

  const showsEmbed = !nativeSource && server !== 'CinePro' && server !== 'AuthorizedMovieTv' && !local && !upcoming && Boolean(url);
  const embedKey = url + reload;
  const screeningEmbed = movieTv && server === 'BingeAPI' && type === 'tv';
  const [loadedEmbed, setLoadedEmbed] = useState('');
  const [pendingEmbed, setPendingEmbed] = useState('');
  const [slowEmbed, setSlowEmbed] = useState('');
  useEffect(() => {
    if (!showsEmbed || server === 'FrameXTV') return;
    if (screeningEmbed) {
      startLoading();
      return () => loaded();
    }
    const pending = window.setTimeout(() => setPendingEmbed(embedKey), 250);
    const slow = window.setTimeout(() => setSlowEmbed(embedKey), 12000);
    return () => { window.clearTimeout(pending); window.clearTimeout(slow); };
  }, [showsEmbed, server, screeningEmbed, embedKey, startLoading, loaded]);
  const nativeScreening = movieTv && !local && !upcoming && (server === 'CinePro' || server === 'AuthorizedMovieTv');
  const openNativeEpisodes = () => screening.setEpisodesOpen(true);

  const stellarIdentity: StellarIdentity | null = useMemo(() => id && !isAnimeLike && (type === 'movie' || type === 'tv')
    ? type === 'movie' ? { type, id } : { type, id, season, episode }
    : null, [id, isAnimeLike, type, season, episode]);

  useEffect(() => {
    if (server !== 'FrameXTV' || !showsEmbed || frameXtvReady) return;
    const timer = window.setTimeout(() => setNotice('FrameXTV is not responding. Retry or choose another server.'), 15000);
    return () => window.clearTimeout(timer);
  }, [server, showsEmbed, frameXtvReady, position, reload]);

  useEffect(() => {
    if (server !== 'FrameXTV' || !frameXtvReady || !showsEmbed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || prefsOpen ||
        (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') ||
        (event.target !== document.body && event.target !== document.documentElement)) return;
      if (frameXtvSeek(frame.current?.contentWindow ?? null, event.key === 'ArrowLeft' ? -seekStep : seekStep)) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [server, frameXtvReady, showsEmbed, seekStep, prefsOpen]);

  useEffect(() => {
    if (!movieTv || server !== 'BingeAPI' || !showsEmbed) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || prefsOpen ||
        (target !== document.body && target !== document.documentElement && target !== screening.container.current) ||
        (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
      const duration = movieTvBingeDuration.current;
      if (!duration) return;
      const time = movieTvSeekTarget(bingeTime.current, duration, event.key === 'ArrowLeft' ? -seekStep : seekStep);
      if (time === null || !frame.current?.contentWindow) return;
      event.preventDefault();
      frame.current.contentWindow.postMessage({ source: 'bingeapi_player_command', command: 'seek', value: time }, BINGE_PLAYER_ORIGIN);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [movieTv, server, showsEmbed, seekStep, prefsOpen, screening.container]);

  useEffect(() => {
    if (server !== 'Stellar') return;
    setStellarReady(false);
  }, [server, url, reload]);

  useEffect(() => {
    if (server !== 'Stellar' || !showsEmbed || stellarReady) return;
    const timer = window.setTimeout(() => setNotice('Stellar is not responding. Retry or choose another server.'), 15000);
    return () => window.clearTimeout(timer);
  }, [server, showsEmbed, stellarReady, url, reload]);

  useEffect(() => {
    if (!episodic || !showsEmbed || movieTv) return;
    setWatchStates(markEpisodeInProgress(story.id, season, episode));
  }, [episode, episodic, movieTv, season, showsEmbed, story.id]);

  useEffect(() => {
    movieTvBingeDuration.current = null;
    nativeBingeIdentityUncertain.current = false;
    nativeBingeNextDuration.current = null;
    bingeTime.current = 0;
    bingePlaying.current = false;
    bingeFinished.current = false;
    bingeSeekNearEnd.current = false;
    nearEndSeek.current = null;
    bingeRestore.current = movieTv && server === 'BingeAPI' && start > 0 ? { time: start, sentAt: 0 } : null;
  }, [position, server, reload, movieTv, start]);

  useEffect(() => {
    if (!usesIframeEvents || !showsEmbed) return;
    function receive(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      if (movieTv && (currentPosition.current !== position || currentSource.current !== server)) return;
      if (server === 'FrameXTV') {
        if (!stellarIdentity) return;
        const message = frameXtvMessage(event, frame.current?.contentWindow ?? null, stellarIdentity);
        if (!message) return;
        if (message.kind === 'ready') {
          setFrameXtvReady(true);
          setNotice(current => current.startsWith('FrameXTV ') ? '' : current);
          return;
        }
        if (message.kind === 'episodechange') {
          if (message.season !== season || message.episode !== episode) {
            frameXtvInternalTarget.current = `${id}:${message.season}:${message.episode}`;
            frameXtvRestore.current = resumeAt(message.season, message.episode);
            select(message.season, message.episode);
          }
          return;
        }
        if (message.kind === 'ended') {
          recordMovieTv(message.time ?? message.duration ?? 0, message.duration, true);
          if (auto && canAdvance && canAutoAdvance()) {
            selectNext();
            setFrameXtvNextPlay(true);
          }
          return;
        }
        if (frameXtvRestore.current > 0 && (message.kind === 'play' || message.kind === 'progress')) {
          frame.current?.contentWindow?.postMessage({ action: 'seek', time: frameXtvRestore.current }, FRAME_XTV_ORIGIN);
          frameXtvRestore.current = 0;
          return;
        }
        if (message.time === undefined) return;
        const sec = Math.floor(message.time);
        if (movieTv) {
          if (message.kind === 'pause' || message.kind === 'progress' || lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
            lastIframeSaveRef.current = sec;
            recordMovieTv(sec, message.duration);
          }
          if (message.kind === 'pause') pause();
          return;
        }
        if (sec > 0 && frameXtvStarted.current !== position) {
          frameXtvStarted.current = position;
          const currentShelf = shelfRef.current;
          const entry = currentShelf?.getEntry(story.id);
          if (!entry || entry.status === 'plan_to') currentShelf?.upsertFromStory(story, 'in_progress');
        }
        if (message.kind === 'pause' || lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
          lastIframeSaveRef.current = sec;
          remember(position, sec);
          if (episodic && message.duration) setWatchStates(markEpisodeInProgress(story.id, season, episode, Math.min(1, sec / message.duration)));
        }
        return;
      }
      if (server === 'Stellar') {
        if (!stellarIdentity) return;
        const message = stellarMessage(event, frame.current?.contentWindow ?? null, stellarIdentity);
        if (!message) return;
        if (message.kind === 'ready') {
          frame.current?.contentWindow?.postMessage({ type: 'STELLAR_EMBED_INIT' }, STELLAR_ORIGIN);
          setStellarReady(true);
          setNotice(current => current.startsWith('Stellar ') ? '' : current);
          return;
        }
        if (message.name === 'ended') {
          recordMovieTv(message.time, message.duration, true);
          if (auto && canAdvance && canAutoAdvance()) {
            selectNext();
            setStellarNextPlay(true);
          }
          return;
        }
        const sec = Math.floor(message.time);
        if (movieTv) {
          if (message.name === 'seeked' || message.name === 'pause' || lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
            lastIframeSaveRef.current = sec;
            recordMovieTv(sec, message.duration);
          }
          if (message.name === 'pause') pause();
          return;
        }
        if (sec > 0 && stellarStarted.current !== position) {
          stellarStarted.current = position;
          const currentShelf = shelfRef.current;
          const entry = currentShelf?.getEntry(story.id);
          if (!entry || entry.status === 'plan_to') currentShelf?.upsertFromStory(story, 'in_progress');
        }
        if (message.name === 'seeked' || lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
          lastIframeSaveRef.current = sec;
          remember(position, sec);
          if (episodic && message.duration) {
            setWatchStates(markEpisodeInProgress(story.id, season, episode, Math.min(1, sec / message.duration)));
          }
        }
        return;
      }
      const binge = server === 'BingeAPI';
      if (binge ? !isBingePlayerMessage(event, frame.current?.contentWindow ?? null)
        : event.origin !== 'https://vidlink.pro' || event.data?.type !== 'PLAYER_EVENT') return;
      const data = binge ? event.data : event.data.data;
      const movieTvBinge = binge && !isAnimeLike && (type === 'movie' || type === 'tv');
      // Native episode changes do not include a reliable episode identity.
      const nativeBingeTv = movieTvBinge && type === 'tv' && !managedBingeEpisodes;
      if (nativeBingeTv) {
        const duration = movieTvBingeDuration.current;
        // Native navigation can happen at any point, including before the
        // credits. Wait for a duration change and a restart before selecting.
        const nearEnd = Boolean(duration && bingeTime.current > 0 && duration - bingeTime.current <= 15);
        if (data?.event === 'seek' || data?.event === 'serverchange') nativeBingeNextDuration.current = null;
        if (duration && bingeTime.current > 2 && data?.event === 'duration' &&
          Number.isFinite(data.info) && data.info > 0 && (nearEnd || Math.abs(data.info - duration) > 2)) {
          nativeBingeNextDuration.current = data.info;
        }
        if (nativeBingeNextDuration.current && data?.event === 'time' && typeof data.info === 'number' &&
          data.info >= 0 && data.info <= 5 && canAdvance) {
          selectNext();
          setMovieTvNextPlay(true);
          return;
        }
        if ((data?.event === 'duration' && duration && Number.isFinite(data.info) && Math.abs(data.info - duration) > 2) ||
          (data?.event === 'time' && typeof data.info === 'number' && bingeTime.current > 10 && data.info < bingeTime.current - 10)) {
          nativeBingeIdentityUncertain.current = true;
        }
        if (nativeBingeIdentityUncertain.current && data?.event !== 'error') return;
      }
      if (movieTvBinge && data?.event === 'play') { bingePlaying.current = true; bingeFinished.current = false; }
      if (movieTvBinge && data?.event === 'seek') bingeFinished.current = false;
      if (movieTvBinge && bingeFinished.current && data?.event === 'time') return;
      if (movieTvBinge && (data?.event === 'pause' || data?.event === 'ended')) bingePlaying.current = false;
      if (movieTvBinge && data?.event === 'seek' && typeof data.info === 'number' && movieTvBingeDuration.current) {
        bingeSeekNearEnd.current = movieTvBingeDuration.current - data.info <= 5;
        nearEndSeek.current = bingeSeekNearEnd.current ? { time: data.info, at: Date.now() } : null;
      }
      if (movieTvBinge && data?.event === 'duration' && Number.isFinite(data.info) && data.info > 0) {
        movieTvBingeDuration.current = data.info;
        if (bingeTime.current > 0) recordMovieTv(bingeTime.current, data.info);
      }
      if (movieTvBinge && (data?.event === 'time' || data?.event === 'seek' || data?.event === 'play')) {
        const pending = bingeRestore.current;
        if (pending) {
          if (!pending.sentAt) {
            frame.current?.contentWindow?.postMessage({ source: 'bingeapi_player_command', command: 'seek', value: pending.time }, 'https://bingeapi.st');
            pending.sentAt = Date.now();
            return;
          }
          if (data.event === 'play' || (typeof data.info === 'number' && Math.abs(data.info - pending.time) > 2 && Date.now() - pending.sentAt < 3000)) return;
          bingeRestore.current = null;
        }
      }
      if (data?.event === 'ended') {
        if (movieTvBinge) bingeFinished.current = true;
        if (movieTvBinge) recordMovieTv(bingeTime.current, movieTvBingeDuration.current ?? undefined, true);
        else if (movieTv && !binge) recordMovieTv(Number.isFinite(data?.currentTime) ? data.currentTime : 0, data?.duration, true);
        else {
          remember(position, 0);
          if (episodic) setWatchStates(markEpisodeWatched(story.id, season, episode));
        }
        if (nativeBingeTv) nativeBingeIdentityUncertain.current = true;
        if (auto && canAdvance && (!movieTv || canAutoAdvance())) {
          if (movieTv) selectNext();
          else select(season, episode + 1);
          if (movieTv) setMovieTvNextPlay(true);
        }
      } else if (binge && data?.event === 'error') {
        if (movieTv) loaded();
        setNotice('Sadaharu could not load this title. Try reloading or choosing another source.');
      } else {
        if (movieTvBinge && data?.event === 'pause') {
          if (bingeTime.current > 0) recordMovieTv(bingeTime.current, movieTvBingeDuration.current ?? undefined, false, true);
          pause();
          return;
        }
        const seek = movieTvBinge && data?.event === 'seek';
        const time = binge ? (data?.event === 'time' || seek ? data.info : null) : data?.currentTime;
        if (typeof time !== 'number' || !Number.isFinite(time) || time < 0) return;
        const sec = Math.floor(time);
        // A one-second initialization tick is not evidence of TV playback.
        if (movieTvBinge && type === 'tv' && !seek && !bingePlaying.current && sec <= 1) return;
        if (movieTv && !binge) {
          if (data?.event === 'pause' || data?.event === 'seeked' || lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
            lastIframeSaveRef.current = sec;
            recordMovieTv(sec, data?.duration);
          }
          return;
        }
        if (movieTvBinge) {
          bingeTime.current = sec;
          notePlayback(sec, movieTvBingeDuration.current ?? undefined);
          if (seek || lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
            lastIframeSaveRef.current = sec;
            recordMovieTv(sec, movieTvBingeDuration.current ?? undefined, false, seek);
          }
          return;
        }
        if (seek || lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
          lastIframeSaveRef.current = sec;
          remember(position, sec);
          if (movieTvBinge && episodic && movieTvBingeDuration.current) {
            setWatchStates(markEpisodeInProgress(story.id, season, episode, Math.min(1, sec / movieTvBingeDuration.current)));
          }
        }
        if (episodic && !binge && Number.isFinite(data.duration) && data.duration > 0) {
          setWatchStates(markEpisodeInProgress(story.id, season, episode, time / data.duration));
        }
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [auto, canAdvance, canAutoAdvance, episode, episodic, id, isAnimeLike, key, loaded, managedBingeEpisodes, movieTv, notePlayback, pause, position, recordMovieTv, resumeAt, season, select, selectNext, server, showsEmbed, story,
    stellarIdentity, type, usesIframeEvents]);

  function clearLocal() {
    if (!episodic) {
      setLocalMovieFile(null);
      return;
    }
    setLocalFiles((current) => {
      const next = { ...current };
      delete next[episodeKey(season, episode)];
      return next;
    });
  }

  function loadLocalFolder(files: FileList) {
    const videos = Array.from(files).filter((file) => /\.(mp4|m4v|webm|mov|mkv)$/i.test(file.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const entries: Record<string, File> = {};
    const numbers: number[] = [];
    videos.forEach((video, index) => {
      const match = video.name.match(/(?:s\d+e|episode[ ._-]*|ep[ ._-]*|^| - )0*(\d{1,4})(?!\d)/i);
      const number = match ? Number(match[1]) : index + 1;
      const fileKey = episodeKey(season, number);
      if (number >= 1 && (!knownTotal || number <= knownTotal) && !entries[fileKey]) {
        entries[fileKey] = video;
        numbers.push(number);
      }
    });
    if (!numbers.length) {
      setLocalNotice('No matching video files found in that folder.');
      return;
    }
    setLocalFiles((current) => ({ ...current, ...entries }));
    if (!entries[episodeKey(season, episode)]) select(season, Math.min(...numbers));
    setLocalNotice('Files stay on this device. Reopen them to resume after refreshing.');
  }

  const nativeAutomatic = anime ? 'Episodes' : 'Yorozuya';
  const nativeServers = [nativeAutomatic, 'AniKoto', 'Miruro', 'NativeBinge', ...(onlineEnabled ? ['NativeOnline'] : []), ...(authorizedEnabled && anime ? ['AuthorizedHls'] : [])];
  const serverList = anime
    ? [...nativeServers, ...(id || aniId ? ['MegaPlay'] : []), ...(aniId ? ['AniXo'] : []),
      ...(id ? ['MegaVid'] : []), ...(solo ? ['BingeAPI', 'VidSrc'] : [])]
    : [...(isAnimeLike ? nativeServers : []), ...(id ? ['BingeAPI', ...(!isAnimeLike && (type === 'movie' || type === 'tv') ? ['Stellar', ...(externalFrameXtv ? ['FrameXTV'] : [])] : []), 'VixSrc', 'CineSrc', 'VidSrc', 'VidLink', 'CinePro',
      ...(movieTvFeedEnabled && !isAnimeLike && (type === 'movie' || type === 'tv') ? ['AuthorizedMovieTv'] : [])] : [])];
  const sourceOptions = serverList.map((name) => {
    const provider = providers.find((item) => item.id === HEALTH_IDS[name]);
    const disabled = (name === 'CinePro' && !provider) || Boolean(provider &&
      (!provider.enabled || provider.health.status === 'unavailable'));
    const degraded = provider?.health.status === 'degraded';
    const separateEmbed = (anime && name === 'BingeAPI') || (isAnimeLike && !anime && name === 'BingeAPI') ||
      (onlineEnabled && name === 'AniXo');
    const label = SERVER_LABELS[name] + (separateEmbed ? ' (external player)' : '');
    return { value: name, label: disabled ? `${label} (unavailable)` : degraded ? `${label} (may be unreliable)` : label, disabled };
  });
  const resolvedSourceValue = isNative && snapshot
    ? serverList.find((name) => NATIVE_SOURCES[name] !== 'auto' && NATIVE_SOURCES[name] === snapshot.sourceKey) ??
      serverList.find((name) => NATIVE_SOURCES[name] !== 'auto' && SERVER_LABELS[name] === snapshot.providerLabel) ??
      server
    : server;
  const hasEmbedAudio = showsEmbed && anime && !['VidSrc', 'BingeAPI'].includes(server) && !(server === 'JustPlay' && hardSub);
  const hasNativeAudio = isNative && snapshot?.hasSub && snapshot.hasDub;
  const watchKey = episodeKey(season, episode);
  const watched = watchStates[watchKey]?.status === 'watched';

  const animeRelations = anime
    ? relations.filter((item) => ['PREQUEL', 'PARENT', 'SEQUEL', 'SIDE_STORY', 'SPIN_OFF'].includes(item.relationType) &&
      ['anime', 'movie', 'tv'].includes(item.mediaType) && item.id !== story.id)
    : [];
  const nextSeason = animeRelations.find((item) => item.relationType === 'SEQUEL');
  const currentAnimeSeason = animeSeasons.find((entry) => entry.id === story.id);
  const currentSeasonLabel = anime ? currentAnimeSeason ? seasonEntryLabel(currentAnimeSeason) : 'Series' : seasonLabel(season);
  const seasonOptions = type === 'tv'
    ? seasons.map((item) => tvSeasonOption(item.number, item.name))
    : seasonSelectOptions(animeSeasons);
  const seasonValue = anime ? story.id : String(sidebarSeason);
  const seasonControl = seasonOptions.length > 1 ? (
    <div className="season-select-wrap">
    <Select menuClassName="watch-select-menu" aria-label="Season" aria-describedby={`${prefsId}-season-tooltip`} size="sm" variant="ghost" value={seasonValue}
      className="pk-touch-target season-select-trigger" options={seasonOptions} menuWidth={340} searchable={false}
      triggerLabel={browsingOtherSeason ? seasonLabel(sidebarSeason) : currentSeasonLabel}
      onValueChange={(value) => {
        if (value === seasonValue) return;
        if (anime) router.push(`/story/${value}?open=1`);
        else if (movieTvSeries) {
          const nextSeasonNumber = Number(value);
          setBrowsedTvSeason(nextSeasonNumber === season ? null : nextSeasonNumber);
          setRange(null);
        } else {
          const nextSeasonNumber = Number(value);
          remember(key + ':' + season + ':episode', episode);
          select(nextSeasonNumber, saved(key + ':' + nextSeasonNumber + ':episode') || 1);
        }
      }} />
    <span id={`${prefsId}-season-tooltip`} role="tooltip" className="season-select-tooltip">
      {browsingOtherSeason ? seasonLabel(sidebarSeason) : currentSeasonLabel}
    </span>
    </div>
  ) : null;
  const officialLink = solo ? soloEpisodeLinks[episode - 1] : `https://www.crunchyroll.com/search?q=${encodeURIComponent(story.title)}`;
  const externalLinks = anime ? [
    ...story.externalLinks,
    ...(officialLink && !story.externalLinks.some((link) => link.url === officialLink) ? [{
      kind: 'watch' as const,
      url: officialLink,
      label: solo ? `Watch episode ${episode} on Crunchyroll` : `Find ${story.title} on Crunchyroll`,
    }] : []),
    ...(solo && episode === 1 ? [{
      kind: 'watch' as const, url: 'https://www.iq.com/play/solo-leveling-episode-1-h2skj75s88?lang=en_us',
      label: 'Watch on iQIYI',
    }] : []),
  ] : story.externalLinks;
  const activeTitle = episodeTitle(active?.title, episode);
  const titleUnavailable = story.status === 'upcoming';
  const canPlayLocal = anime || Boolean(id && (type === 'movie' || type === 'tv'));

  return (
    <div className="space-y-8 sm:space-y-10">
      {dimLights && (
        <div aria-hidden="true" onClick={() => setDimLights(false)}
          className="fixed inset-0 z-[60] bg-[var(--scrim)]" />
      )}
      <div className={`watch-layout mx-auto w-full space-y-3 ${episodeLayout === "beside" && episodic ? "watch-with-sidebar" : ""}`}>
        <div data-cinema-stage={theaterMode ? "true" : undefined} className={theaterMode ? "watch-cinema-stage" : "watch-stage"}>
          {theaterMode && <button ref={exitCinema} type="button" onClick={toggleCinema} className="watch-exit-cinema pk-touch-target">Exit cinema</button>}
          <div ref={movieTv ? screening.container : undefined}
            data-screening-fullscreen={screeningActive ? 'true' : undefined}
            data-screening-fallback={screening.fallback ? 'true' : undefined}
            onPointerEnter={movieTv && server === 'BingeAPI' ? screening.reveal : undefined}
            onPointerMove={screeningActive || (movieTv && server === 'BingeAPI') ? screening.reveal : undefined}
            onPointerDown={screeningActive || (movieTv && server === 'BingeAPI') ? screening.reveal : undefined}
            onFocusCapture={screeningActive || (movieTv && server === 'BingeAPI') ? screening.reveal : undefined}
            className={`watch-player-frame relative w-full ${movieTv ? 'movie-tv-screening' : ''} ${dimLights ? "z-[70]" : ""}`}>
          {titleUnavailable || upcoming ? (
            <div role="status" className="grid aspect-video w-full place-content-center rounded-xl bg-surface p-5 text-center">
              <p className="font-display text-xl font-semibold">{titleUnavailable ? 'Coming soon' : `Episode ${episode} is upcoming`}</p>
              {titleUnavailable && story.releaseDate && <p className="mt-1 text-sm text-muted">{story.releaseDate}</p>}
            </div>
          ) : local ? (
            <LocalScreeningVideo key={position + local.name + local.lastModified} file={local} onClear={clearLocal}
              resumeSeconds={movieTv ? start : undefined}
              onPlaybackProgress={movieTv ? recordMovieTv : undefined}
              onPlaybackComplete={movieTv ? (time, duration) => recordMovieTv(time, duration, true) : undefined}
              onNext={episodic ? () => {
                if (!movieTv) setWatchStates(markEpisodeWatched(story.id, season, episode));
                if (movieTv && (!auto || !canAutoAdvance())) return;
                if (canAdvance && movieTv && nextTv && localFiles[episodeKey(nextTv.season, nextTv.episode)]) selectNext();
                else if (!movieTv && canAdvance && localFiles[episodeKey(season, episode + 1)]) select(season, episode + 1);
              } : undefined} />
          ) : isNative ? (
            <AnimePahe key={position} onlineEnabled={onlineEnabled} authorizedEnabled={authorizedEnabled} preferredSource={nativeSource}
              preferredAudio={nativeAudio} autoNext={auto} onAutoNextChange={handleAutoChange} autoplay={autoplay}
              sourceOptions={sourceOptions}
              activeSourceValue={resolvedSourceValue}
              activeSourceLabel={snapshot?.providerLabel ?? SERVER_LABELS[server]}
              onSourceChange={changeSource}
              onAudioChange={setNativeAudio}
              hideInlineSettings onPlaybackSnapshot={setSnapshot}
              theaterMode={theaterMode} onToggleTheater={toggleCinema}
              story={story} episode={episode}
              onNext={canAdvance ? () => select(season, episode + 1) : undefined}
              onUseServer={handleSelectServer} onTotalEpisodes={anime && episodic ? setNativeTotal : undefined}
              onProgress={episodic ? (fraction, seconds, duration, observedAt) => {
                if (!anime) {
                  setWatchStates(markEpisodeInProgress(story.id, season, episode, fraction));
                  return;
                }
                const states = recordAnimePlayback(story, season, episode, seconds, duration, observedAt);
                if (!states) return;
                setWatchStates(states);
                const currentShelf = shelfRef.current;
                if (!currentShelf?.mounted || animeRecoveryDismissed(story.id)) return;
                const entry = currentShelf.getEntry(story.id);
                if (!entry || entry.status === 'plan_to' || entry.status === 'completed') {
                  currentShelf.upsertFromStory(story, 'in_progress', { silent: true });
                }
              } : undefined}
              onComplete={episodic ? () => setWatchStates(markEpisodeWatched(story.id, season, episode)) : undefined} />
          ) : server === 'CinePro' && id ? (
            <CineProPlayer hideEpisodeBar movieTvSeeking={!isAnimeLike && (type === 'movie' || type === 'tv')} story={story} tmdbId={id} season={season}
              screeningFullscreen={screeningActive}
              resumeAt={movieTv && start > 0 ? start : undefined}
              onPlaybackReady={movieTv ? loaded : undefined}
              onPlaybackPause={movieTv ? pause : undefined}
              onToggleFullscreen={movieTv ? () => void screening.toggle() : undefined}
              onOpenEpisodes={movieTv && episodic ? () => void openNativeEpisodes() : undefined}
              autoplayOnMount={movieTv && movieTvNextPlay}
              onPlaybackEnded={movieTv ? () => {
                if (auto && canAdvance && canAutoAdvance()) { selectNext(); setMovieTvNextPlay(true); }
              } : undefined}
              onPlaybackProgress={movieTv ? (time, duration, force) => recordMovieTv(time, duration, false, force) : undefined}
              onPlaybackComplete={movieTv ? (time, duration) => recordMovieTv(time, duration, true) : undefined}
              episode={episode} maxEpisode={max} onSelect={select} onSwitchServer={handleCineProFallback} />
          ) : server === 'AuthorizedMovieTv' && movieTvFeedEnabled && !isAnimeLike && id && (type === 'movie' || type === 'tv') ? (
            <AuthorizedMovieTvPlayer key={position} story={story}
              screeningFullscreen={screeningActive}
              identity={type === 'movie' ? { type, id } : { type, id, season, episode }}
              resumeKey={position} autoNext={auto}
              resumeAt={start}
              onPlaybackReady={loaded}
              onPlaybackPause={pause}
              onToggleFullscreen={() => void screening.toggle()}
              onOpenEpisodes={episodic ? () => void openNativeEpisodes() : undefined}
              autoplayOnMount={movieTvNextPlay}
              onPlaybackProgress={(time, duration, force) => recordMovieTv(time, duration, false, force)}
              onPlaybackComplete={(time, duration) => recordMovieTv(time, duration, true)}
              onEnded={() => {
                if (canAdvance && canAutoAdvance()) { selectNext(); setMovieTvNextPlay(true); }
              }}
              onFallback={() => handleSelectServer('BingeAPI')} />
          ) : showsEmbed && server === 'FrameXTV' ? (
            <FrameXtvEmbed url={url} identityKey={`${id}:${season}:${episode}`} reload={reload}
              internalTarget={frameXtvInternalTarget} frame={frame} title={story.title} onLoad={loaded} />
          ) : showsEmbed ? (
            <iframe key={url + reload} ref={frame} title={story.title} src={url}
              referrerPolicy={server === 'Stellar' ? 'strict-origin-when-cross-origin' : 'strict-origin'}
              onLoad={(event) => {
                if (event.currentTarget !== frame.current || currentPosition.current !== position || currentSource.current !== server) return;
                setLoadedEmbed(embedKey);
                if (movieTv) loaded();
                if (server === 'Stellar') frame.current?.contentWindow?.postMessage({ type: 'STELLAR_EMBED_INIT' }, STELLAR_ORIGIN);
              }}
              onError={(event) => {
                if (event.currentTarget !== frame.current) return;
                setPendingEmbed(embedKey);
                setSlowEmbed(embedKey);
              }}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              className="block aspect-video w-full rounded-xl bg-black" />
          ) : (
            <div role="status" className="grid aspect-video w-full place-content-center rounded-xl bg-surface p-5 text-center">
              <p className="font-display text-xl font-semibold">No player available</p>
              {externalLinks.length > 0 && <p className="mt-1 text-sm text-muted">Check the other ways to watch below.</p>}
            </div>
          )}
          {showsEmbed && !screeningEmbed && server !== 'FrameXTV' && pendingEmbed === embedKey && loadedEmbed !== embedKey && (
            <div role="status" className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-xl bg-surface text-sm text-muted">
              {slowEmbed === embedKey ? 'Player is taking longer than expected.' : (
                <div aria-label="Loading player" className="pk-shimmer absolute inset-0 rounded-xl bg-surface" />
              )}
              {slowEmbed === embedKey && <button type="button" className="pointer-events-auto rounded-md border border-border px-3 py-1 text-ink"
                onClick={() => setReload(n => n + 1)}>Retry</button>}
            </div>
          )}
          {movieTv && server === 'BingeAPI' && type === 'tv' && showsEmbed && !titleUnavailable && <>
            {managedBingeEpisodes && <EmbeddedEpisodeTrigger visible={screening.visible || screening.episodesOpen} onReveal={screening.reveal}
              onOpen={() => screening.setEpisodesOpen(true)} />}
            {screeningActive && <button type="button" className="movie-tv-embedded-exit" aria-label="Exit fullscreen"
              onClick={() => void screening.toggle()}><Minimize size={20} aria-hidden="true" /></button>}
          </>}
          {movieTv && (nativeScreening || (server === 'BingeAPI' && type === 'tv')) && <MovieTvScreeningOverlay screening={screening} episodic={episodic}
            episodes={episodeMetadata?.episodes.length ? episodeMetadata.episodes : episodes}
            season={season} seasons={seasons.length ? seasons : [{ number: season, name: seasonLabel(season) }]}
            tvId={type === 'tv' ? id : null} episode={episode} watchStates={displayWatchStates}
            canAdvance={canAdvance} auto={auto} error={notice || undefined}
            onNext={() => { screening.closeEpisodes(); selectNext(); }}
            onSelect={(s, n) => { if (s !== season || n !== episode) select(s, n); }}
            onRetry={() => { setNotice(''); startLoading(); setReload(n => n + 1); }} />}
          </div>
        </div>

        <div className={`watch-title flex flex-wrap items-end justify-between gap-x-5 gap-y-3 pt-3`}>
          <div className="min-w-0 flex-1 basis-48">
            <h1 className="break-words font-display text-[clamp(1.65rem,3.5vw,2.25rem)] font-semibold leading-[1.08] tracking-tight text-ink">{story.title}</h1>
            {episodic && !titleUnavailable && (
              <p aria-live="polite" className={`mt-1 text-sm ${dimLights ? 'text-ink' : 'text-muted'}`}>
                {currentSeasonLabel.split(/\s+[—–]\s+/)[0]} · Episode {episode}{activeTitle ? ` · ${activeTitle}` : ''}
              </p>
            )}
          </div>
          {episodic && !titleUnavailable && (
            <div className="flex shrink-0 gap-2">
              <Button variant="ghost" size="sm" className="pk-touch-target" aria-label="Previous episode"
                disabled={!previousAvailable} onClick={selectPrevious}>
                <SkipBack size={15} aria-hidden="true" /> Previous
              </Button>
              <Button variant="secondary" size="sm" className="pk-touch-target" disabled={!canAdvance}
                onClick={selectNext}>
                Next episode <SkipForward size={15} aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>

        {!titleUnavailable && (sourceOptions.length > 0 || local) && (() => {
          const showToolbarSourceControls = !isNative || Boolean(snapshot?.embedded) || Boolean(local);
          return (
          <div ref={prefsMenu} className={`watch-toolbar relative flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 py-2 ${dimLights ? 'z-[70]' : ''}`}>
            {showToolbarSourceControls && (
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
              {sourceOptions.length > 0 && (
                <Select menuClassName="watch-select-menu" aria-label="Source" size="sm" variant="ghost" value={local ? 'local' : resolvedSourceValue}
                  className="pk-touch-target max-w-full"
                  triggerLabel={local ? 'Local file' : isNative
                    ? snapshot
                      ? [snapshot.providerLabel, snapshot.activeOptionLabel].filter(Boolean).join(' · ')
                      : server === 'Episodes' ? 'Resolving source…' : SERVER_LABELS[server]
                    : SERVER_LABELS[server]}
                  options={local ? [{ value: 'local', label: 'Local file', disabled: true }, ...sourceOptions] : sourceOptions}
                  onValueChange={changeSource} />
              )}
              {(hasNativeAudio || hasEmbedAudio) && (
                <Select menuClassName="watch-select-menu" aria-label="Audio" size="sm" variant="ghost" className="pk-touch-target"
                  value={isNative ? snapshot?.audio ?? nativeAudio : dub ? 'dub' : 'sub'}
                  options={[{ value: 'sub', label: 'Sub' }, { value: 'dub', label: 'Dub' }]}
                  onValueChange={(value) => {
                    if (isNative) {
                      setNativeAudio(value);
                      const index = snapshot?.options.findIndex((option) => /dub/i.test(option.label) === (value === 'dub')) ?? -1;
                      if (index >= 0) snapshot?.selectOption(index);
                    } else setDub(value === 'dub');
                  }} />
              )}
              {episodic && !upcoming && ((isNative && !snapshot?.embedded) || (showsEmbed && usesIframeEvents)) && (
                <ScreeningToggleSwitch checked={auto} onChange={handleAutoChange} label="Auto next" />
              )}
            </div>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {movieTv && server === 'BingeAPI' && type === 'tv' && <button type="button" className="pk-touch-target inline-flex items-center gap-1.5 rounded-lg px-2 text-xs text-muted hover:text-ink" onClick={() => void screening.toggle()}><Maximize size={15} /> Fullscreen</button>}
              <Button variant="ghost" size="sm" className="pk-touch-target" aria-pressed={dimLights}
                onClick={() => setDimLights(!dimLights)}>
                <Lamp size={15} aria-hidden="true" /> Dim lights
              </Button>
              <button ref={cinemaTrigger} type="button" className="pk-touch-target inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2 text-xs text-muted hover:bg-elevated hover:text-ink" aria-pressed={theaterMode} onClick={toggleCinema}>
                <Monitor size={15} aria-hidden="true" /> Cinema
              </button>
              <button ref={prefsButton} type="button" aria-label="Playback preferences"
                aria-expanded={prefsOpen} aria-controls={prefsOpen ? prefsId : undefined} onClick={() => setPrefsOpen(!prefsOpen)}
                className="pk-touch-target inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2 text-xs text-muted hover:bg-elevated hover:text-ink">
                <Settings2 size={15} aria-hidden="true" /> Settings
              </button>
            </div>
            {prefsOpen && (
              <div id={prefsId} role="group" aria-label="Playback preferences"
                className="absolute right-0 top-full z-40 mt-2 max-h-[min(65dvh,32rem)] w-64 max-w-full space-y-2 overflow-y-auto rounded-xl border border-border bg-surface p-3 text-xs shadow-cozy-lg">
                {episodic && (episodeLayout !== 'beside' || !desktop) && <div className="space-y-1">
                  <p className="font-medium text-ink">Episode layout</p>
                  <Select menuClassName="watch-select-menu" aria-label="Episode layout" size="sm" value={episodeLayout} onValueChange={changeEpisodeLayout}
                    options={EPISODE_LAYOUT_OPTIONS} />
                  <p className="text-muted lg:hidden">The sidebar is available on larger screens.</p>
                </div>}
                {((isNative && !snapshot?.embedded) || server === 'Stellar' || server === 'FrameXTV') && <ScreeningToggleSwitch checked={autoplay} onChange={handleAutoplayChange} label="Autoplay" />}
                {(server === 'FrameXTV' || (movieTv && server === 'BingeAPI')) &&
                  <details className="space-y-2 border-t border-border pt-2">
                  <summary className="cursor-pointer font-medium text-ink">Advanced settings</summary>
                  {movieTv && type === 'tv' && server === 'BingeAPI' && <div className="space-y-1">
                    <p className="font-medium text-ink">Episode controls</p>
                    <Select<'managed' | 'native'> menuClassName="watch-select-menu" aria-label="Episode controls" size="sm"
                      value={managedBingeEpisodes ? 'managed' : 'native'}
                      options={[{ value: 'managed', label: 'Pokayori' }, { value: 'native', label: 'BingeBang' }]}
                      onValueChange={value => {
                        const managed = value === 'managed';
                        setManagedBingeEpisodes(managed);
                        savePlayerPrefs({ bingebangNativeEpisodes: !managed, bingebangManagedEpisodes: managed });
                      }} />
                    <p className="text-muted">Pokayori controls keep episode identity available for shelf progress. BingeBang controls may not report episode changes.</p>
                  </div>}
                  {(server === 'FrameXTV' || (movieTv && server === 'BingeAPI')) && <div className="space-y-1">
                  <p className="font-medium text-ink">Seek interval</p>
                  <Select menuClassName="watch-select-menu" aria-label="Seek interval" size="sm" value={String(seekStep)}
                    options={MOVIE_TV_SEEK_STEPS.map(step => ({ value: String(step), label: `${step} seconds` }))}
                    onValueChange={value => {
                      const step = MOVIE_TV_SEEK_STEPS.find(item => item === Number(value));
                      if (step) { setSeekStep(step); saveMovieTvSeekStep(step); }
                    }} />
                  <p className="text-muted">Arrow keys seek when the page has focus.</p>
                  </div>}
                </details>}
                {isNative && snapshot?.retry && (
                  <Button variant="ghost" size="sm" className="pk-touch-target" onClick={snapshot.retry}>
                    <RotateCw size={13} aria-hidden="true" /> Retry sources
                  </Button>
                )}
                {episodic && !upcoming && (
                  <Button variant="ghost" size="sm" className="pk-touch-target" onClick={() => toggleWatched(episode)}>
                    {watched ? 'Unmark as watched' : 'Mark as watched'}
                  </Button>
                )}
                {showsEmbed && (
                  <div className="space-y-2">
                    {server === 'JustPlay' && (
                      <ScreeningToggleSwitch checked={hardSub} onChange={setHardSub} label="Use Pahe subtitles" />
                    )}
                    <div className="flex flex-wrap items-center gap-x-3">
                      <Button variant="ghost" size="sm" className="pk-touch-target" onClick={() => {
                        if (server === 'FrameXTV') { setFrameXtvReady(false); frameXtvRestore.current = 0; }
                        setReload((n) => n + 1);
                      }}>
                        <RotateCw size={13} aria-hidden="true" /> Reload player
                      </Button>
                      {(url.startsWith("https://") || url.startsWith("http://")) && <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1.5 text-accent hover:underline">
                        Open in new tab <ExternalLink size={13} aria-hidden="true" />
                      </a>}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })()}
        {notice && <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{notice}</span>
          {((server === 'Stellar' && notice.startsWith('Stellar ')) || (server === 'FrameXTV' && notice.startsWith('FrameXTV '))) && <Button size="sm" variant="secondary"
            onClick={() => { setNotice(''); setFrameXtvReady(false); setReload(n => n + 1); }}>Retry {SERVER_LABELS[server]}</Button>}
        </div>}

        {episodic && !titleUnavailable && (
          <div className="watch-episodes pt-3 sm:pt-5">
            <EpisodePicker detailedProgress={movieTv && type === 'tv'} sidebar={episodeLayout === "beside" && desktop} episodes={sidebarEpisodes} episode={browsingOtherSeason ? 0 : episode} season={sidebarSeason} seasonControl={seasonControl}
              layoutControl={<EpisodeLayoutControl value={episodeLayout} showLabel={episodeLayout !== 'beside' || !desktop}
                onChange={value => {
                  changeEpisodeLayout(value);
                  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.sidebar-layout-trigger')?.focus({ preventScroll: true }));
                }} />}
              watchStates={movieTv ? displayWatchStates : watchStates} onSelect={(n) => { if (browsingOtherSeason || n !== episode) select(sidebarSeason, n); }}
              onToggleWatched={n => {
                if (browsingOtherSeason && id) setWatchStates(toggleMovieTvWatched({ type: 'tv', id, storyId: story.id, season: sidebarSeason, episode: n }));
                else toggleWatched(n);
              }}>
              {(browsingOtherSeason ? browsingLoading : metadataLoading) && type === 'tv' && !sidebarEpisodes.length && <p role="status" className="text-sm text-muted">Loading episodes…</p>}
              {!metadataLoading && !knownTotal && episodes.length > 0 && (
                <p className="text-xs text-muted">Episode information is unavailable. Availability varies by source.</p>
              )}
              {sidebarMax > rangeSize && (
                <Select menuClassName="watch-select-menu" aria-label="Episode range" size="sm" variant="ghost" value={String(Math.floor((sidebarRangeStart - 1) / rangeSize))}
                  className="pk-touch-target" onValueChange={(value) => setRange(Number(value))}
                  options={Array.from({ length: Math.ceil(sidebarMax / rangeSize) }, (_, i) => ({
                    value: String(i), label: `Episodes ${i * rangeSize + 1}–${Math.min(sidebarMax, (i + 1) * rangeSize)}`,
                  }))} />
              )}
              {episode >= max && nextSeason && (
                <a href={`/story/${nextSeason.id}?open=1`} className="inline-block text-sm text-accent hover:underline">Watch {nextSeason.title}</a>
              )}
            </EpisodePicker>
          </div>
        )}

        <div className="watch-reading-info">
          {children}
          {renderContinuation && <div className="watch-source-slot">{renderContinuation(anime ? currentAnimeSeason?.season ?? 0 : season, episode)}</div>}
        </div>
        <OtherWaysAccordion externalLinks={externalLinks} localNotice={localNotice}
          onLocalFile={canPlayLocal && !titleUnavailable ? (file) => {
            setSnapshot(null);
            setLocalNotice('');
            if (episodic) setLocalFiles((current) => ({ ...current, [watchKey]: file }));
            else setLocalMovieFile(file);
          } : undefined}
          onLocalFolder={canPlayLocal && episodic && !titleUnavailable ? loadLocalFolder : undefined} />
      </div>
    </div>
  );
}
