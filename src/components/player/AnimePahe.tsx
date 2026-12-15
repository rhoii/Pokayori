import React, {useEffect, useRef, useState} from 'react';
import type {StoryItem} from '@/types/story';
import {anilistId, aniXoUrl, embedUrl, justPlayUrl, megaPlayUrl, megaVidUrl, providerId, vidNestUrl} from '@/lib/media/providers';
import {VideoControls} from './VideoControls';

type HlsLevel = { height?: number; bitrate?: number };
type Player = {
  loadSource(url:string):void;
  attachMedia(video:HTMLVideoElement):void;
  destroy():void;
  on(event:string, handler:(event:string,data:{fatal?:boolean;levels?:HlsLevel[]})=>void):void;
  levels?: HlsLevel[];
  currentLevel: number;
};
type HlsClass = {new():Player; isSupported():boolean; Events:{ERROR:string; MANIFEST_PARSED?:string}};
let loading:Promise<HlsClass>|undefined;

function loadHls() {
  if (!loading) {
    loading = new Promise<HlsClass>((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://cdn.jsdelivr.net/npm/hls.js@1.7.5/dist/hls.min.js';
      script.crossOrigin='anonymous';
      script.onload=()=>{
        const Hls=(window as Window & {Hls?:HlsClass}).Hls;
        if(Hls?.isSupported()) resolve(Hls);
        else reject(new Error('HLS unavailable'));
      };
      script.onerror=()=>reject(new Error('HLS unavailable'));
      document.head.appendChild(script);
    });
    loading.catch(()=>{loading=undefined;});
  }
  return loading;
}

const PROVIDER_LABELS: Record<string, string> = {
  Anikoto: 'Yorozuya',
  Miruro: 'Shinpachi',
  BingeAPI: 'Sadaharu',
  Online: 'Okita',
};
const displayProvider = (name?: string) => (name && PROVIDER_LABELS[name]) || 'Yorozuya';

type Result = {provider?:string;notice?:string; title:string;link?:string;totalEpisodes?:number;options:{url:string;label:string;hls?:boolean;tracks?:{src:string;label:string}[];intro?:{start:number;end:number}|null;outro?:{start:number;end:number}|null}[]};
type Props={onlineEnabled?:boolean;story:StoryItem;episode:number;onNext?:()=>void;onUseServer?:(server:string)=>void;onTotalEpisodes?:(count:number)=>void;onProgress?:(fraction:number)=>void;onComplete?:()=>void};

