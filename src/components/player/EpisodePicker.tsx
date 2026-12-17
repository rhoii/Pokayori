import React,{useState,useEffect,useRef} from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  ExternalLink,
  FileVideo,
  FolderOpen,
  Grid3X3,
  Lamp,
  LayoutGrid,
  List as ListIcon,
  Monitor,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Tv,
} from 'lucide-react';

import type {StoryItem, StoryRelation} from '@/types/story';
import {anilistId, providerId} from '@/lib/media/providers';
import {episodeKey, type EpisodeWatchMap} from '@/lib/media/watched';
import {loadPlayerPrefs, savePlayerPrefs} from '@/lib/media/playerPrefs';
import {AnimePahe, type AnimePlaybackSnapshot} from './AnimePahe';

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group inline-flex min-h-8 items-center gap-2 text-xs text-muted transition-colors hover:text-ink"
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors duration-150 ${
          checked ? 'bg-accent' : 'bg-elevated ring-1 ring-inset ring-border'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform duration-150 ${
            checked ? 'translate-x-[15px] bg-accent-ink' : 'translate-x-[2px] bg-ink opacity-80'
          }`}
        />
      </span>
      <span className={checked ? 'font-medium text-ink' : ''}>{label}</span>
    </button>
  );
}

interface EpisodeMeta {
  number: number;
  title: string | null;
  image: string | null;
  runtime: number | null;
  overview: string | null;
}

const episodes = [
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

function Video({file,onNext}:{file:File;onNext:()=>void}) {
  const [url,setUrl] = useState('');
  const [error,setError] = useState(false);
  const key = 'pokayori:video:'+file.name+':'+file.size;
  useEffect(()=>{
    const src=URL.createObjectURL(file);
    setUrl(src);
    setError(false);
    return ()=>URL.revokeObjectURL(src);
  },[file]);
  if (!url) return null;
  return <>
    <video className="aspect-video w-full rounded-xl bg-black" src={url} controls playsInline autoPlay
      onLoadedMetadata={e=>{
        try {
          const time=Number(localStorage.getItem(key));
          if(time>0 && time<e.currentTarget.duration) e.currentTarget.currentTime=time;
        } catch {}
      }}
      onTimeUpdate={e=>{
        try {localStorage.setItem(key,String(Math.floor(e.currentTarget.currentTime)));} catch {}
      }}
      onError={()=>setError(true)}
      onEnded={()=>{try {localStorage.removeItem(key);} catch {} onNext();}} />
    {error && <p role="alert">This browser could not play the file. Try an H.264 MP4.</p>}
    <p className="break-all text-xs text-muted">{file.name}</p>
  </>;
}

export function EpisodePicker({
  story,
  solo,
  episode,
  select,
  preferredSource='auto',
  onSelectSource,
  showAlternatePlayers=false,
  onToggleAlternatePlayers,
  alternatePlayersSlot,
  onlineEnabled=false,
  onUseServer,
  watchStates,
  onProgress,
  onComplete,
  onToggleWatched,
  relations=[],
}:{
  preferredSource?:string;
  onSelectSource?:(source:'Episodes'|'Miruro')=>void;
  showAlternatePlayers?:boolean;
  onToggleAlternatePlayers?:()=>void;
  alternatePlayersSlot?:React.ReactNode;
  onlineEnabled?:boolean;
  story:StoryItem;
  solo:boolean;
  episode:number;
  select:(n:number)=>void;
  onUseServer?:(server:string)=>void;
  watchStates?:EpisodeWatchMap;
  onProgress?:(n:number,fraction:number)=>void;
  onComplete?:(n:number)=>void;
  onToggleWatched?:(n:number)=>void;
  relations?:StoryRelation[];
}) {
  const [knownTotal,setKnownTotal]=useState<number|null>(null);
  const [episodeMetaMap,setEpisodeMetaMap]=useState<Record<number,EpisodeMeta>>({});
  const [failedThumbs,setFailedThumbs]=useState<Record<number,boolean>>({});
  const [seasonMenuOpen,setSeasonMenuOpen]=useState(false);
  const [prefsOpen,setPrefsOpen]=useState(false);
  const [otherWaysOpen,setOtherWaysOpen]=useState(false);
  const [playbackSnapshot,setPlaybackSnapshot]=useState<AnimePlaybackSnapshot | null>(null);
  const listContainerRef=useRef<HTMLDivElement>(null);
  const activeRowRef=useRef<HTMLButtonElement>(null);
  const seasonMenuRef=useRef<HTMLDivElement>(null);
  const prefsMenuRef=useRef<HTMLDivElement>(null);

  useEffect(()=>{
    if(!prefsOpen) return;
    const onKey=(e:KeyboardEvent)=>{ if(e.key==='Escape') setPrefsOpen(false); };
    const onDown=(e:MouseEvent)=>{
      if(prefsMenuRef.current && !prefsMenuRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };
    window.addEventListener('keydown',onKey);
    window.addEventListener('mousedown',onDown);
    return ()=>{
      window.removeEventListener('keydown',onKey);
      window.removeEventListener('mousedown',onDown);
    };
  },[prefsOpen]);

  useEffect(()=>{
    if(!seasonMenuOpen) return;
    const onKey=(e:KeyboardEvent)=>{ if(e.key==='Escape') setSeasonMenuOpen(false); };
    const onDown=(e:MouseEvent)=>{
      if(seasonMenuRef.current && !seasonMenuRef.current.contains(e.target as Node)) {
        setSeasonMenuOpen(false);
      }
    };
    window.addEventListener('keydown',onKey);
    window.addEventListener('mousedown',onDown);
    return ()=>{
      window.removeEventListener('keydown',onKey);
      window.removeEventListener('mousedown',onDown);
    };
  },[seasonMenuOpen]);

  useEffect(()=>{
    setKnownTotal(null);
    setEpisodeMetaMap({});
    setFailedThumbs({});
  },[story.id]);

  const storyAniId=anilistId(story);
  const storyMalId=providerId(story);

  // Fetch real AniZip / TMDB episode thumbnails, titles, and runtimes (non-blocking)
  useEffect(()=>{
    if(!storyAniId && !storyMalId) return;
    const controller=new AbortController();
    const qs=new URLSearchParams();
    if(storyAniId) qs.set('anilistId',String(storyAniId));
    if(storyMalId) qs.set('malId',String(storyMalId));
    fetch(`/api/anime/episodes?${qs.toString()}`,{signal:controller.signal})
      .then(res=>res.ok ? res.json() : null)
      .then((data:{episodes?:EpisodeMeta[];totalEpisodes?:number}|null)=>{
        if(!data?.episodes?.length) return;
        const nextMap:Record<number,EpisodeMeta>={};
        for(const ep of data.episodes) {
          nextMap[ep.number]=ep;
        }
        setEpisodeMetaMap(nextMap);
      })
      .catch(()=>{ /* metadata failure never interrupts playback */ });
    return ()=>controller.abort();
  },[story.id,storyAniId,storyMalId]);

  useEffect(()=>{
    if(knownTotal && episode>knownTotal) select(1);
  },[knownTotal,episode,select]);
  const max=solo ? 12 : knownTotal ?? story.totalUnits ?? 24;
  const pageSize = max > 120 ? 50 : 60;
  const [query,setQuery]=useState('');
  const [theaterMode,setTheaterMode]=useState(()=>loadPlayerPrefs().theaterMode);

  type EpisodeViewMode = 'gallery' | 'list' | 'compact';
  const [sidebarView,setSidebarView]=useState<EpisodeViewMode>(()=>{
    try {
      const saved = localStorage.getItem('pokayori:episodes:view:sidebar');
      if (saved === 'gallery' || saved === 'list' || saved === 'compact') return saved;
      const legacy = localStorage.getItem('pokayori:episodes:view');
      if (legacy === 'grid') return 'compact';
    } catch {}
    return 'list';
  });
  const [fullView,setFullView]=useState<EpisodeViewMode>(()=>{
    try {
      const saved = localStorage.getItem('pokayori:episodes:view:full');
      if (saved === 'gallery' || saved === 'list' || saved === 'compact') return saved;
    } catch {}
    return 'gallery';
  });
  const activeView: EpisodeViewMode = theaterMode ? fullView : sidebarView;
  const setActiveView = (next: EpisodeViewMode) => {
    if (theaterMode) {
      setFullView(next);
      try { localStorage.setItem('pokayori:episodes:view:full', next); } catch {}
    } else {
      setSidebarView(next);
      try { localStorage.setItem('pokayori:episodes:view:sidebar', next); } catch {}
    }
  };

  const [autoNextPref,setAutoNextPref]=useState(()=>loadPlayerPrefs().autoNext);
  const [autoplayPref,setAutoplayPref]=useState(()=>loadPlayerPrefs().autoplay);
  const [dimLights,setDimLights]=useState(false);
  const [audioPref,setAudioPref]=useState<'sub'|'dub'>('sub');
  const [page,setPage]=useState(Math.floor((episode-1)/pageSize));
  const toggleTheater=()=>{
    setTheaterMode(prev=>{
      const next=!prev;
      savePlayerPrefs({theaterMode:next});
      return next;
    });
  };
  const handleAutoNextToggle=(next:boolean)=>{
    setAutoNextPref(next);
    savePlayerPrefs({autoNext:next});
  };
  const handleAutoplayToggle=(next:boolean)=>{
    setAutoplayPref(next);
    savePlayerPrefs({autoplay:next});
  };
  useEffect(()=>setPage(Math.floor((episode-1)/pageSize)),[episode,pageSize]);

  // Gently scroll active episode row into view inside the sidebar list only (never jumps the whole page)
  useEffect(()=>{
    const container=listContainerRef.current;
    const row=activeRowRef.current;
    if(!container || !row || theaterMode) return;
    if(episode <= 1) {
      if(typeof container.scrollTo === 'function') container.scrollTo({top:0});
      return;
    }
    const rowTop=row.offsetTop;
    const rowBottom=rowTop+row.clientHeight;
    if(rowTop < container.scrollTop || rowBottom > container.scrollTop + container.clientHeight) {
      const targetTop=rowTop - container.clientHeight / 2 + row.clientHeight / 2;
      if(typeof container.scrollTo === 'function') {
        container.scrollTo({top:Math.max(0,targetTop),behavior:'smooth'});
      }
    }
  },[episode,activeView,page,theaterMode]);

  const start=page*pageSize+1;
  const trimmedQuery=query.trim().toLowerCase();
  const numbers=trimmedQuery
    ? (/^\d+$/.test(trimmedQuery)
        ? [Number(trimmedQuery)].filter(n=>Number.isInteger(n)&&n>=1&&n<=max)
        : Array.from({length:max},(_,i)=>i+1).filter(n=>{
            const meta=episodeMetaMap[n];
            return meta?.title?.toLowerCase().includes(trimmedQuery);
          }).slice(0,pageSize))
    : Array.from({length:Math.min(max-start+1,pageSize)},(_,i)=>start+i);
  function jump(n:number){setQuery('');select(n);}
  const [files,setFiles]=useState<Record<number,File>>({});
  const [notice,setNotice]=useState('');
  const file=files[episode];
  function load(input:HTMLInputElement) {
    const videos=Array.from(input.files || []).filter(f=>/\.(mp4|m4v|webm|mov|mkv)$/i.test(f.name))
      .sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    input.value='';
    if(!videos.length) {setNotice('No video files found. Choose an episode or a season folder.');return;}
    const mapped:Record<number,File>={};
    videos.forEach((video,i)=>{
      const match=video.name.match(/(?:s\d+e|episode[ ._-]*|ep[ ._-]*|^| - )0*(\d{1,4})(?!\d)/i);
      const n=videos.length===1 && !input.multiple ? episode : match ? Number(match[1]) : i+1;
      if(n>=1 && n<=max && !mapped[n]) mapped[n]=video;
    });
    const first=Number(Object.keys(mapped)[0]);
    if(!first){setNotice('Select a video.');return;}
    setFiles(old=>input.multiple ? mapped : {...old,...mapped});
    if(!mapped[episode]) select(first);
    setNotice('Files stay on this device. Reopen them to resume after refreshing.');
  }
  const displayTotal = solo ? 12 : knownTotal ?? story.totalUnits;
  const seasonPrequels = relations.filter((r) => r.relationType === 'PREQUEL' || r.relationType === 'PARENT');
  const seasonSequels = relations.filter((r) => r.relationType === 'SEQUEL');
  const seasonExtras = relations.filter(
    (r) => r.relationType !== 'PREQUEL' && r.relationType !== 'PARENT' && r.relationType !== 'SEQUEL'
  );
  const allSeasons = [
    ...seasonPrequels.map((r) => ({ id: r.id, title: r.title, label: r.relationLabel, current: false })),
    { id: story.id, title: story.title, label: 'Current', current: true },
    ...seasonSequels.map((r) => ({ id: r.id, title: r.title, label: r.relationLabel, current: false })),
    ...seasonExtras.map((r) => ({ id: r.id, title: r.title, label: r.relationLabel, current: false })),
  ];
  const hasSeasonChain = allSeasons.length > 1;
  const nextSeason = seasonSequels[0] ?? null;
  const fallbackThumb = story.bannerImage || story.coverImage;
  const activeMeta = episodeMetaMap[episode];

  return <div className="space-y-4">
    <div className={'grid grid-cols-1 gap-6 '+(theaterMode?'items-start grid-cols-1':'items-start lg:items-stretch lg:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_23rem]')}>
    <aside
      aria-label="Episodes and seasons"
      className={
        'order-2 min-w-0 ' +
        (theaterMode
          ? 'border-t border-border pt-6'
          : 'relative lg:col-start-2 lg:row-start-1 lg:border-l lg:border-border lg:pl-5')
      }
    >
      <div
        className={
          theaterMode
            ? 'min-w-0 space-y-5'
            : 'flex min-w-0 flex-col space-y-3 lg:absolute lg:inset-y-0 lg:left-5 lg:right-0'
        }
      >
        {/* Coordinated Episode Collection Header */}
        <div
          className={
            theaterMode
              ? 'flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between'
              : 'space-y-3'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <h3
                className={`font-display font-semibold tracking-tight text-ink ${
                  theaterMode ? 'text-2xl' : 'text-base'
                }`}
              >
                Episodes
              </h3>
              {displayTotal ? (
                <span className="text-xs tabular-nums text-muted">{displayTotal}</span>
              ) : null}
            </div>

            {/* Compact inline Season Selector in Full-Width Mode */}
            {theaterMode && hasSeasonChain && (
              <div ref={seasonMenuRef} className="relative w-full sm:w-auto sm:min-w-[14rem] sm:max-w-[22rem]">
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={seasonMenuOpen}
                  onClick={() => setSeasonMenuOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink transition-colors duration-150 hover:border-accent"
                >
                  <span className="truncate leading-snug">{story.title}</span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`shrink-0 text-muted transition-transform duration-150 ${seasonMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {seasonMenuOpen && (
                  <nav
                    aria-label="Seasons and related entries"
                    className="absolute left-0 top-full z-30 mt-1.5 max-h-72 min-w-full sm:w-80 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-surface shadow-cozy-lg"
                  >
                    {allSeasons.map((s) =>
                      s.current ? (
                        <div
                          key={s.id}
                          aria-current="page"
                          className="relative flex items-start justify-between gap-3 bg-elevated px-3 py-2.5 text-xs font-medium text-ink"
                        >
                          <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[2.5px] rounded-r-full bg-accent" />
                          <span className="pl-1 leading-snug">{s.title}</span>
                          <span className="shrink-0 text-[10px] font-medium text-accent">Now</span>
                        </div>
                      ) : (
                        <Link
                          key={s.id}
                          href={`/story/${s.id}?open=1`}
                          onClick={() => setSeasonMenuOpen(false)}
                          className="flex items-start justify-between gap-3 px-3 py-2.5 text-xs text-muted transition-colors duration-150 hover:bg-elevated hover:text-ink"
                        >
                          <span className="leading-snug">{s.title}</span>
                          <span className="shrink-0 text-[10px] text-accent">{s.label}</span>
                        </Link>
                      )
                    )}
                  </nav>
                )}
              </div>
            )}

            {/* Sidebar-only View Switcher (top right of sidebar header) */}
            {!theaterMode && (
              <div className="flex items-center gap-1">
                {max > pageSize && (
                  <select
                    aria-label="Episode range"
                    className="rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-ink focus:border-accent focus:outline-none"
                    value={page}
                    onChange={e=>{setPage(+e.target.value);setQuery('');}}
                  >
                    {Array.from({length:Math.ceil(max/pageSize)},(_,i)=>(
                      <option key={i} value={i}>{i*pageSize+1}–{Math.min(max,(i+1)*pageSize)}</option>
                    ))}
                  </select>
                )}
                <div className="inline-flex items-center rounded-md border border-border bg-surface p-0.5" role="group" aria-label="Episode view mode">
                  <button
                    type="button"
                    aria-label="Gallery"
                    title="Gallery view"
                    aria-pressed={activeView === 'gallery'}
                    onClick={() => setActiveView('gallery')}
                    className={`rounded px-1.5 py-1 transition-colors ${activeView === 'gallery' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'}`}
                  >
                    <LayoutGrid size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="List"
                    title="List view"
                    aria-pressed={activeView === 'list'}
                    onClick={() => setActiveView('list')}
                    className={`rounded px-1.5 py-1 transition-colors ${activeView === 'list' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'}`}
                  >
                    <ListIcon size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Grid"
                    title="Compact numbered grid"
                    aria-pressed={activeView === 'compact'}
                    onClick={() => setActiveView('compact')}
                    className={`rounded px-1.5 py-1 transition-colors ${activeView === 'compact' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'}`}
                  >
                    <Grid3X3 size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Full-width Header Right Controls: Search + Range + 3-Mode View Switcher */}
          {theaterMode && (
            <div className="flex flex-wrap items-center gap-2.5">
              {max > 12 && (
                <input
                  type="search"
                  placeholder="Find episode…"
                  aria-label="Jump to episode"
                  className="w-full sm:w-44 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none"
                  value={query}
                  onChange={e=>setQuery(e.target.value)}
                  onKeyDown={e=>{if(e.key==='Enter' && trimmedQuery && numbers.length)jump(numbers[0]);}}
                />
              )}
              {max > pageSize && (
                <select
                  aria-label="Episode range"
                  className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                  value={page}
                  onChange={e=>{setPage(+e.target.value);setQuery('');}}
                >
                  {Array.from({length:Math.ceil(max/pageSize)},(_,i)=>(
                    <option key={i} value={i}>{i*pageSize+1}–{Math.min(max,(i+1)*pageSize)}</option>
                  ))}
                </select>
              )}
              <div className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5 text-xs" role="group" aria-label="Episode view mode">
                <button
                  type="button"
                  aria-label="Gallery"
                  aria-pressed={activeView === 'gallery'}
                  onClick={() => setActiveView('gallery')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                    activeView === 'gallery' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  <LayoutGrid size={13} aria-hidden="true" />
                  <span>Gallery</span>
                </button>
                <button
                  type="button"
                  aria-label="List"
                  aria-pressed={activeView === 'list'}
                  onClick={() => setActiveView('list')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                    activeView === 'list' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  <ListIcon size={13} aria-hidden="true" />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  aria-label="Grid"
                  aria-pressed={activeView === 'compact'}
                  onClick={() => setActiveView('compact')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                    activeView === 'compact' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  <Grid3X3 size={13} aria-hidden="true" />
                  <span>Grid</span>
                </button>
              </div>
            </div>
          )}

          {/* Sidebar-only Season Selector + Search */}
          {!theaterMode && hasSeasonChain && (
            <div ref={seasonMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={seasonMenuOpen}
                onClick={() => setSeasonMenuOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-left text-xs font-medium text-ink transition-colors duration-150 hover:border-accent"
              >
                <span className="leading-snug">{story.title}</span>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={`shrink-0 text-muted transition-transform duration-150 ${seasonMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {seasonMenuOpen && (
                <nav
                  aria-label="Seasons and related entries"
                  className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border bg-surface shadow-cozy-lg"
                >
                  {allSeasons.map((s) =>
                    s.current ? (
                      <div
                        key={s.id}
                        aria-current="page"
                        className="relative flex items-start justify-between gap-3 bg-elevated px-3 py-2.5 text-xs font-medium text-ink"
                      >
                        <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[2.5px] rounded-r-full bg-accent" />
                        <span className="pl-1 leading-snug">{s.title}</span>
                        <span className="shrink-0 text-[10px] font-medium text-accent">Now</span>
                      </div>
                    ) : (
                      <Link
                        key={s.id}
                        href={`/story/${s.id}?open=1`}
                        onClick={() => setSeasonMenuOpen(false)}
                        className="flex items-start justify-between gap-3 px-3 py-2.5 text-xs text-muted transition-colors duration-150 hover:bg-elevated hover:text-ink"
                      >
                        <span className="leading-snug">{s.title}</span>
                        <span className="shrink-0 text-[10px] text-accent">{s.label}</span>
                      </Link>
                    )
                  )}
                </nav>
              )}
            </div>
          )}

          {!theaterMode && max > 12 && (
            <input
              type="search"
              placeholder="Find episode or number…"
              aria-label="Jump to episode"
              className="w-full border-b border-border bg-transparent px-1 py-1.5 text-xs text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none"
              value={query}
              onChange={e=>setQuery(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter' && trimmedQuery && numbers.length)jump(numbers[0]);}}
            />
          )}
        </div>

        {/* Episode Collection: Cinematic Gallery / Horizontal Thumbnail List / Compact Grid */}
        {activeView === 'gallery' ? (
          <div
            ref={listContainerRef}
            className={
              theaterMode
                ? 'grid grid-cols-1 gap-x-6 gap-y-8 min-[460px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                : 'grid max-h-[34rem] min-h-0 flex-1 grid-cols-1 gap-y-6 overflow-y-auto pr-1 lg:max-h-none'
            }
          >
            {numbers.map(n=>{
              const isActive = episode===n;
              const meta = episodeMetaMap[n];
              const thumbSrc = (!failedThumbs[n] && meta?.image) ? meta.image : fallbackThumb;
              const epTitle = meta?.title || `Episode ${n}`;
              const state = watchStates?.[episodeKey(1,n)];
              const isWatched = !isActive && state?.status === 'watched';
              const isInProgress = !isActive && state?.status === 'in_progress';
              const pct = state?.progress !== undefined ? Math.round(state.progress * 100) : null;
              const barWidth = isWatched ? 100 : isInProgress ? Math.max(14, pct ?? 35) : 0;
              const statusLabel = isWatched
                ? 'Watched (right-click to unmark)'
                : isInProgress
                  ? `In progress${pct !== null ? ` (${pct}%)` : ''} · Right-click to mark watched`
                  : 'Right-click to mark watched';

              return (
                <button
                  key={n}
                  ref={isActive ? activeRowRef : undefined}
                  type="button"
                  aria-label={'Episode '+n+(meta?.title?`: ${meta.title}`:'')+(isWatched?' (watched)':isInProgress?' (in progress)':'')}
                  aria-pressed={isActive}
                  title={`Episode ${String(n).padStart(2,'0')} — ${epTitle} · ${statusLabel}`}
                  onClick={()=>jump(n)}
                  onContextMenu={onToggleWatched ? (e)=>{e.preventDefault(); onToggleWatched(n);} : undefined}
                  className="group flex w-full flex-col text-left focus:outline-none"
                >
                  {/* Large 16:9 Cinematic Artwork */}
                  <div
                    className={`relative aspect-video w-full overflow-hidden rounded-[6px] bg-surface transition-all duration-200 ${
                      isActive ? 'ring-1 ring-accent' : 'ring-1 ring-transparent group-hover:ring-border'
                    }`}
                  >
                    {thumbSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbSrc}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={() => {
                          if (!failedThumbs[n]) {
                            setFailedThumbs((prev) => ({ ...prev, [n]: true }));
                          }
                        }}
                        className={`h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
                          isWatched ? 'opacity-75' : ''
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-display text-lg text-muted">
                        {String(n).padStart(2, '0')}
                      </div>
                    )}

                    {/* Subtle Active Episode Play Indicator (bottom-left, high contrast on any scene) */}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.9)' }}
                        className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#f2ebe1] ring-1 ring-inset ring-accent"
                      >
                        <Play size={9} className="fill-current text-accent" />
                        <span>Playing</span>
                      </span>
                    )}

                    {/* Runtime Stamp (bottom-right of thumbnail) */}
                    {meta?.runtime ? (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.86)' }}
                        className="absolute bottom-2 right-2 rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#f2ebe1]"
                      >
                        {meta.runtime}m
                      </span>
                    ) : null}

                    {/* Subtle Completed Indicator */}
                    {isWatched && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.86)' }}
                        className="absolute right-2 top-2 inline-flex h-5 w-5 items-center justify-center rounded-full text-accent"
                      >
                        <Check size={11} strokeWidth={2.5} />
                      </span>
                    )}

                    {/* Integrated Bottom Amber Progress Bar */}
                    {barWidth > 0 && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.78)' }}
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
                      >
                        <span className="block h-full bg-accent" style={{ width: `${barWidth}%` }} />
                      </span>
                    )}
                  </div>

                  {/* Editorial Typography Beneath Artwork */}
                  <div className="space-y-1 pt-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-muted">
                      <span className={isActive ? 'font-medium text-accent' : ''}>
                        Episode {String(n).padStart(2, '0')}
                      </span>
                      {isInProgress && pct !== null && (
                        <span className="text-[10px] text-accent">{pct}%</span>
                      )}
                    </div>
                    <p
                      className={`line-clamp-2 text-[15px] leading-snug transition-colors duration-150 ${
                        isActive
                          ? 'font-semibold text-ink'
                          : isWatched
                            ? 'font-medium text-muted group-hover:text-ink'
                            : 'font-medium text-ink group-hover:text-accent'
                      }`}
                    >
                      {epTitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : activeView === 'list' ? (
          <div
            ref={listContainerRef}
            className={
              'relative divide-y divide-border ' +
              (theaterMode
                ? 'grid grid-cols-1 gap-x-8 sm:grid-cols-2'
                : 'max-h-[34rem] min-h-0 flex-1 overflow-y-auto lg:max-h-none')
            }
          >
            {numbers.map(n=>{
              const isActive = episode===n;
              const meta = episodeMetaMap[n];
              const thumbSrc = (!failedThumbs[n] && meta?.image) ? meta.image : fallbackThumb;
              const epTitle = meta?.title || `Episode ${n}`;
              const state = watchStates?.[episodeKey(1,n)];
              const isWatched = !isActive && state?.status === 'watched';
              const isInProgress = !isActive && state?.status === 'in_progress';
              const pct = state?.progress !== undefined ? Math.round(state.progress * 100) : null;
              const barWidth = isWatched ? 100 : isInProgress ? Math.max(16, pct ?? 35) : 0;
              const statusLabel = isWatched
                ? 'Watched (right-click to unmark)'
                : isInProgress
                  ? `In progress${pct !== null ? ` (${pct}%)` : ''} · Right-click to mark watched`
                  : 'Right-click to mark watched';

              return (
                <button
                  key={n}
                  ref={isActive ? activeRowRef : undefined}
                  type="button"
                  aria-label={'Episode '+n+(meta?.title?`: ${meta.title}`:'')+(isWatched?' (watched)':isInProgress?' (in progress)':'')}
                  aria-pressed={isActive}
                  title={`Episode ${String(n).padStart(2,'0')} — ${epTitle} · ${statusLabel}`}
                  onClick={()=>jump(n)}
                  onContextMenu={onToggleWatched ? (e)=>{e.preventDefault(); onToggleWatched(n);} : undefined}
                  className={
                    'group relative flex w-full items-center gap-3 px-2.5 py-2.5 text-left transition-colors duration-150 ' +
                    (isActive
                      ? 'bg-surface text-ink'
                      : isWatched
                        ? 'text-muted hover:bg-surface hover:text-ink'
                        : 'text-ink hover:bg-surface')
                  }
                >
                  {isActive && (
                    <span aria-hidden="true" className="absolute inset-y-2 left-0 w-[2.5px] rounded-r-full bg-accent" />
                  )}

                  {/* 16:9 Scene Thumbnail */}
                  <div className="relative aspect-video w-[114px] shrink-0 overflow-hidden rounded-[5px] bg-elevated sm:w-[124px]">
                    {thumbSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbSrc}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={() => {
                          if (!failedThumbs[n]) {
                            setFailedThumbs((prev) => ({ ...prev, [n]: true }));
                          }
                        }}
                        className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03] ${
                          isWatched ? 'opacity-65' : ''
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-mono text-[11px] text-muted">
                        {String(n).padStart(2, '0')}
                      </div>
                    )}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.9)' }}
                        className="absolute bottom-1.5 left-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-accent ring-1 ring-inset ring-accent"
                      >
                        <Play size={9} className="fill-current translate-x-[0.5px]" />
                      </span>
                    )}
                    {meta?.runtime ? (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.86)' }}
                        className="absolute bottom-1.5 right-1.5 rounded px-1 py-[1px] text-[9px] font-medium tabular-nums text-[#f2ebe1]"
                      >
                        {meta.runtime}m
                      </span>
                    ) : null}
                    {barWidth > 0 && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'rgba(17, 15, 13, 0.78)' }}
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px]"
                      >
                        <span className="block h-full bg-accent" style={{ width: `${barWidth}%` }} />
                      </span>
                    )}
                  </div>

                  {/* Episode Metadata */}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={`tabular-nums ${isActive ? 'font-medium text-accent' : 'text-muted'}`}>
                        Ep {String(n).padStart(2, '0')}
                      </span>
                      {isActive && (
                        <span className="shrink-0 text-[10px] font-medium text-accent">Now</span>
                      )}
                      {isWatched && (
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true">
                          <path d="M3.5 8.5 6.5 11.5 12.5 5" />
                        </svg>
                      )}
                      {isInProgress && pct !== null && (
                        <span className="shrink-0 text-[10px] tabular-nums text-accent">{pct}%</span>
                      )}
                    </div>
                    <p className={`line-clamp-2 text-[13px] leading-snug ${isActive ? 'font-semibold text-ink' : 'font-medium'}`}>
                      {epTitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div
            className={
              'grid content-start gap-1.5 ' +
              (theaterMode
                ? 'grid-cols-6 sm:grid-cols-10 lg:grid-cols-12'
                : 'max-h-[34rem] min-h-0 flex-1 grid-cols-5 overflow-y-auto min-[380px]:grid-cols-6 sm:grid-cols-8 lg:max-h-none lg:grid-cols-5')
            }
          >
            {numbers.map(n=>{
              const isActive = episode===n;
              const meta = episodeMetaMap[n];
              const state = watchStates?.[episodeKey(1,n)];
              const isWatched = !isActive && state?.status === 'watched';
              const isInProgress = !isActive && state?.status === 'in_progress';
              const pct = state?.progress !== undefined ? Math.round(state.progress * 100) : null;
              const barWidth = Math.max(22, pct ?? 35);
              return (
                <button
                  key={n}
                  type="button"
                  aria-label={'Episode '+n+(isWatched?' (watched)':isInProgress?' (in progress)':'')}
                  aria-pressed={isActive}
                  title={meta?.title ? `Episode ${n} — ${meta.title}` : `Episode ${n}`}
                  onClick={()=>jump(n)}
                  onContextMenu={onToggleWatched ? (e)=>{e.preventDefault(); onToggleWatched(n);} : undefined}
                  className={
                    'relative flex h-9 items-center justify-center overflow-hidden rounded-md text-xs font-medium tabular-nums transition-colors duration-150 ' +
                    (isActive
                      ? 'bg-accent font-semibold text-accent-ink'
                      : isWatched
                        ? 'border border-border bg-bg text-muted hover:border-accent hover:text-ink'
                        : 'border border-border bg-surface text-ink hover:border-accent hover:text-accent')
                  }
                >
                  <span>{n}</span>
                  {isWatched && (
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="absolute right-1 top-1 h-2.5 w-2.5 text-accent" aria-hidden="true">
                      <path d="M3.5 8.5 6.5 11.5 12.5 5" />
                    </svg>
                  )}
                  {isInProgress && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-bg">
                      <span className="block h-full bg-accent" style={{ width: `${barWidth}%` }} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {!numbers.length && <p className="text-xs text-muted">No matching episodes in this season.</p>}

        {episode >= max && nextSeason && (
          <Link
            href={`/story/${nextSeason.id}?open=1`}
            title={nextSeason.title}
            className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs font-medium text-ink transition-colors hover:text-accent"
          >
            <span className="truncate">Up next: {nextSeason.title}</span>
            <span className="shrink-0 text-accent">Watch {nextSeason.relationLabel} →</span>
          </Link>
        )}
      </div>
    </aside>

    {/* Main Screening Column */}
    <div className={'min-w-0 space-y-4 '+(theaterMode?'order-1':'lg:col-start-1 lg:row-start-1')}>
      {!file && (
        <AnimePahe
          onlineEnabled={onlineEnabled}
          preferredSource={preferredSource}
          preferredAudio={audioPref}
          autoNext={autoNextPref}
          onAutoNextChange={handleAutoNextToggle}
          autoplay={autoplayPref}
          onAutoplayChange={handleAutoplayToggle}
          dimLights={dimLights}
          onDimLightsChange={setDimLights}
          hideInlineSettings
          onPlaybackSnapshot={setPlaybackSnapshot}
          key={episode}
          story={story}
          episode={episode}
          onNext={episode<max?()=>select(episode+1):undefined}
          onUseServer={onUseServer}
          onTotalEpisodes={setKnownTotal}
          onProgress={onProgress ? (frac)=>onProgress(episode,frac) : undefined}
          onComplete={onComplete ? ()=>onComplete(episode) : undefined}
          theaterMode={theaterMode}
          onToggleTheater={toggleTheater}
        />
      )}
      {file && <Video key={episode+file.name+file.lastModified} file={file} onNext={()=>{onComplete?.(episode); if(files[episode+1])select(episode+1);}}/>}

      {/* Consolidated Screening Room Controls (aligned directly beneath video) */}
      <div className="space-y-4">
        {/* 1. Episode Information & Previous / Next Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs tabular-nums text-muted">
              Season 1 · Episode {String(episode).padStart(2, '0')}
              {activeMeta?.runtime ? ` · ${activeMeta.runtime} min` : ''}
            </p>
            <h2 className="truncate font-display text-lg font-semibold leading-snug text-ink sm:text-xl">
              {activeMeta?.title || `Episode ${episode}`}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label="Previous"
              title="Previous episode"
              disabled={episode <= 1}
              onClick={() => jump(episode - 1)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
            >
              <SkipBack size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={episode >= max}
              onClick={() => jump(episode + 1)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-35"
            >
              <span>Next episode</span>
              <SkipForward size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 2. Unified Streaming Server Selector + Unified Sub / Dub Segmented Control */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border pt-4">
          {onSelectSource && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-muted">Streaming server</p>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Streaming server">
                <button
                  type="button"
                  aria-pressed={preferredSource !== 'miruro'}
                  onClick={() => onSelectSource('Episodes')}
                  className={`flex min-w-[7.5rem] flex-col gap-0.5 rounded-lg border px-3.5 py-2 text-left transition-colors duration-150 ${
                    preferredSource !== 'miruro'
                      ? 'border-accent bg-surface text-ink'
                      : 'border-border bg-bg text-muted hover:border-accent hover:bg-surface hover:text-ink'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span>Yorozuya</span>
                    {preferredSource !== 'miruro' && <Check size={12} className="text-accent" aria-hidden="true" />}
                  </span>
                  <span className="text-[10px] text-muted">
                    HLS{preferredSource !== 'miruro' ? ' · Active' : ''}
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={preferredSource === 'miruro'}
                  onClick={() => onSelectSource('Miruro')}
                  className={`flex min-w-[7.5rem] flex-col gap-0.5 rounded-lg border px-3.5 py-2 text-left transition-colors duration-150 ${
                    preferredSource === 'miruro'
                      ? 'border-accent bg-surface text-ink'
                      : 'border-border bg-bg text-muted hover:border-accent hover:bg-surface hover:text-ink'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span>Shinpachi</span>
                    {preferredSource === 'miruro' && <Check size={12} className="text-accent" aria-hidden="true" />}
                  </span>
                  <span className="text-[10px] text-muted">
                    HLS{preferredSource === 'miruro' ? ' · Active' : ''}
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted">Language</p>
            <div
              role="group"
              aria-label="Audio language"
              className="inline-flex overflow-hidden rounded-lg border border-border bg-surface p-0.5"
            >
              <button
                type="button"
                aria-pressed={audioPref === 'sub'}
                disabled={playbackSnapshot !== null && !playbackSnapshot.hasSub}
                onClick={() => setAudioPref('sub')}
                className={`min-h-8 min-w-[3.25rem] rounded-md px-3 py-1 text-xs font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
                  audioPref === 'sub' ? 'bg-accent font-semibold text-accent-ink' : 'text-muted hover:text-ink'
                }`}
              >
                Sub
              </button>
              <button
                type="button"
                aria-pressed={audioPref === 'dub'}
                disabled={playbackSnapshot !== null && !playbackSnapshot.hasDub}
                onClick={() => setAudioPref('dub')}
                className={`min-h-8 min-w-[3.25rem] rounded-md px-3 py-1 text-xs font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
                  audioPref === 'dub' ? 'bg-accent font-semibold text-accent-ink' : 'text-muted hover:text-ink'
                }`}
              >
                Dub
              </button>
            </div>
          </div>
        </div>

        {/* 3. Viewing Preferences Toolbar (Switches + Dim Lights + Cinema + Preferences Popover) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5">
          <div className="flex flex-wrap items-center gap-4">
            <ToggleSwitch checked={autoNextPref} onChange={handleAutoNextToggle} label="Auto next" />
            <ToggleSwitch checked={autoplayPref} onChange={handleAutoplayToggle} label="Autoplay" />
          </div>

          <div className="relative flex flex-wrap items-center gap-1.5" ref={prefsMenuRef}>
            <button
              type="button"
              aria-pressed={dimLights}
              onClick={() => setDimLights((v) => !v)}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                dimLights ? 'bg-surface text-accent' : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              <Lamp size={14} aria-hidden="true" />
              <span>{dimLights ? 'Lights on' : 'Dim lights'}</span>
            </button>
            <button
              type="button"
              aria-pressed={theaterMode}
              onClick={toggleTheater}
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
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-150 ${
                prefsOpen ? 'bg-surface text-accent' : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
            </button>

            {prefsOpen && (
              <div
                role="dialog"
                aria-label="Playback preferences"
                className="absolute bottom-full right-0 z-30 mb-2 w-72 space-y-3 rounded-lg border border-border bg-surface p-3.5 shadow-cozy-lg"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">Playback preferences</span>
                  {playbackSnapshot?.providerLabel && (
                    <strong className="font-medium text-accent">{playbackSnapshot.providerLabel}</strong>
                  )}
                </div>
                {playbackSnapshot && (
                  <>
                    <label className="block space-y-1 text-[11px] text-muted">
                      <span>Provider routing</span>
                      <select
                        aria-label="Streaming source"
                        value={playbackSnapshot.source}
                        onChange={(e) => playbackSnapshot.selectSource(e.target.value)}
                        className="w-full rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                      >
                        <option value="auto">Automatic (Yorozuya → Shinpachi)</option>
                        {onlineEnabled && <option value="online">Okita</option>}
                        <option value="anikoto">Yorozuya (AniKoto HLS)</option>
                        <option value="miruro">Shinpachi (Miruro HLS)</option>
                        <option value="binge">Sadaharu</option>
                      </select>
                    </label>
                    {playbackSnapshot.options.length > 0 && (
                      <label className="block space-y-1 text-[11px] text-muted">
                        <span>Active stream</span>
                        <select
                          aria-label="Quality and audio"
                          value={playbackSnapshot.selectedIndex}
                          onChange={(e) => playbackSnapshot.selectOption(+e.target.value)}
                          className="w-full rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                        >
                          {playbackSnapshot.options.map((opt, idx) => (
                            <option key={`${opt.label}:${opt.url}:${idx}`} value={idx}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 4. Other Ways to Watch (Official Platforms + Local Playback + Alternate Players) */}
        <div className="rounded-lg border border-border bg-surface">
          <button
            type="button"
            aria-expanded={otherWaysOpen}
            onClick={() => setOtherWaysOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-elevated"
          >
            <div className="flex min-w-0 items-center gap-3">
              <ExternalLink size={15} className="shrink-0 text-accent" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">Other ways to watch</p>
                <p className="truncate text-[11px] text-muted">
                  Official platforms, local files and advanced options
                </p>
              </div>
            </div>
            <ChevronDown
              size={15}
              aria-hidden="true"
              className={`shrink-0 text-muted transition-transform duration-150 ${otherWaysOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {otherWaysOpen && (
            <div className="space-y-4 border-t border-border px-4 py-3.5 text-xs">
              {/* Official Viewing Platforms */}
              <div className="space-y-2">
                <p className="text-[11px] font-medium text-muted">Official viewing platforms</p>
                <div className="divide-y divide-border rounded-md border border-border bg-bg">
                  <a
                    href={solo ? episodes[episode - 1] : 'https://www.crunchyroll.com/search?q=' + encodeURIComponent(story.title)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-ink transition-colors hover:bg-surface hover:text-accent"
                  >
                    <span className="flex items-center gap-2.5 font-medium">
                      <Tv size={14} className="text-accent" aria-hidden="true" />
                      <span>Crunchyroll</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                      <span>{solo ? `Watch episode ${episode} on Crunchyroll` : `Find ${story.title} on Crunchyroll`}</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </span>
                  </a>
                  {solo && episode === 1 && (
                    <a
                      href="https://www.iq.com/play/solo-leveling-episode-1-h2skj75s88?lang=en_us"
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-3 px-3 py-2.5 text-ink transition-colors hover:bg-surface hover:text-accent"
                    >
                      <span className="flex items-center gap-2.5 font-medium">
                        <Tv size={14} className="text-accent" aria-hidden="true" />
                        <span>iQIYI</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                        <span>Watch on iQIYI</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </span>
                    </a>
                  )}
                </div>
                <p className="text-[11px] text-muted">
                  Provider links open in a new tab. Availability depends on your region and account.
                </p>
              </div>

              {/* Local Playback */}
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-[11px] font-medium text-muted">Local playback</p>
                <div className="flex flex-wrap items-center gap-2">
                  {file && (
                    <button
                      type="button"
                      onClick={() => { setFiles({}); setNotice(''); }}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-border bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent"
                    >
                      Close local files
                    </button>
                  )}
                  <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent">
                    <FileVideo size={13} className="text-accent" aria-hidden="true" />
                    <span>Play local video</span>
                    <input className="sr-only" type="file" accept="video/*" onChange={e => load(e.target)} />
                  </label>
                  <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent">
                    <FolderOpen size={13} className="text-accent" aria-hidden="true" />
                    <span>Open season folder</span>
                    <input className="sr-only" type="file" multiple {...{ webkitdirectory: '' }} onChange={e => load(e.target)} />
                  </label>
                </div>
                {notice && <p role="status" className="text-[11px] text-muted">{notice}</p>}
              </div>

              {/* Advanced Playback Options */}
              {onToggleAlternatePlayers && (
                <div className="space-y-2.5 border-t border-border pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-muted">Advanced options</p>
                    <button
                      type="button"
                      aria-expanded={showAlternatePlayers}
                      onClick={onToggleAlternatePlayers}
                      className="inline-flex min-h-8 items-center rounded-md px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-bg hover:text-ink"
                    >
                      {showAlternatePlayers ? 'Hide alternate players' : 'Show alternate players'}
                    </button>
                  </div>
                  {showAlternatePlayers && alternatePlayersSlot}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
    </div>
  </div>;
}




