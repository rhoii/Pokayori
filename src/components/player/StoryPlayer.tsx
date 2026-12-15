'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { StoryItem } from '@/types/story';
import { anilistId, aniXoUrl, bingeApiUrl, cineSrcUrl, embedUrl, justPlayUrl, megaPlayUrl, megaVidUrl, providerId, vidNestUrl, vixSrcUrl } from '@/lib/media/providers';
import { EpisodePicker } from './EpisodePicker';
import { AnimePahe } from './AnimePahe';

import { Button } from '../ui/Button';

const SERVER_LABELS: Record<string, string> = {
  BingeAPI: 'Sadaharu',
  VixSrc: 'Otae',
  CineSrc: 'Takasugi',
  VidSrc: 'Hijikata',
  VidLink: 'Katsura',
  MegaPlay: 'Gintoki',
  MegaVid: 'Kagura',
  AniXo: 'Shinpachi',
  JustPlay: 'Elizabeth',
};
const serverLabel = (name: string) => SERVER_LABELS[name] ?? name;

function saved(key:string) {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  } catch { return 0; }
}
function remember(key:string, value:number) {
  try { localStorage.setItem(key, String(value)); } catch { /* Private session */ }
}

export function StoryPlayer({story,onlineEnabled=false}:{story:StoryItem;trailer?:string|null;onlineEnabled?:boolean}) {
  const id = providerId(story);
  const aniId = anilistId(story);
  const type = story.mediaType;
  const key = 'pokayori:play:' + story.id;
  const [season,setSeason] = useState(() => saved(key+':season') || 1);

  const [dub,setDub] = useState(false);
  const solo = type === 'anime' && id === 52299;
  const anime = type === 'anime';
  const isAnimeLike =
    anime ||
    (story.genres ?? []).some((g) => /anime|animation/i.test(g)) ||
    ['spirited-away-movie', 'a-silent-voice-movie', 'look-back-movie'].includes(story.id);
  const max = solo ? 12 : anime && story.totalUnits ? story.totalUnits : 9999;
  const [episode,setEpisode] = useState(() => Math.min(saved(key+':episode') || 1,max));
  const [server,setServer] = useState(anime ? 'Episodes' : isAnimeLike ? 'Yorozuya' : 'BingeAPI');
  const position = key + ':' + season + ':' + episode;
  const [showPlayers,setShowPlayers] = useState(false);
  const [auto,setAuto] = useState(true);
  const frame = useRef<HTMLIFrameElement>(null);


  const next = type !== 'movie' && episode < max;
  const [start,setStart] = useState(() => saved(position));
  const legacy = !id && !aniId && !anime;
  const [hardSub,setHardSub] = useState(false);
  const [reload,setReload] = useState(0);
  const [failoverNote,setFailoverNote] = useState('');
  const url = (id || aniId) && server === 'MegaPlay' ? megaPlayUrl(episode,dub,id,aniId) :
    aniId && server === 'AniXo' ? aniXoUrl(aniId,episode,dub) :
    id && server === 'MegaVid' ? megaVidUrl(id,episode,dub) :
    aniId && server === 'VidNest' ? vidNestUrl(aniId,episode,dub) :
    solo && server === 'BingeAPI' ? bingeApiUrl('tv',127532,1,episode) :
    solo && server === 'VidSrc' ? embedUrl('tv',127532,1,episode,false,true,0) :
    id && server === 'BingeAPI' ? bingeApiUrl(type,id,season,episode) :
    id && server === 'VixSrc' ? vixSrcUrl(type,id,season,episode) :
    id && server === 'CineSrc' ? cineSrcUrl(type,id,season,episode) :
    id && server === 'JustPlay' ? justPlayUrl(id,episode,dub,hardSub) :
    id ? embedUrl(type,id,season,episode,dub,server === 'VidSrc',start) : '';

  function select(s:number,e:number) {
    setSeason(s);
    setEpisode(e);
    setStart(saved(key + ':' + s + ':' + e));
    remember(key+':season',s);
    remember(key+':episode',e);
  }

  useEffect(() => {
    if (legacy || (server !== 'VidLink' && server !== 'BingeAPI')) return;
    function receive(event:MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      if (server === 'BingeAPI') {
        if (event.origin !== 'https://bingeapi.st' || event.data?.source !== 'bingeapi_player') return;
        if (event.data.event === 'ended') {
          remember(position,0);
          if (auto && next) select(season,episode+1);
        } else if (event.data.event === 'time' && Number.isFinite(event.data.info) && event.data.info >= 0) {
          remember(position,Math.floor(event.data.info));
        } else if (event.data.event === 'error') {
          setServer('VidSrc');
          setFailoverNote('BingeAPI could not load this title — automatically switched to VidSrc.');
        }
        return;
      }
      if (event.origin !== 'https://vidlink.pro' || event.data?.type !== 'PLAYER_EVENT') return;
      const data = event.data.data;
      if (data?.event === 'ended') {
        remember(position,0);
        if (auto && next) select(season,episode+1);
      } else if (Number.isFinite(data?.currentTime) && data.currentTime >= 0) {
        remember(position,Math.floor(data.currentTime));
      }
    }
    window.addEventListener('message',receive);
    return () => window.removeEventListener('message',receive);
  });

  if (story.status === 'upcoming') {
    return (
      <section aria-label="Upcoming release" className="rounded-2xl border border-border bg-surface p-6 text-center">
        <h2 className="font-display text-xl font-semibold">Not released yet</h2>
        <p className="mt-2 text-sm text-muted">
          {story.title} hasn&apos;t aired yet{story.releaseDate ? ` (scheduled ${story.releaseDate})` : story.year ? ` (${story.year})` : ''}. Episodes will appear once it releases.
        </p>
      </section>
    );
  }

  return <div className="space-y-3">
    {(id || aniId || type === 'anime') && <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
      {anime && server === 'Episodes' && <button className="text-xs text-muted underline" aria-expanded={showPlayers}
        onClick={()=>setShowPlayers(!showPlayers)}>{showPlayers ? 'Hide alternate players' : 'Show alternate players'}</button>}
      <div className={anime && server === 'Episodes' && !showPlayers ? 'hidden' : 'flex flex-wrap items-center gap-2 rounded-xl bg-bg/60 p-2.5'}>
        <span className="px-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Server</span>
        {(type === 'anime' ? ['Episodes',...(id || aniId ? ['MegaPlay'] : []),...(aniId ? ['AniXo'] : []),...(id ? ['MegaVid'] : []),...(solo ? ['BingeAPI','VidSrc'] : [])] : isAnimeLike ? ['Yorozuya','BingeAPI','VixSrc','CineSrc','VidSrc','VidLink'] : ['BingeAPI','VixSrc','CineSrc','VidSrc','VidLink']).map(name =>
          <Button key={name} aria-pressed={server === name} variant={server === name ? 'primary':'secondary'} onClick={() => {
            setShowPlayers(false); setServer(name); setFailoverNote(''); setStart(saved(position));
          }}>{serverLabel(name)}</Button>)}
      </div>
      {failoverNote && <p role="status" className="text-xs text-accent">{failoverNote}</p>}
      {solo && server !== 'Episodes' && episode === 1 && <a className="inline-block text-sm text-accent underline" target="_blank" rel="noreferrer"
        href="https://www.crunchyroll.com/watch/G9DUEMW42/im-used-to-it">Watch episode 1 on Crunchyroll</a>}
      {server === 'Episodes' ? <EpisodePicker onlineEnabled={onlineEnabled} story={story} solo={solo} episode={episode} select={n=>select(1,n)} onUseServer={(id || aniId) ? (name)=>{setShowPlayers(false);setServer(name);setFailoverNote('');setStart(saved(position));} : undefined} /> :
      server === 'Yorozuya' ? <div className="space-y-3">
        {type === 'tv' && <div className="flex flex-wrap items-center gap-3 text-sm">
          <Button variant="secondary" disabled={episode <= 1} onClick={() => select(season,episode-1)}>Previous</Button>
          <label>Episode <input className="w-20 rounded bg-bg p-2" type="number" min={1} max={max}
            value={episode} onChange={e => e.target.validity.valid && select(season,+e.target.value || 1)} /></label>
          <Button variant="secondary" disabled={!next} onClick={() => select(season,episode+1)}>Next</Button>
        </div>}
        <AnimePahe key={episode} onlineEnabled={onlineEnabled} story={story} episode={episode} onNext={type === 'tv' && next ? ()=>select(season,episode+1) : undefined} onUseServer={id ? (name)=>{setShowPlayers(false);setServer(name);setFailoverNote('');setStart(saved(position));} : undefined} />
      </div> : !legacy && <>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {type === 'tv' && <label>Season <input className="w-16 rounded bg-bg p-2" type="number" min={1} max={999}
            value={season} onChange={e => e.target.validity.valid && select(+e.target.value || 1,1)} /></label>}
          {type !== 'movie' && <>
            <Button variant="secondary" disabled={episode <= 1} onClick={() => select(season,episode-1)}>Previous</Button>
            <label>Episode <input className="w-20 rounded bg-bg p-2" type="number" min={1} max={max}
              value={episode} onChange={e => e.target.validity.valid && select(season,+e.target.value || 1)} /></label>
            <Button variant="secondary" disabled={!next} onClick={() => select(season,episode+1)}>Next</Button>
            {(server === 'VidLink' || server === 'BingeAPI') && <label><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} /> Auto next</label>}
          </>}
          {type === 'anime' && !(server==='JustPlay' && hardSub) && server !== 'VidSrc' && server !== 'BingeAPI' && <select className="rounded bg-bg p-2" aria-label="Audio" value={dub?'dub':'sub'} onChange={e=>setDub(e.target.value==='dub')}>
            <option value="sub">Subbed</option><option value="dub">Dubbed</option>
          </select>}
        </div>
        <p className="text-xs text-muted">External player. Availability, ads and quality controls depend on {serverLabel(server)}. If playback fails, try another source.</p>
        {server==='JustPlay' && <label className="block text-sm"><input type="checkbox" checked={hardSub} onChange={e=>setHardSub(e.target.checked)} /> Use Pahe subtitles through JustPlay</label>}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">Playback issue?</span>
          <button className="text-accent underline" onClick={()=>setReload(n=>n+1)}>Reload player</button>
          {type === 'anime' && <button className="text-accent underline" onClick={()=>{
            
            setShowPlayers(false); setServer('Episodes');
            setStart(saved(position));
          }}>Back to episodes</button>}
        </div>
        <iframe key={url+reload} ref={frame} title={story.title} src={url}
          referrerPolicy="strict-origin" allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen className="aspect-video w-full rounded-xl bg-black" />
          <a className="inline-block text-xs text-accent underline" target="_blank" rel="noreferrer" href={url}>Player not loading? Open {serverLabel(server)} in a new tab</a>
      </>}
    </div>}
    {legacy && <section aria-label="Online source availability" className="rounded-2xl border border-border bg-surface p-6 text-center">
      <h2 className="font-display text-xl font-semibold">No additional online player available</h2>
      <p className="mt-2 text-sm text-muted">Check the title&apos;s provider links below or select another streaming source above.</p>
      {anime&&<Button className="mt-4" onClick={()=>setServer('Episodes')}>Back to episodes</Button>}
    </section>}
  </div>;
}