export function AnimePahe({story,episode,onNext,onlineEnabled=false,onUseServer,onTotalEpisodes,onProgress,onComplete}:Props) {
  const [result,setResult]=useState<Result>();
  const [index,setIndex]=useState(0);
  const [source,setSource]=useState('auto');
  const [retry,setRetry]=useState(0);
  const [error,setError]=useState('');
  const [auto,setAuto]=useState(true);
  const [levels,setLevels]=useState<{index:number;label:string}[]>([]);
  const [quality,setQuality]=useState(-1);
  const [speed,setSpeed]=useState(1);
  const hlsRef=useRef<Player|null>(null);
  const playerBox=useRef<HTMLDivElement>(null);
  const lastReportedProgress=useRef<number>(-1);
  const [fallbackDub,setFallbackDub]=useState(false);
  const [fallbackPlayer,setFallbackPlayer]=useState<'megaplay'|'anixo'|'megavid'|'vidlink'|'vidnest'|'justplay'|'pahe'>('megaplay');
  const video=useRef<HTMLVideoElement>(null);
  const mal=providerId(story);
  const aniId=anilistId(story);
  const url=result?.options[index]?.url;
  const embedded=url && /^https:\/\/(?:kwik\.(?:si|cx)\/e\/|megaplay\.buzz\/stream\/|anixo\.buzz\/embed\/|megavid\.buzz\/|vidlink\.pro\/anime\/|bingeapi\.st\/embed\/|vidsrc\.sh\/embed\/)/.test(url);
  const bookmark='pokayori:animepahe:'+story.id+':'+episode;

  useEffect(()=>{
    const controller=new AbortController();
    let active=true;
    const timer=setTimeout(()=>controller.abort(),18000);
    const params=new URLSearchParams({title:story.title,year:String(story.year||0),episode:String(episode)});
    const alias=story.alternativeTitles?.[0] || (story.id==='frieren-anime'?'Sousou no Frieren':'');
    if(alias) params.set('alternative',alias);
    const mal=story.mediaType==='anime' ? providerId(story) : null;
    if(mal) params.set('mal',String(mal));
    if(aniId) params.set('ani',String(aniId));
    async function lookup(name:string):Promise<Result> {
      const response=await fetch('/api/animepahe?'+params+'&source='+name,{signal:controller.signal,cache:'no-store'});
      const data=await response.json();
      if(typeof data?.totalEpisodes==='number' && data.totalEpisodes>0) {
        onTotalEpisodes?.(data.totalEpisodes);
        if(episode>data.totalEpisodes) {
          const err=new Error(data?.error || `Only ${data.totalEpisodes} episodes available so far.`);
          (err as Error & {outOfRange?:boolean}).outOfRange=true;
          throw err;
        }
      }
      if(!response.ok || !data || !Array.isArray(data.options) || !data.options.length)
        throw new Error(data?.error || data?.notice || 'No playable episode found');
      return {...data,provider:data.provider || (name==='binge'?'BingeAPI':name==='miruro'?'Miruro':name==='online'?'Online':'Anikoto')};
    }
    let backup:ReturnType<typeof setTimeout>|undefined;
    let stopped=false;
    async function run() {
      try {
        if(source!=='auto') {
          const data=await lookup(source);
          if(active) {
            setResult(data);
            if(typeof data.totalEpisodes==='number'&&data.totalEpisodes>0) onTotalEpisodes?.(data.totalEpisodes);
          }
          return;
        }
        let data: Result;
        try {
          data = await lookup('anikoto');
        } catch (primaryErr) {
          if ((primaryErr as {outOfRange?:boolean})?.outOfRange) {
            return;
          }
          try {
            data = await lookup('miruro');
          } catch {
            try {
              data = await lookup('binge');
            } catch (secondaryErr) {
              if (onlineEnabled) {
                data = await lookup('online');
              } else {
                throw new AggregateError(
                  [primaryErr, secondaryErr],
                  'No playable source found'
                );
              }
            }
          }
        }
        if(active) {
          setResult(data);
          if(typeof data.totalEpisodes==='number'&&data.totalEpisodes>0) onTotalEpisodes?.(data.totalEpisodes);
        }
      } catch(reason) {
        if(active) setError(controller.signal.aborted?'Lookup timed out.':
          reason instanceof AggregateError ? reason.errors.map((e,i)=>['Yorozuya','Sadaharu','Okita'][i]+': '+e.message).join(' / ') :
          reason instanceof Error ? reason.message : 'Lookup failed');
      } finally {
        stopped=true;clearTimeout(timer);clearTimeout(backup);controller.abort();
      }
    }
    void run();
    return ()=>{active=false;stopped=true;clearTimeout(timer);clearTimeout(backup);controller.abort();};
  },[story,episode,retry,source,onlineEnabled]);

  useEffect(()=>{
    const element=video.current;
    if(!element || !url || embedded || !result) return;
    let player:Player|undefined;
    let closed=false;
    const fail=()=>{
      if(closed) return;
      closed=true;
      if(index+1<result.options.length) setIndex(index+1);
      else if(source==='auto') {
        setSource(result.provider==='AnimeGG'?'animepahe':'animegg');
        setResult(undefined); setIndex(0);
      } else setError('The available streams could not start.');
    };
    const timer=setTimeout(fail,18000);
    const syncLevels=()=>{
      const raw=player?.levels || [];
      if(!raw.length) return;
      setLevels(raw.map((lvl,i)=>({
        index:i,
        label:lvl.height ? `${lvl.height}p` : lvl.bitrate ? `${Math.round(lvl.bitrate/1000)}k` : `Level ${i+1}`
      })));
    };
    const ready=()=>{clearTimeout(timer);syncLevels();};
    element.addEventListener('loadedmetadata',ready);
    element.addEventListener('error',fail);
    if(result.options[index].hls || /\.m3u8(?:[?#]|$)/i.test(url)) {
      loadHls().then(Hls=>{
        if(closed) return;
        player=new Hls();
        hlsRef.current=player;
        player.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal) fail();});
        player.on(Hls.Events.MANIFEST_PARSED || 'hlsManifestParsed',(_,data)=>{
          const raw=data.levels || player?.levels || [];
          if(raw.length) {
            setLevels(raw.map((lvl,i)=>({
              index:i,
              label:lvl.height ? `${lvl.height}p` : lvl.bitrate ? `${Math.round(lvl.bitrate/1000)}k` : `Level ${i+1}`
            })));
            setQuality(-1);
          }
        });
        player.on('hlsLevelLoaded',syncLevels);
        player.on('hlsLevelSwitched',syncLevels);
        player.loadSource(url);
        player.attachMedia(element);
      }).catch(()=>{
        if(closed) return;
        if(element.canPlayType('application/vnd.apple.mpegurl')) element.src=url;
        else fail();
      });
    } else element.src=url;
    return ()=>{
      closed=true;
      clearTimeout(timer);
      element.removeEventListener('loadedmetadata',ready);
      element.removeEventListener('error',fail);
      hlsRef.current=null;
      setLevels([]);
      player?.destroy();
      element.removeAttribute('src');
    };
  },[url,index,embedded,result,source]);

  useEffect(()=>{
    if(video.current) video.current.playbackRate=speed;
  },[speed,url]);

  if(error && story.mediaType==='movie' && onUseServer) {
    onUseServer('BingeAPI');
    return null;
  }
  if(error && mal) {
    const active=fallbackPlayer==='anixo' && !aniId ? 'megaplay' : fallbackPlayer==='vidnest' && !aniId ? 'megaplay' : fallbackPlayer;
    const playerUrl=active==='megaplay' ? megaPlayUrl(episode,fallbackDub,mal,aniId) :
      active==='anixo' && aniId ? aniXoUrl(aniId,episode,fallbackDub) :
      active==='megavid' ? megaVidUrl(mal,episode,fallbackDub) :
      active==='vidlink' ? embedUrl('anime',mal,1,episode,fallbackDub,false,0) :
      active==='vidnest' && aniId ? vidNestUrl(aniId,episode,fallbackDub) :
      justPlayUrl(mal,episode,fallbackDub,active==='pahe');
    const activeLabel=active==='megaplay' ? 'Gintoki' : active==='anixo' ? 'Shinpachi' : 'Kagura';
    return <div className="flex flex-col gap-3">
      <div className="order-last flex flex-wrap items-center gap-2 rounded-xl border border-border bg-bg/60 px-3 py-2 text-xs">
        <span className="rounded-full bg-accent/15 px-2.5 py-1 font-semibold text-accent">Auto-switched to {activeLabel}</span>
        <button type="button" className={`rounded-lg px-2.5 py-1 ${active==='megaplay' ? 'bg-accent font-semibold text-black' : 'bg-surface hover:text-accent'}`}
          onClick={()=>setFallbackPlayer('megaplay')}>Gintoki</button>
        {aniId && <button type="button" className={`rounded-lg px-2.5 py-1 ${active==='anixo' ? 'bg-accent font-semibold text-black' : 'bg-surface hover:text-accent'}`}
          onClick={()=>setFallbackPlayer('anixo')}>Shinpachi</button>}
        <button type="button" className={`rounded-lg px-2.5 py-1 ${active==='megavid' ? 'bg-accent font-semibold text-black' : 'bg-surface hover:text-accent'}`}
          onClick={()=>setFallbackPlayer('megavid')}>Kagura</button>
        {onUseServer && story.id==='solo-leveling-anime' && <>
          <button type="button" className="rounded-lg bg-surface px-2.5 py-1 hover:text-accent" onClick={()=>onUseServer('BingeAPI')}>Sadaharu</button>
          <button type="button" className="rounded-lg bg-surface px-2.5 py-1 hover:text-accent" onClick={()=>onUseServer('VidSrc')}>Hijikata</button>
        </>}
        <select aria-label="Audio" className="rounded-lg bg-surface px-2 py-1 text-xs" value={fallbackDub?'dub':'sub'} onChange={e=>setFallbackDub(e.target.value==='dub')}>
          <option value="sub">Subbed</option><option value="dub">Dubbed</option>
        </select>
        <button type="button" className="ml-auto text-accent underline" onClick={()=>{
          setSource('auto');setIndex(0);setResult(undefined);setError('');setRetry(n=>n+1);
        }}>Retry sources</button>
      </div>
      <iframe key={playerUrl} src={playerUrl} title={story.title} referrerPolicy="strict-origin"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen className="aspect-video w-full rounded-xl bg-black"/>
    </div>;
  }
  if(error) return <div role="status" className="flex aspect-video flex-col items-center justify-center rounded-xl border border-border bg-surface p-6 text-center text-sm text-ink">
    <strong className="font-display text-base">Episode {episode} could not load</strong><details open className="my-2 max-w-full break-words text-xs text-muted"><summary className="cursor-pointer">Source details</summary>{error}</details>
    <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
      {onUseServer && aniId && <button type="button" className="rounded-lg bg-accent px-3 py-2 font-semibold text-black" onClick={()=>onUseServer('MegaPlay')}>Play with Gintoki</button>}
      <select className="rounded-lg border border-border bg-bg p-2 text-ink" aria-label="Streaming source" value={source} onChange={e=>{
        setSource(e.target.value);setIndex(0);setResult(undefined);setError('');
      }}>
        <option value="auto">Automatic (Yorozuya)</option>{onlineEnabled && <option value="online">Okita</option>}<option value="anikoto">Yorozuya (Ad-free HLS)</option><option value="miruro">Shinpachi (Miruro HLS)</option><option value="binge">Sadaharu (Ad-free)</option>
      </select>
      <button type="button" className="text-accent underline" onClick={()=>{
        setSource('auto');setIndex(0);setResult(undefined);setError('');setRetry(n=>n+1);
      }}>Retry sources</button>
    </div>
  </div>;
  if(result && !url) return <div className="text-sm text-muted" role="status">
    {result.notice || 'The episode was listed but no playable stream was returned.'}
  </div>;
  if(!result || !url) return (
    <div
      role="status"
      aria-label={`Loading episode ${episode}`}
      className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-border bg-surface px-6 text-center"
    >
      <div className="relative z-10 flex flex-col items-center gap-3.5">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-border border-t-accent" />
        <div className="space-y-1">
          <p className="font-display text-base font-medium text-ink line-clamp-1">
            {story.title}
          </p>
          <p className="text-xs tracking-wide text-muted">
            Preparing <span className="font-medium text-accent">Episode {episode}</span>…
          </p>
        </div>
      </div>
    </div>
  );
  return <div className="flex flex-col gap-3">
    <div className="order-last flex flex-wrap items-center gap-3 text-sm">
            <strong>{displayProvider(result.provider)}</strong>
      <select aria-label="Streaming source" className="rounded-lg bg-bg p-2" value={source} onChange={e=>{
        setSource(e.target.value); setResult(undefined); setIndex(0);
      }}>
        <option value="auto">Automatic (Yorozuya)</option>{onlineEnabled && <option value="online">Okita</option>}<option value="anikoto">Yorozuya (Ad-free HLS)</option><option value="miruro">Shinpachi (Miruro HLS)</option><option value="binge">Sadaharu (Ad-free)</option>
      </select>
      <select aria-label="Quality and audio" className="max-w-full rounded-lg bg-bg p-2" value={index} onChange={e=>setIndex(+e.target.value)}>
        {result.options.map((item,i)=><option key={`${item.label}:${item.url}:${i}`} value={i}>{item.label}</option>)}
      </select>
      {!embedded && onNext && <label><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/> Auto next</label>}
    </div>
    {embedded ? <iframe src={url} title={result.title} referrerPolicy="strict-origin" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen className="aspect-video w-full rounded-xl bg-black"/> :
      <div ref={playerBox} style={{containerType:'inline-size'}} className="group relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-black">
        <video ref={video} src={!(result.options[index].hls || /\.m3u8(?:[?#]|$)/i.test(url)) ? url : undefined} crossOrigin={result.options[index].tracks?.length?'anonymous':undefined} key={url} playsInline preload="metadata" className="h-full w-full object-contain"
          onClick={e=>{const v=e.currentTarget; if(v.paused) void v.play().catch(()=>{}); else v.pause();}}
          onLoadedMetadata={e=>{
            try {
              const time=Number(localStorage.getItem(bookmark));
              if(time>0 && time<e.currentTarget.duration) e.currentTarget.currentTime=time;
            } catch {}
          }}
          onTimeUpdate={e=>{
            const v=e.currentTarget;
            if(!v.ended && v.currentTime>0) {
              try {localStorage.setItem(bookmark,String(Math.floor(v.currentTime)));} catch {}
              if(onProgress && v.currentTime>=3 && Number.isFinite(v.duration) && v.duration>0) {
                const frac=v.currentTime/v.duration;
                if(Math.abs(frac-lastReportedProgress.current)>=0.03 || frac>=0.85) {
                  lastReportedProgress.current=frac;
                  onProgress(frac);
                }
              }
            }
          }}
          onEnded={()=>{try{localStorage.removeItem(bookmark);}catch{} onComplete?.(); if(auto) onNext?.();}}>
          {result.options[index].tracks?.map((track,i)=><track key={track.src} kind="subtitles" src={track.src} label={track.label} srcLang={/^en/i.test(track.label)?'en':'und'} default={i===0}/>)}
        </video>
        <VideoControls
          srcKey={url}
          videoRef={video}
          containerRef={playerBox}
          levels={levels}
          getLevels={()=>(hlsRef.current?.levels || []).map((lvl,i)=>({
            index:i,
            label:lvl.height ? `${lvl.height}p` : lvl.bitrate ? `${Math.round(lvl.bitrate/1000)}k` : `Level ${i+1}`
          }))}
          quality={quality}
          onQualityChange={next=>{setQuality(next); if(hlsRef.current) hlsRef.current.currentLevel=next;}}
          speed={speed}
          onSpeedChange={setSpeed}
          tracks={result.options[index].tracks || []}
          options={result.options}
          selectedOption={index}
          onSelectOption={setIndex}
          autoNext={onNext ? auto : undefined}
          onAutoNextChange={onNext ? setAuto : undefined}
          intro={result.options[index].intro}
          outro={result.options[index].outro}
        />
      </div>}
  </div>;
}

