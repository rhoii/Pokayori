import React,{useState,useEffect} from 'react';

import type {StoryItem} from '@/types/story';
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

export function EpisodePicker({story,solo,episode,select,onlineEnabled=false,onUseServer}:{onlineEnabled?:boolean;story:StoryItem;solo:boolean;episode:number;select:(n:number)=>void;onUseServer?:(server:string)=>void}) {
  const [knownTotal,setKnownTotal]=useState<number|null>(null);
  useEffect(()=>setKnownTotal(null),[story.id]);
  useEffect(()=>{
    if(knownTotal && episode>knownTotal) select(1);
  },[knownTotal,episode,select]);
  const max=solo ? 12 : knownTotal ?? story.totalUnits ?? 24;
  const [query,setQuery]=useState('');
  const [list,setList]=useState(false);
  const [page,setPage]=useState(Math.floor((episode-1)/60));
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
  return <div className="space-y-4">
    <h2 className="flex flex-wrap items-center gap-2 text-sm text-muted">{story.title} <span aria-hidden="true">/</span> <strong className="text-ink">Episode {episode}</strong></h2>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
    <aside className="order-2 space-y-3 rounded-2xl bg-bg p-4 lg:col-start-2 lg:row-start-1">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-widest">Episodes {displayTotal || ''}</h3>
        {max>60 && <select aria-label="Episode range" className="rounded-lg bg-surface p-2 text-xs" value={page} onChange={e=>{setPage(+e.target.value);setQuery('');}}>
          {Array.from({length:Math.ceil(max/60)},(_,i)=><option key={i} value={i}>{i*60+1} - {Math.min(max,i*60+60)}</option>)}
        </select>}
      </div>
      <div className="flex gap-2">
        <input inputMode="numeric" placeholder="Episode number" aria-label="Jump to episode" className="min-w-0 flex-1 rounded-xl bg-surface px-3 py-2 text-sm" value={query}
          onChange={e=>setQuery(e.target.value.replace(/\D/g,'').slice(0,4))}
          onKeyDown={e=>{if(e.key==='Enter' && query && numbers.length)jump(numbers[0]);}}/>
        <button className="rounded-lg bg-surface px-3 text-xs" onClick={()=>setList(!list)}>{list?'Grid':'List'}</button>
      </div>
      <div className={'grid max-h-80 gap-1.5 overflow-y-auto '+(list?'grid-cols-1':'grid-cols-6')}>
        {numbers.map(n=><button key={n} aria-label={'Episode '+n} aria-pressed={episode===n} onClick={()=>jump(n)}
          className={'h-9 rounded-lg text-xs font-semibold '+(episode===n?'bg-accent text-black':'bg-surface hover:text-accent')}>{list?'Episode ':''}{n}</button>)}
      </div>
      {!numbers.length && <p className="text-sm">Episode outside this season.</p>}
    </aside>
    <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
    {!file && <AnimePahe onlineEnabled={onlineEnabled} key={episode} story={story} episode={episode} onNext={episode<max?()=>select(episode+1):undefined} onUseServer={onUseServer} onTotalEpisodes={setKnownTotal}/>}
    {file && <Video key={episode+file.name+file.lastModified} file={file} onNext={()=>{if(files[episode+1])select(episode+1);}}/>}
    <div className="flex items-center justify-between gap-2 text-sm">
      <button disabled={episode<=1} className="rounded-lg bg-bg px-3 py-2 disabled:opacity-40" onClick={()=>jump(episode-1)}>Previous</button>
      <span className="text-muted">Episode {episode}</span>
      <button disabled={episode>=max} className="rounded-lg bg-bg px-3 py-2 disabled:opacity-40" onClick={()=>jump(episode+1)}>Next</button>
    </div>
    </div>
    </div>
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
    {notice && <p role="status" className="text-xs text-muted">{notice}</p>}
  </div>;
}




