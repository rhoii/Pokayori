import React,{useState,useEffect,useRef} from 'react';
import Link from 'next/link';
import {ChevronDown, Play} from 'lucide-react';

import type {StoryItem, StoryRelation} from '@/types/story';
import {anilistId, providerId} from '@/lib/media/providers';
import {episodeKey, type EpisodeWatchMap} from '@/lib/media/watched';
import {loadPlayerPrefs, savePlayerPrefs} from '@/lib/media/playerPrefs';
import {AnimePahe} from './AnimePahe';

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

export function EpisodePicker({story,solo,episode,select,preferredSource='auto',onSelectSource,onlineEnabled=false,onUseServer,watchStates,onProgress,onComplete,onToggleWatched,relations=[]}:{preferredSource?:string;onSelectSource?:(source:'Episodes'|'Miruro')=>void;onlineEnabled?:boolean;story:StoryItem;solo:boolean;episode:number;select:(n:number)=>void;onUseServer?:(server:string)=>void;watchStates?:EpisodeWatchMap;onProgress?:(n:number,fraction:number)=>void;onComplete?:(n:number)=>void;onToggleWatched?:(n:number)=>void;relations?:StoryRelation[]}) {
  const [knownTotal,setKnownTotal]=useState<number|null>(null);
  const [episodeMetaMap,setEpisodeMetaMap]=useState<Record<number,EpisodeMeta>>({});
  const [failedThumbs,setFailedThumbs]=useState<Record<number,boolean>>({});
  const [seasonMenuOpen,setSeasonMenuOpen]=useState(false);
  const listContainerRef=useRef<HTMLDivElement>(null);
  const activeRowRef=useRef<HTMLButtonElement>(null);
  const seasonMenuRef=useRef<HTMLDivElement>(null);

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
  const [query,setQuery]=useState('');
  const [list,setList]=useState(()=>{
    try {
      const saved = localStorage.getItem('pokayori:episodes:view');
      if (saved === 'grid') return false;
      if (saved === 'list') return true;
    } catch {}
    return true;
  });
  const toggleView=()=>{
    setList(prev=>{
      const next=!prev;
      try { localStorage.setItem('pokayori:episodes:view', next ? 'list' : 'grid'); } catch {}
      return next;
    });
  };
  const [theaterMode,setTheaterMode]=useState(()=>loadPlayerPrefs().theaterMode);
  const [autoplayPref,setAutoplayPref]=useState(()=>loadPlayerPrefs().autoplay);
  const [audioPref,setAudioPref]=useState<'sub'|'dub'>('sub');
  const [page,setPage]=useState(Math.floor((episode-1)/60));
  const toggleTheater=()=>{
    setTheaterMode(prev=>{
      const next=!prev;
      savePlayerPrefs({theaterMode:next});
      return next;
    });
  };
  const toggleAutoplay=()=>{
    setAutoplayPref(prev=>{
      const next=!prev;
      savePlayerPrefs({autoplay:next});
      return next;
    });
  };
  useEffect(()=>setPage(Math.floor((episode-1)/60)),[episode]);

  // Gently scroll active episode row into view inside the episode list only (never jumps the whole page)
  useEffect(()=>{
    const container=listContainerRef.current;
    const row=activeRowRef.current;
    if(!container || !row) return;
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
  },[episode,list,page]);

  const start=page*60+1;
  const trimmedQuery=query.trim().toLowerCase();
  const numbers=trimmedQuery
    ? (/^\d+$/.test(trimmedQuery)
        ? [Number(trimmedQuery)].filter(n=>Number.isInteger(n)&&n>=1&&n<=max)
        : Array.from({length:max},(_,i)=>i+1).filter(n=>{
            const meta=episodeMetaMap[n];
            return meta?.title?.toLowerCase().includes(trimmedQuery);
          }).slice(0,60))
    : Array.from({length:Math.min(max-start+1,60)},(_,i)=>start+i);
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
    <div className={'grid grid-cols-1 items-start gap-6 '+(theaterMode?'grid-cols-1':'lg:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_23rem]')}>
    <aside
      aria-label="Episodes and seasons"
      className={
        'order-2 min-w-0 ' +
        (theaterMode
          ? 'border-t border-border pt-5'
          : 'space-y-3.5 lg:col-start-2 lg:row-start-1 lg:border-l lg:border-border lg:pl-5')
      }
    >
      <div className="min-w-0 space-y-3">
        {/* Header + Range & View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h3 className="font-display text-base font-semibold tracking-tight text-ink">Episodes</h3>
            {displayTotal ? (
              <span className="text-xs tabular-nums text-muted">{displayTotal}</span>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5">
            {max>60 && <select aria-label="Episode range" className="rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-ink focus:border-accent focus:outline-none" value={page} onChange={e=>{setPage(+e.target.value);setQuery('');}}>
              {Array.from({length:Math.ceil(max/60)},(_,i)=><option key={i} value={i}>{i*60+1}–{Math.min(max,i*60+60)}</option>)}
            </select>}
            <button
              type="button"
              onClick={toggleView}
              className="rounded-md px-2 py-1 text-[11px] font-medium text-muted transition-colors duration-150 hover:bg-surface hover:text-ink"
            >
              {list ? 'Grid' : 'List'}
            </button>
          </div>
        </div>

        {/* Season Selector (full title visible, clean Link navigation) */}
        {hasSeasonChain && (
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

        {/* Episode Search / Jump */}
        {max > 12 && (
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

        {/* Episode Collection: 16:9 Scene Thumbnail List (default) or Compact Numbered Grid */}
        {list ? (
          <div
            ref={listContainerRef}
            className={
              'relative max-h-[30rem] divide-y divide-border overflow-y-auto ' +
              (theaterMode ? 'grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3' : '')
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
                  <div className="relative aspect-video w-[114px] shrink-0 overflow-hidden rounded-[5px] bg-elevated sm:w-[122px]">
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
                        className="absolute bottom-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-bg/85 text-accent"
                      >
                        <Play size={10} className="fill-current translate-x-[0.5px]" />
                      </span>
                    )}
                    {barWidth > 0 && (
                      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-bg/80">
                        <span className="block h-full bg-accent" style={{ width: `${barWidth}%` }} />
                      </span>
                    )}
                  </div>

                  {/* Episode Metadata */}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex items-center gap-1.5 tabular-nums text-muted">
                        <span className={isActive ? 'font-medium text-accent' : ''}>
                          Ep {String(n).padStart(2, '0')}
                        </span>
                        {meta?.runtime ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{meta.runtime}m</span>
                          </>
                        ) : null}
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
                    <p className={`line-clamp-2 text-xs leading-snug ${isActive ? 'font-semibold text-ink' : 'font-medium'}`}>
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
              'grid max-h-[26rem] gap-1.5 overflow-y-auto ' +
              (theaterMode
                ? 'grid-cols-6 sm:grid-cols-10 lg:grid-cols-12'
                : 'grid-cols-5 min-[380px]:grid-cols-6 sm:grid-cols-8 lg:grid-cols-5')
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
    <div className={'min-w-0 space-y-3 '+(theaterMode?'order-1':'lg:col-start-1 lg:row-start-1')}>
      {!file && (
        <AnimePahe
          onlineEnabled={onlineEnabled}
          preferredSource={preferredSource}
          preferredAudio={audioPref}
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

      {/* Current Episode Title + Integrated Below-Player Screening Toolbar */}
      <div className="space-y-2.5 pt-0.5">
        {activeMeta?.title && (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-ink">
              <span className="mr-2 font-mono text-xs tabular-nums text-accent">
                Ep {String(episode).padStart(2, '0')}
              </span>
              {activeMeta.title}
            </p>
            {activeMeta.runtime && (
              <span className="text-xs tabular-nums text-muted">{activeMeta.runtime} min</span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-2.5 text-xs">
          {/* Left: Primary HLS Providers + Sub/Dub */}
          <div className="flex flex-wrap items-center gap-2">
            {onSelectSource && (
              <div className="flex items-center gap-0.5" role="group" aria-label="Primary anime HLS servers">
                <button
                  type="button"
                  aria-pressed={preferredSource !== 'miruro'}
                  onClick={() => onSelectSource('Episodes')}
                  className={`relative min-h-8 rounded-md px-2.5 py-1 font-medium transition-colors duration-150 ${
                    preferredSource !== 'miruro'
                      ? 'bg-surface text-ink'
                      : 'text-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  {preferredSource !== 'miruro' && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-accent" />
                  )}
                  Yorozuya
                </button>
                <button
                  type="button"
                  aria-pressed={preferredSource === 'miruro'}
                  onClick={() => onSelectSource('Miruro')}
                  className={`relative min-h-8 rounded-md px-2.5 py-1 font-medium transition-colors duration-150 ${
                    preferredSource === 'miruro'
                      ? 'bg-surface text-ink'
                      : 'text-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  {preferredSource === 'miruro' && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-accent" />
                  )}
                  Shinpachi
                </button>
              </div>
            )}

            <span aria-hidden="true" className="hidden h-3.5 w-px bg-border sm:inline-block" />

            <div className="flex items-center gap-0.5" role="group" aria-label="Audio preference">
              <button
                type="button"
                aria-pressed={audioPref === 'sub'}
                onClick={() => setAudioPref('sub')}
                className={`min-h-8 rounded-md px-2 py-1 text-xs font-medium transition-colors duration-150 ${
                  audioPref === 'sub' ? 'bg-surface text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                Sub
              </button>
              <button
                type="button"
                aria-pressed={audioPref === 'dub'}
                onClick={() => setAudioPref('dub')}
                className={`min-h-8 rounded-md px-2 py-1 text-xs font-medium transition-colors duration-150 ${
                  audioPref === 'dub' ? 'bg-surface text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                Dub
              </button>
            </div>
          </div>

          {/* Right: Previous / Next / Autoplay / Cinema mode */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={episode<=1}
              onClick={()=>jump(episode-1)}
              className="min-h-8 rounded-md px-2.5 py-1 font-medium text-muted transition-colors duration-150 hover:bg-surface hover:text-ink disabled:opacity-35"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={episode>=max}
              onClick={()=>jump(episode+1)}
              className="min-h-8 rounded-md px-2.5 py-1 font-medium text-muted transition-colors duration-150 hover:bg-surface hover:text-ink disabled:opacity-35"
            >
              Next
            </button>
            <span aria-hidden="true" className="hidden h-3.5 w-px bg-border sm:inline-block" />
            <button
              type="button"
              aria-pressed={autoplayPref}
              onClick={toggleAutoplay}
              className={`min-h-8 rounded-md px-2 py-1 font-medium transition-colors duration-150 ${
                autoplayPref ? 'text-accent' : 'text-muted hover:text-ink'
              }`}
            >
              Autoplay
            </button>
            <button
              type="button"
              aria-pressed={theaterMode}
              onClick={toggleTheater}
              className={`hidden min-h-8 items-center rounded-md px-2.5 py-1 font-medium transition-colors duration-150 lg:inline-flex ${
                theaterMode ? 'bg-surface text-accent' : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              {theaterMode ? 'Exit cinema' : 'Cinema'}
            </button>
          </div>
        </div>
      </div>
    </div>
    </div>
    <details className="space-y-3 border-t border-border">
    <summary className="cursor-pointer py-3 text-sm text-muted hover:text-accent">Provider links and local files</summary>
    <div className="flex flex-wrap items-center gap-4 text-sm">
      {solo ? <a className="rounded-xl bg-accent px-4 py-3 font-semibold text-black" target="_blank" rel="noreferrer" href={episodes[episode-1]}>Watch episode {episode} on Crunchyroll</a> :
        <a className="text-sm text-accent underline" target="_blank" rel="noreferrer" href={'https://www.crunchyroll.com/search?q='+encodeURIComponent(story.title)}>Find {story.title} on Crunchyroll</a>}
      {solo && episode===1 && <a className="text-accent underline" target="_blank" rel="noreferrer" href="https://www.iq.com/play/solo-leveling-episode-1-h2skj75s88?lang=en_us">Watch on iQIYI</a>}
    </div>
    <p className="text-xs text-muted">Provider links open in a new tab. Availability depends on your region and account.</p>
    <div className="flex flex-wrap gap-4 border-t border-border pt-4 text-sm">
      {file && <button onClick={()=>{setFiles({});setNotice('');}}>Close local files</button>}
      <label className="cursor-pointer text-accent focus-within:underline">Play local video<input className="sr-only" type="file" accept="video/*" onChange={e=>load(e.target)} /></label>
      <label className="cursor-pointer text-accent focus-within:underline">Open season folder<input className="sr-only" type="file" multiple {...{webkitdirectory:''}} onChange={e=>load(e.target)} /></label>
    </div>
    </details>
    {notice && <p role="status" className="text-xs text-muted">{notice}</p>}
  </div>;
}




