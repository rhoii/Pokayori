import React,{useState,useEffect} from 'react';
import Link from 'next/link';

import type {StoryItem, StoryRelation} from '@/types/story';
import {episodeKey, type EpisodeWatchMap} from '@/lib/media/watched';
import {loadPlayerPrefs, savePlayerPrefs} from '@/lib/media/playerPrefs';
import {AnimePahe} from './AnimePahe';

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

export function EpisodePicker({story,solo,episode,select,preferredSource='auto',onlineEnabled=false,onUseServer,watchStates,onProgress,onComplete,onToggleWatched,relations=[]}:{preferredSource?:string;onlineEnabled?:boolean;story:StoryItem;solo:boolean;episode:number;select:(n:number)=>void;onUseServer?:(server:string)=>void;watchStates?:EpisodeWatchMap;onProgress?:(n:number,fraction:number)=>void;onComplete?:(n:number)=>void;onToggleWatched?:(n:number)=>void;relations?:StoryRelation[]}) {
  const [knownTotal,setKnownTotal]=useState<number|null>(null);
  useEffect(()=>setKnownTotal(null),[story.id]);
  useEffect(()=>{
    if(knownTotal && episode>knownTotal) select(1);
  },[knownTotal,episode,select]);
  const max=solo ? 12 : knownTotal ?? story.totalUnits ?? 24;
  const [query,setQuery]=useState('');
  const [list,setList]=useState(false);
  const [theaterMode,setTheaterMode]=useState(()=>loadPlayerPrefs().theaterMode);
  const [page,setPage]=useState(Math.floor((episode-1)/60));
  const toggleTheater=()=>{
    setTheaterMode(prev=>{
      const next=!prev;
      savePlayerPrefs({theaterMode:next});
      return next;
    });
  };
  useEffect(()=>setPage(Math.floor((episode-1)/60)),[episode]);
  const start=page*60+1;
  const numbers=query ? [Number(query)].filter(n=>Number.isInteger(n)&&n>=1&&n<=max) :
    Array.from({length:Math.min(max-start+1,60)},(_,i)=>start+i);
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
  const hasSeasonChain = seasonPrequels.length > 0 || seasonSequels.length > 0;
  const nextSeason = seasonSequels[0] ?? null;
  return <div className="space-y-4">
    <div className={'grid grid-cols-1 items-start gap-5 '+(theaterMode?'grid-cols-1':'lg:grid-cols-[minmax(0,1fr)_19rem]')}>
    <aside
      className={
        'order-2 min-w-0 ' +
        (theaterMode
          ? 'mt-1 rounded-2xl border border-border bg-surface p-5 sm:p-6'
          : 'space-y-4 lg:col-start-2 lg:row-start-1')
      }
    >
      <div
        className={
          theaterMode && hasSeasonChain
            ? 'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start'
            : 'space-y-4'
        }
      >
        {/* Episodes Column */}
        <div className="min-w-0 space-y-3.5">
          {/* Header + Inline Jump & View Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h3 className="font-display text-lg font-semibold text-ink">Episodes</h3>
              {displayTotal ? (
                <span className="text-xs font-medium tabular-nums text-muted">{displayTotal}</span>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              {theaterMode && max > 12 && (
                <input
                  inputMode="numeric"
                  placeholder="Jump to ep..."
                  aria-label="Jump to episode"
                  className="w-32 rounded-lg border border-border bg-bg px-2.5 py-1 text-xs text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none"
                  value={query}
                  onChange={e=>setQuery(e.target.value.replace(/\D/g,'').slice(0,4))}
                  onKeyDown={e=>{if(e.key==='Enter' && query && numbers.length)jump(numbers[0]);}}
                />
              )}
              {max>60 && <select aria-label="Episode range" className="rounded-lg border border-border bg-bg px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none" value={page} onChange={e=>{setPage(+e.target.value);setQuery('');}}>
                {Array.from({length:Math.ceil(max/60)},(_,i)=><option key={i} value={i}>{i*60+1}–{Math.min(max,i*60+60)}</option>)}
              </select>}
              <button
                type="button"
                onClick={()=>setList(!list)}
                className="rounded-lg border border-border bg-bg px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-accent hover:text-ink"
              >
                {list ? 'Grid' : 'List'}
              </button>
            </div>
          </div>

          {/* Sidebar-only Seasons Switcher */}
          {!theaterMode && hasSeasonChain && (
            <nav aria-label="Seasons" className="border-y border-border py-2">
              <div className="space-y-0.5">
                {seasonPrequels.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/story/${rel.id}?open=1`}
                    className="flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-muted transition-colors hover:bg-surface hover:text-ink"
                  >
                    <span className="truncate">{rel.title}</span>
                    <span className="shrink-0 text-[10px] tracking-wide text-muted">{rel.relationLabel}</span>
                  </Link>
                ))}
                <div
                  aria-current="page"
                  className="relative flex items-center justify-between gap-2.5 rounded-lg bg-surface px-2.5 py-2 text-xs font-semibold text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-1.5 left-0 w-[2.5px] rounded-r-full bg-accent"
                  />
                  <span className="truncate pl-1">{story.title}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-accent">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                    Now
                  </span>
                </div>
                {seasonSequels.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/story/${rel.id}?open=1`}
                    className="flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-muted transition-colors hover:bg-surface hover:text-ink"
                  >
                    <span className="truncate">{rel.title}</span>
                    <span className="shrink-0 text-[10px] font-medium tracking-wide text-accent">{rel.relationLabel}</span>
                  </Link>
                ))}
              </div>
            </nav>
          )}

          {/* Sidebar-only Compact Jump Input */}
          {!theaterMode && max > 1 && (
            <input
              inputMode="numeric"
              placeholder="Jump to episode..."
              aria-label="Jump to episode"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none"
              value={query}
              onChange={e=>setQuery(e.target.value.replace(/\D/g,'').slice(0,4))}
              onKeyDown={e=>{if(e.key==='Enter' && query && numbers.length)jump(numbers[0]);}}
            />
          )}

          {/* Episode Tiles */}
          <div
            className={
              'grid max-h-80 gap-1.5 overflow-y-auto ' +
              (list
                ? theaterMode
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1'
                : theaterMode
                  ? 'grid-cols-6 sm:grid-cols-10 lg:grid-cols-12'
                  : 'grid-cols-5 min-[380px]:grid-cols-6 sm:grid-cols-8 lg:grid-cols-5')
            }
          >
            {numbers.map(n=>{
              const isActive = episode===n;
              const state = watchStates?.[episodeKey(1,n)];
              const isWatched = !isActive && state?.status === 'watched';
              const isInProgress = !isActive && state?.status === 'in_progress';
              const pct = state?.progress !== undefined ? Math.round(state.progress * 100) : null;
              const barWidth = Math.max(22, pct ?? 35);
              const statusLabel = isWatched
                ? 'Watched (right-click to unmark)'
                : isInProgress
                  ? `In progress${pct !== null ? ` (${pct}%)` : ''} · Right-click to mark watched`
                  : 'Right-click to mark watched';
              return (
                <button
                  key={n}
                  type="button"
                  aria-label={'Episode '+n+(isWatched?' (watched)':isInProgress?' (in progress)':'')}
                  aria-pressed={isActive}
                  title={`Episode ${n} · ${statusLabel}`}
                  onClick={()=>jump(n)}
                  onContextMenu={onToggleWatched ? (e)=>{e.preventDefault(); onToggleWatched(n);} : undefined}
                  className={
                    'relative flex h-10 items-center overflow-hidden rounded-lg text-xs font-medium tabular-nums transition-all duration-150 active:scale-95 ' +
                    (list ? 'justify-between px-3 ' : 'justify-center ') +
                    (isActive
                      ? 'bg-accent font-semibold text-accent-ink shadow-cozy-sm'
                      : isWatched
                        ? 'border border-border bg-bg text-muted hover:border-accent hover:text-ink'
                        : isInProgress
                          ? 'border border-border bg-bg text-ink hover:border-accent hover:text-accent'
                          : 'border border-border ' + (theaterMode ? 'bg-bg ' : 'bg-surface ') + 'text-ink hover:border-accent hover:text-accent')
                  }
                >
                  <span>{list?'Episode ':''}{n}</span>
                  {isWatched && (
                    list ? (
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true">
                        <path d="M3.5 8.5 6.5 11.5 12.5 5" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="absolute right-1 top-1 h-2.5 w-2.5 text-accent" aria-hidden="true">
                        <path d="M3.5 8.5 6.5 11.5 12.5 5" />
                      </svg>
                    )
                  )}
                  {isInProgress && list && (
                    <span className="text-[10px] font-medium text-accent">
                      {pct !== null ? `${pct}%` : 'In progress'}
                    </span>
                  )}
                  {isInProgress && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-bg">
                      <span className="block h-full bg-accent" style={{ width: `${barWidth}%` }} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {!numbers.length && <p className="text-sm text-muted">Episode outside this season.</p>}

          {!theaterMode && episode >= max && nextSeason && (
            <Link
              href={`/story/${nextSeason.id}?open=1`}
              className="flex items-center justify-between gap-3 rounded-xl border border-accent bg-surface px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-elevated hover:text-accent"
            >
              <span className="truncate">Up next: {nextSeason.title}</span>
              <span className="shrink-0 text-accent">Watch {nextSeason.relationLabel} →</span>
            </Link>
          )}
        </div>

        {/* Theater Mode Right Column: Seasons + Up Next */}
        {theaterMode && hasSeasonChain && (
          <div className="space-y-3 border-t border-border pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <h4 className="font-display text-sm font-semibold text-ink">Seasons &amp; Parts</h4>
            <nav aria-label="Seasons" className="space-y-1">
              {seasonPrequels.map((rel) => (
                <Link
                  key={rel.id}
                  href={`/story/${rel.id}?open=1`}
                  className="flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-xs text-muted transition-colors hover:bg-bg hover:text-ink"
                >
                  <span className="truncate">{rel.title}</span>
                  <span className="shrink-0 text-[10px] tracking-wide text-muted">{rel.relationLabel}</span>
                </Link>
              ))}
              <div
                aria-current="page"
                className="relative flex items-center justify-between gap-2.5 rounded-lg bg-bg px-2.5 py-2 text-xs font-semibold text-ink"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-1.5 left-0 w-[2.5px] rounded-r-full bg-accent"
                />
                <span className="truncate pl-1">{story.title}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-accent">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                  Now
                </span>
              </div>
              {seasonSequels.map((rel) => (
                <Link
                  key={rel.id}
                  href={`/story/${rel.id}?open=1`}
                  className="flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-xs text-muted transition-colors hover:bg-bg hover:text-ink"
                >
                  <span className="truncate">{rel.title}</span>
                  <span className="shrink-0 text-[10px] font-medium tracking-wide text-accent">{rel.relationLabel}</span>
                </Link>
              ))}
            </nav>
            {episode >= max && nextSeason && (
              <Link
                href={`/story/${nextSeason.id}?open=1`}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-accent bg-bg px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-elevated hover:text-accent"
              >
                <span className="truncate">Up next: {nextSeason.title}</span>
                <span className="shrink-0 text-accent">Watch →</span>
              </Link>
            )}
          </div>
        )}
      </div>
    </aside>
    <div className={'min-w-0 space-y-3 '+(theaterMode?'order-1':'lg:col-start-1 lg:row-start-1')}>
    {!file && <AnimePahe onlineEnabled={onlineEnabled} preferredSource={preferredSource} key={episode} story={story} episode={episode} onNext={episode<max?()=>select(episode+1):undefined} onUseServer={onUseServer} onTotalEpisodes={setKnownTotal} onProgress={onProgress ? (frac)=>onProgress(episode,frac) : undefined} onComplete={onComplete ? ()=>onComplete(episode) : undefined} theaterMode={theaterMode} onToggleTheater={toggleTheater}/>}
    {file && <Video key={episode+file.name+file.lastModified} file={file} onNext={()=>{onComplete?.(episode); if(files[episode+1])select(episode+1);}}/>}
    <div className="flex items-center justify-between gap-2 text-sm">
      <button disabled={episode<=1} className="min-h-11 rounded-lg bg-surface px-3 py-2 transition-all duration-150 hover:text-accent active:scale-95 disabled:opacity-40" onClick={()=>jump(episode-1)}>Previous</button>
      <span className="text-muted">Episode {episode}</span>
      <button disabled={episode>=max} className="min-h-11 rounded-lg bg-surface px-3 py-2 transition-all duration-150 hover:text-accent active:scale-95 disabled:opacity-40" onClick={()=>jump(episode+1)}>Next</button>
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




