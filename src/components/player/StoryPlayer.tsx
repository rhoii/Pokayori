'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ExternalLink, Lamp, Maximize, Monitor, RotateCcw, RotateCw, Settings2, SkipBack, SkipForward } from 'lucide-react';
import { BINGE_PLAYER_ORIGIN, bingeSeekTarget, isBingePlayerMessage } from '@/lib/media/bingeSeek';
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
import { useWatchEpisodes } from './useWatchEpisodes';
import { AnimePahe, type AnimePlaybackSnapshot } from './AnimePahe';
import { CineProPlayer } from './CineProPlayer';
import { LocalScreeningVideo, OtherWaysAccordion, ScreeningToggleSwitch } from './ScreeningControls';
import { tvSeasonOption } from './seasonOptions';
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
  VixSrc: 'Otae',
  CineSrc: 'Takasugi',
  VidSrc: 'Hijikata',
  VidLink: 'Katsura',
  MegaPlay: 'Gintoki',
  MegaVid: 'Kagura',
  AniXo: 'Okita',
  JustPlay: 'Elizabeth',
  CinePro: 'CinePro',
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

function seasonLabel(season: number) {
  return season === 0 ? 'Specials' : `Season ${season}`;
}

export function StoryPlayer({
  story, onlineEnabled = false, authorizedEnabled = false, relations = [], animeSeasons = [], children, renderContinuation,
}: {
  story: StoryItem;
  onlineEnabled?: boolean;
  authorizedEnabled?: boolean;
  relations?: StoryRelation[];
  animeSeasons?: AnimeSeasonEntry[];
  children?: React.ReactNode;
  renderContinuation?: (season: number, episode: number) => React.ReactNode;
}) {
  const router = useRouter();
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
  const [season, setSeason] = useState(() => type === 'tv' ? savedSeason(key + ':season') : 1);
  const [episode, setEpisode] = useState(() => episodic
    ? Math.min(saved(key + ':episode') || 1, solo ? 12 : anime ? story.totalUnits || Infinity : Infinity)
    : 1);
  const [server, setServer] = useState(anime ? 'Episodes' : isAnimeLike ? 'Yorozuya' : 'BingeAPI');
  const nativeSource = NATIVE_SOURCES[server];
  const position = `${key}:${season}:${episode}`;
  const [start, setStart] = useState(() => saved(position));
  const [dub, setDub] = useState(false);
  const [nativeAudio, setNativeAudio] = useState<'sub' | 'dub'>('sub');
  const [snapshot, setSnapshot] = useState<AnimePlaybackSnapshot | null>(null);
  const [nativeTotal, setNativeTotal] = useState<number | null>(null);
  const [watchStates, setWatchStates] = useState<EpisodeWatchMap>(() => getEpisodeStates(story.id));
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
  const [autoplay, setAutoplay] = useState(() => loadPlayerPrefs().autoplay);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsMenu = useRef<HTMLDivElement>(null);
  const prefsButton = useRef<HTMLButtonElement>(null);
  const prefsId = useId();
  const frame = useRef<HTMLIFrameElement>(null);
  const bingeFrame = useRef<HTMLDivElement>(null);
  const [bingeFeedback, setBingeFeedback] = useState<{ label: string; id: number } | null>(null);
  const lastIframeSaveRef = useRef(-1);
  const bingeTiming = useRef<{ time: number | null; duration: number | null }>({ time: null, duration: null });
  const [bingeReadyKey, setBingeReadyKey] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState('');
  const [hardSub, setHardSub] = useState(false);
  const [range, setRange] = useState<number | null>(null);
  const [bingeTheme] = useState<'midnight-lamp' | 'warm-sepia' | 'sunlit-paper'>(() => {
    const theme = typeof document === 'undefined' ? null : document.documentElement.getAttribute('data-theme');
    return theme === 'warm-sepia' || theme === 'sunlit-paper' ? theme : 'midnight-lamp';
  });

  const { providers } = useStreamingProviders(type === 'movie' || type === 'tv' ? type : 'anime');
  const { seasons, episodeMetadata, metadataLoading } = useWatchEpisodes({
    anime, animeFormat: story.animeFormat, tvId: type === 'tv' ? id : null, aniId, malId: anime ? id : null, season,
    enabled: episodic && story.status !== 'upcoming',
  });
  const knownTotal = solo ? 12 : anime
    ? nativeTotal ?? story.totalUnits ?? episodeMetadata?.total
    : episodeMetadata?.total ?? seasons.find((item) => item.number === season)?.episodeCount;
  const fallbackTotal = type === 'tv' ? 12 : 24;
  const max = episodic ? knownTotal || Math.max(fallbackTotal, episode) : 1;
  const active = episodeMetadata?.episodes.find((item) => item.number === episode);
  const canAdvance = episodic && episode < max &&
    !isUpcomingEpisode(episodeMetadata?.episodes.find((item) => item.number === episode + 1)?.airDate);
  const previousAvailable = episodic && episode > 1 &&
    !isUpcomingEpisode(episodeMetadata?.episodes.find((item) => item.number === episode - 1)?.airDate);
  const upcoming = episodic && isUpcomingEpisode(active?.airDate);
  const local = episodic ? localFiles[episodeKey(season, episode)] : localMovieFile;
  const usesIframeEvents = server === 'BingeAPI' || server === 'VidLink';
  const isNative = Boolean(nativeSource && !local && !upcoming);

  const rangeSize = 60;
  const rangeStart = (range ?? Math.floor((episode - 1) / rangeSize)) * rangeSize + 1;
  const episodes = useMemo(() => {
    if (!episodic || (metadataLoading && type === 'tv' && !knownTotal)) return [];
    const byNumber = new Map(episodeMetadata?.episodes.map((item) => [item.number, item]));
    return Array.from({ length: Math.max(0, Math.min(rangeSize, max - rangeStart + 1)) }, (_, index) => {
      const number = rangeStart + index;
      return byNumber.get(number) ?? { number, image: null, title: null, airDate: null };
    });
  }, [episodeMetadata, episodic, knownTotal, max, metadataLoading, rangeStart, type]);

  const select = useCallback((s: number, e: number) => {
    setSeason(s);
    setEpisode(e);
    setRange(null);
    setStart(saved(`${key}:${s}:${e}`));
    setSnapshot(null);
    setNotice('');
    lastIframeSaveRef.current = -1;
    remember(key + ':season', s);
    remember(key + ':episode', e);
    remember(key + ':' + s + ':episode', e);
  }, [key]);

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
    setServer(name);
    setNotice('');
    setSnapshot(null);
    setStart(saved(position));
    lastIframeSaveRef.current = -1;
  }, [position]);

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
    : id && server === 'BingeAPI' ? bingeApiUrl(type, id, season, episode, { theme: bingeTheme })
    : id && server === 'VixSrc' ? vixSrcUrl(type, id, season, episode)
    : id && server === 'CineSrc' ? cineSrcUrl(type, id, season, episode)
    : id && server === 'JustPlay' ? justPlayUrl(id, episode, dub, hardSub)
    : id ? embedUrl(type, id, season, episode, dub, server === 'VidSrc', start) : '';

  const showsEmbed = !nativeSource && server !== 'CinePro' && !local && !upcoming && Boolean(url);

  useEffect(() => {
    if (!episodic || !showsEmbed) return;
    setWatchStates(markEpisodeInProgress(story.id, season, episode));
  }, [episode, episodic, season, showsEmbed, story.id]);

  useEffect(() => {
    bingeTiming.current = { time: null, duration: null };
    setBingeReadyKey(null);
  }, [url, reload, server]);

  useEffect(() => {
    if (!usesIframeEvents || !showsEmbed) return;
    function receive(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      const binge = server === 'BingeAPI';
      if (binge ? !isBingePlayerMessage(event, frame.current?.contentWindow ?? null)
        : event.origin !== 'https://vidlink.pro' || event.data?.type !== 'PLAYER_EVENT') return;
      const data = binge ? event.data : event.data.data;
      if (binge && data) {
        if (data.event === 'duration' && typeof data.info === 'number' && Number.isFinite(data.info) && data.info > 0) {
          bingeTiming.current.duration = data.info;
        }
        if (data.event === 'time' && typeof data.info === 'number' && Number.isFinite(data.info) && data.info >= 0) {
          bingeTiming.current.time = data.info;
        }
        if (bingeTiming.current.time !== null && bingeTiming.current.duration !== null) setBingeReadyKey(url + reload);
      }
      if (data?.event === 'ended') {
        remember(position, 0);
        if (episodic) setWatchStates(markEpisodeWatched(story.id, season, episode));
        if (auto && canAdvance) select(season, episode + 1);
      } else if (binge && data?.event === 'error') {
        setNotice('Sadaharu could not load this title. Try reloading or choosing another source.');
      } else {
        const time = binge ? (data?.event === 'time' ? data.info : null) : data?.currentTime;
        if (!Number.isFinite(time) || time < 0) return;
        const sec = Math.floor(time);
        if (lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
          lastIframeSaveRef.current = sec;
          remember(position, sec);
        }
        if (episodic && !binge && Number.isFinite(data.duration) && data.duration > 0) {
          setWatchStates(markEpisodeInProgress(story.id, season, episode, time / data.duration));
        }
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [auto, canAdvance, episode, episodic, position, season, select, server, showsEmbed, story.id, usesIframeEvents, url, reload]);

  const seekBinge = useCallback((delta: number) => {
    const timing = bingeTiming.current;
    const player = frame.current?.contentWindow;
    if (server !== 'BingeAPI' || !showsEmbed || !player || timing.time === null || timing.duration === null) return;
    const target = bingeSeekTarget(timing.time, timing.duration, delta);
    if (target === null) return;
    player.postMessage({ source: 'bingeapi_player_command', command: 'seek', value: target }, BINGE_PLAYER_ORIGIN);
    timing.time = target;
    setBingeFeedback({ label: delta < 0 ? '−5s' : '+5s', id: Date.now() });
  }, [server, showsEmbed]);

  useEffect(() => {
    if (!bingeFeedback) return;
    const timer = window.setTimeout(() => setBingeFeedback(null), 650);
    return () => window.clearTimeout(timer);
  }, [bingeFeedback]);

  useEffect(() => {
    setBingeFeedback(null);
  }, [url, reload, server]);

  useEffect(() => {
    if (server !== 'BingeAPI' || !showsEmbed || bingeReadyKey !== url + reload) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (target !== document.body && target !== document.documentElement &&
          !(target instanceof HTMLElement && target.closest('[data-binge-controls]'))) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      seekBinge(event.key === 'ArrowLeft' ? -5 : 5);
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [server, showsEmbed, bingeReadyKey, url, reload, seekBinge]);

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
    : [...(isAnimeLike ? nativeServers : []), ...(id ? ['BingeAPI', 'VixSrc', 'CineSrc', 'VidSrc', 'VidLink', 'CinePro'] : [])];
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
  const seasonValue = anime ? story.id : String(season);
  const seasonControl = seasonOptions.length > 1 ? (
    <Select menuClassName="watch-select-menu" aria-label="Season" size="sm" variant="ghost" value={seasonValue}
      className="pk-touch-target" options={seasonOptions} menuWidth={340} searchable={false}
      triggerLabel={currentSeasonLabel}
      onValueChange={(value) => {
        if (value === seasonValue) return;
        if (anime) router.push(`/story/${value}?open=1`);
        else {
          const nextSeasonNumber = Number(value);
          remember(key + ':' + season + ':episode', episode);
          select(nextSeasonNumber, saved(key + ':' + nextSeasonNumber + ':episode') || 1);
        }
      }} />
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
      <div className={`watch-layout mx-auto w-full space-y-3 ${episodeLayout === "beside" && episodic ? "watch-with-sidebar" : ""} ${theaterMode
        ? 'max-w-[min(84rem,max(44rem,calc((100svh-5.5rem)*16/9)))]'
        : 'max-w-[min(76rem,max(38rem,calc((100svh-10rem)*16/9)))]'}`}>
        <div data-cinema-stage={theaterMode ? "true" : undefined} className={theaterMode ? "watch-cinema-stage" : "watch-stage"}>
          {theaterMode && <button ref={exitCinema} type="button" onClick={toggleCinema} className="watch-exit-cinema pk-touch-target">Exit cinema</button>}
          <div className={`watch-player-frame relative w-full ${dimLights ? "z-[70]" : ""}`}>
          {titleUnavailable || upcoming ? (
            <div role="status" className="grid aspect-video w-full place-content-center rounded-xl bg-surface p-5 text-center">
              <p className="font-display text-xl font-semibold">{titleUnavailable ? 'Coming soon' : `Episode ${episode} is upcoming`}</p>
              {titleUnavailable && story.releaseDate && <p className="mt-1 text-sm text-muted">{story.releaseDate}</p>}
            </div>
          ) : local ? (
            <LocalScreeningVideo key={position + local.name + local.lastModified} file={local} onClear={clearLocal}
              onNext={episodic ? () => {
                setWatchStates(markEpisodeWatched(story.id, season, episode));
                if (canAdvance && localFiles[episodeKey(season, episode + 1)]) select(season, episode + 1);
              } : undefined} />
          ) : isNative ? (
            <AnimePahe key={position} onlineEnabled={onlineEnabled} authorizedEnabled={authorizedEnabled} preferredSource={nativeSource}
              preferredAudio={nativeAudio} autoNext={auto} autoplay={autoplay}
              hideInlineSettings onPlaybackSnapshot={setSnapshot}
              theaterMode={theaterMode} onToggleTheater={toggleCinema}
              story={story} episode={episode}
              onNext={canAdvance ? () => select(season, episode + 1) : undefined}
              onUseServer={handleSelectServer} onTotalEpisodes={anime && episodic ? setNativeTotal : undefined}
              onProgress={episodic ? (fraction) => setWatchStates(markEpisodeInProgress(story.id, season, episode, fraction)) : undefined}
              onComplete={episodic ? () => setWatchStates(markEpisodeWatched(story.id, season, episode)) : undefined} />
          ) : server === 'CinePro' && id ? (
            <CineProPlayer hideEpisodeBar story={story} tmdbId={id} season={season}
              episode={episode} maxEpisode={max} onSelect={select} onSwitchServer={handleCineProFallback} />
          ) : showsEmbed && server === 'BingeAPI' ? (
            <div ref={bingeFrame} className="binge-player-frame relative overflow-hidden rounded-xl bg-black fullscreen:flex fullscreen:flex-col fullscreen:items-center fullscreen:justify-center fullscreen:rounded-none">
              <div className="binge-player-picture relative w-full">
                <iframe key={url + reload} ref={frame} title={story.title} src={url} referrerPolicy="strict-origin"
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen
                  className="block aspect-video w-full bg-black" />
                {bingeFeedback && <div key={bingeFeedback.id} aria-hidden="true"
                  className="pointer-events-none absolute inset-0 grid place-items-center">
                  <span className="rounded-full bg-black/75 px-4 py-2 text-sm font-semibold text-white">{bingeFeedback.label}</span>
                </div>}
              </div>
              <div data-binge-controls role="group" aria-label="Seek controls"
                className="binge-player-controls flex w-full items-center gap-2 border-t border-white/10 bg-zinc-950 px-3 py-1 text-white">
                <button type="button" aria-label="Rewind 5 seconds" disabled={bingeReadyKey !== url + reload}
                  className="flex min-h-10 items-center gap-1 rounded px-2 text-sm hover:bg-white/10 focus-visible:outline focus-visible:outline-2 disabled:opacity-40"
                  onClick={() => seekBinge(-5)}><RotateCcw size={17} aria-hidden="true" /> 5s</button>
                <button type="button" aria-label="Forward 5 seconds" disabled={bingeReadyKey !== url + reload}
                  className="flex min-h-10 items-center gap-1 rounded px-2 text-sm hover:bg-white/10 focus-visible:outline focus-visible:outline-2 disabled:opacity-40"
                  onClick={() => seekBinge(5)}><RotateCw size={17} aria-hidden="true" /> 5s</button>
                <button type="button" aria-label="Toggle fullscreen" className="ml-auto grid min-h-10 min-w-10 place-items-center rounded hover:bg-white/10 focus-visible:outline focus-visible:outline-2"
                  onClick={() => {
                    if (document.fullscreenElement === bingeFrame.current) void document.exitFullscreen().catch(() => {});
                    else if (bingeFrame.current?.requestFullscreen) void bingeFrame.current.requestFullscreen().catch(() => {});
                  }}><Maximize size={17} aria-hidden="true" /></button>
              </div>
            </div>
          ) : showsEmbed ? (
            <iframe key={url + reload} ref={frame} title={story.title} src={url} referrerPolicy="strict-origin"
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen
              className="block aspect-video w-full rounded-xl bg-black" />
          ) : (
            <div role="status" className="grid aspect-video w-full place-content-center rounded-xl bg-surface p-5 text-center">
              <p className="font-display text-xl font-semibold">No player available</p>
              {externalLinks.length > 0 && <p className="mt-1 text-sm text-muted">Check the other ways to watch below.</p>}
            </div>
          )}
          </div>
        </div>

        <div className={`watch-title flex flex-wrap items-end justify-between gap-x-5 gap-y-3 pt-3`}>
          <div className="min-w-0 flex-1 basis-48">
            <h1 className="break-words font-display text-[clamp(1.65rem,3.5vw,2.25rem)] font-semibold leading-[1.08] tracking-tight text-ink">{story.title}</h1>
            {episodic && !titleUnavailable && (
              <p aria-live="polite" className={`mt-1 text-sm ${dimLights ? 'text-ink' : 'text-muted'}`}>
                {currentSeasonLabel} · Episode {episode}{activeTitle ? ` · ${activeTitle}` : ''}
              </p>
            )}
          </div>
          {episodic && !titleUnavailable && (
            <div className="flex shrink-0 gap-1">
              <Button variant="ghost" size="sm" className="pk-touch-target" aria-label="Previous episode"
                disabled={!previousAvailable} onClick={() => select(season, episode - 1)}>
                <SkipBack size={15} aria-hidden="true" /> Previous
              </Button>
              <Button variant="secondary" size="sm" className="pk-touch-target" disabled={!canAdvance}
                onClick={() => select(season, episode + 1)}>
                Next episode <SkipForward size={15} aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>

        {!titleUnavailable && (sourceOptions.length > 0 || local) && (
          <div ref={prefsMenu} className={`watch-toolbar relative flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1 ${dimLights ? 'z-[70]' : ''}`}>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              {sourceOptions.length > 0 && (
                <Select menuClassName="watch-select-menu" aria-label="Source" size="sm" variant="ghost" value={local ? 'local' : server}
                  className="pk-touch-target max-w-full"
                  triggerLabel={local ? 'Local file' : isNative && snapshot ? snapshot.providerLabel : SERVER_LABELS[server]}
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
            <div className="ml-auto flex flex-wrap items-center gap-0.5">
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
                className="absolute right-0 top-full z-40 mt-2 w-64 max-w-full space-y-2 rounded-xl border border-border bg-surface p-3 text-xs shadow-cozy-lg">
                {episodic && <div className="space-y-1">
                  <p className="font-medium text-ink">Episode layout</p>
                  <Select menuClassName="watch-select-menu" aria-label="Episode layout" size="sm" value={episodeLayout} onValueChange={changeEpisodeLayout}
                    options={[{ value: "below", label: "Below player" }, { value: "beside", label: "Beside player" }]} />
                  <p className="text-muted lg:hidden">The sidebar is available on larger screens.</p>
                </div>}
                {isNative && !snapshot?.embedded && <ScreeningToggleSwitch checked={autoplay} onChange={handleAutoplayChange} label="Autoplay" />}
                {isNative && snapshot?.retry && (
                  <Button variant="ghost" size="sm" className="pk-touch-target" onClick={snapshot.retry}>
                    <RotateCw size={13} aria-hidden="true" /> Retry sources
                  </Button>
                )}
                {episodic && !upcoming && (
                  <Button variant="ghost" size="sm" className="pk-touch-target" onClick={() => setWatchStates(toggleEpisodeWatched(story.id, season, episode))}>
                    {watched ? 'Unmark as watched' : 'Mark as watched'}
                  </Button>
                )}
                {showsEmbed && (
                  <div className="space-y-2">
                    <p className="leading-relaxed text-muted">Use the player for its available quality and subtitle options.</p>
                    {server === 'JustPlay' && (
                      <ScreeningToggleSwitch checked={hardSub} onChange={setHardSub} label="Use Pahe subtitles" />
                    )}
                    <div className="flex flex-wrap items-center gap-x-3">
                      <Button variant="ghost" size="sm" className="pk-touch-target" onClick={() => setReload((n) => n + 1)}>
                        <RotateCw size={13} aria-hidden="true" /> Reload player
                      </Button>
                      <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1.5 text-accent hover:underline">
                        Open in new tab <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                )}
                {!isNative && !showsEmbed && (!episodic || upcoming) && (
                  <p className="text-muted">Playback settings are available inside the player when supported.</p>
                )}
              </div>
            )}
          </div>
        )}
        {notice && <p role="status" className="text-sm text-muted">{notice}</p>}

        {episodic && !titleUnavailable && (
          <div className="watch-episodes pt-3 sm:pt-5">
            <EpisodePicker sidebar={episodeLayout === "beside" && desktop} episodes={episodes} episode={episode} season={season} seasonControl={seasonControl}
              watchStates={watchStates} onSelect={(n) => { if (n !== episode) select(season, n); }}
              onToggleWatched={(n) => setWatchStates(toggleEpisodeWatched(story.id, season, n))}>
              {metadataLoading && type === 'tv' && !episodes.length && <p role="status" className="text-sm text-muted">Loading episodes…</p>}
              {!metadataLoading && !knownTotal && episodes.length > 0 && (
                <p className="text-xs text-muted">Episode information is unavailable. Availability varies by source.</p>
              )}
              {max > rangeSize && (
                <Select menuClassName="watch-select-menu" aria-label="Episode range" size="sm" variant="ghost" value={String(Math.floor((rangeStart - 1) / rangeSize))}
                  className="pk-touch-target" onValueChange={(value) => setRange(Number(value))}
                  options={Array.from({ length: Math.ceil(max / rangeSize) }, (_, i) => ({
                    value: String(i), label: `Episodes ${i * rangeSize + 1}–${Math.min(max, (i + 1) * rangeSize)}`,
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
