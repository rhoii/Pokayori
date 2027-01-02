import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {StoryItem} from '@/types/story';
import {getEpisodeStates} from '@/lib/media/watched';
import {anilistId, aniXoUrl, embedUrl, justPlayUrl, megaPlayUrl, megaVidUrl, providerId, vidNestUrl} from '@/lib/media/providers';
import {
  clearBookmarkSeconds,
  createBookmarkWriter,
  loadPlayerPrefs,
  readBookmarkSeconds,
  savePlayerPrefs,
  type PlaybackState,
} from '@/lib/media/playerPrefs';
import {VideoControls} from './VideoControls';
import { Select } from '@/components/ui/Select';
import { PlayerLoadingVisual } from './PlayerLoadingVisual';
import { isTimeBuffered } from './animeBuffering';
import { defaultMiruroStreamIndex } from './miruroStreamSelection';

type HlsLevel = { height?: number; bitrate?: number };
type Player = {
  loadSource(url:string):void;
  attachMedia(video:HTMLVideoElement):void;
  destroy():void;
  startLoad?: () => void;
  recoverMediaError?: () => void;
  on(event:string, handler:(event:string,data:{fatal?:boolean;type?:string;levels?:HlsLevel[];level?:number})=>void):void;
  levels?: HlsLevel[];
  currentLevel: number;
};
type HlsClass = {
  new(config?:Record<string,unknown>):Player;
  isSupported():boolean;
  Events:{ERROR:string; MANIFEST_PARSED?:string};
  ErrorTypes?: { NETWORK_ERROR?: string; MEDIA_ERROR?: string };
};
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

function subtitleLanguage(label: string) {
  if (/^en(?:glish)?(?:\b|[-_])/i.test(label)) return 'en';
  if (/^(?:ja|jpn|japanese)(?:\b|[-_])/i.test(label)) return 'ja';
  return 'und';
}

const PROVIDER_LABELS: Record<string, string> = {
  Anikoto: 'Yorozuya',
  anikoto: 'Yorozuya',
  Miruro: 'Shinpachi',
  miruro: 'Shinpachi',
  'authorized-hls': 'Authorized HLS',
  'Authorized HLS': 'Authorized HLS',
  BingeAPI: 'Sadaharu',
  binge: 'Sadaharu',
  Online: 'Okita',
  online: 'Okita',
};
const displayProvider = (name?: string) => (name && PROVIDER_LABELS[name]) || 'Yorozuya';
const isHlsOption = (option?: Result['options'][number]) => Boolean(
  option && (option.hls || /\.m3u8(?:[?#]|$)/i.test(option.url))
);
const PER_PROVIDER_TIMEOUT_MS = 12_000;
const OVERALL_DEADLINE_MS = 28_000;

type AttemptDiagnostic = {
  provider: string;
  ok: boolean;
  durationMs: number;
  code?: string;
  message?: string;
};

type Result = {provider?:string;sourceKey?:string;notice?:string; title:string;link?:string;totalEpisodes?:number;options:{url:string;label:string;hls?:boolean;tracks?:{src:string;label:string}[];subtitleScope?:'stream'|'watch';subtitleReferer?:string;intro?:{start:number;end:number}|null;outro?:{start:number;end:number}|null}[]};
export interface AnimePlaybackSnapshot {
  providerLabel: string;
  sourceKey?: string;
  activeOptionLabel?: string;
  hasSub: boolean;
  hasDub: boolean;
  audio: 'sub' | 'dub';
  embedded: boolean;
  options: { label: string; url: string }[];
  selectOption: (idx: number) => void;
  retry?: () => void;
}

type Props={
  onlineEnabled?:boolean;
  authorizedEnabled?:boolean;
  story:StoryItem;
  episode:number;
  preferredSource?:string;
  preferredAudio?:'sub'|'dub';
  sourceOptions?: Array<{ value: string; label: string; disabled?: boolean }>;
  activeSourceValue?: string;
  activeSourceLabel?: string;
  onSourceChange?: (value: string) => void;
  onAudioChange?: (audio: 'sub' | 'dub') => void;
  autoNext?:boolean;
  onAutoNextChange?:(next:boolean)=>void;
  autoplay?:boolean;
  onAutoplayChange?:(next:boolean)=>void;
  dimLights?:boolean;
  onDimLightsChange?:(next:boolean)=>void;
  hideInlineSettings?:boolean;
  onPlaybackSnapshot?:(snapshot:AnimePlaybackSnapshot | null)=>void;
  onNext?:()=>void;
  onUseServer?:(server:string)=>void;
  onTotalEpisodes?:(count:number)=>void;
  onProgress?:(fraction:number, seconds:number, duration:number, observedAt:number)=>void;
  onComplete?:()=>void;
  theaterMode?:boolean;
  onToggleTheater?:()=>void;
};

export function AnimePahe({
  story,
  episode,
  preferredSource='auto',
  preferredAudio,
  sourceOptions,
  activeSourceValue,
  activeSourceLabel,
  onSourceChange,
  onAudioChange,
  autoNext:controlledAutoNext,
  onAutoNextChange:onControlledAutoNextChange,
  autoplay:controlledAutoplay,
  onAutoplayChange:onControlledAutoplayChange,
  dimLights:controlledDimLights,
  onDimLightsChange:onControlledDimLightsChange,
  hideInlineSettings=false,
  onPlaybackSnapshot,
  onNext,
  onlineEnabled=false,
  authorizedEnabled=false,
  onUseServer,
  onTotalEpisodes,
  onProgress,
  onComplete,
  theaterMode=false,
  onToggleTheater,
}:Props) {
  const initialPrefs=useRef(loadPlayerPrefs());
  const [result,setResult]=useState<Result>();
  const [index,setIndex]=useState(0);
  const [source,setSource]=useState(preferredSource);
  const lastPreferredSource=useRef(preferredSource);
  const [retry,setRetry]=useState(0);
  const [error,setError]=useState('');
  const [diagnostics,setDiagnostics]=useState<AttemptDiagnostic[]>([]);
  const [failedSources,setFailedSources]=useState<string[]>([]);
  const [playbackState,setPlaybackState]=useState<PlaybackState>('resolving');
  const startupStartedAt=useRef<number|null>(null);
  const startupKey=useRef('');
  const [startupResolutionMs,setStartupResolutionMs]=useState<number|null>(null);
  const [startupFirstFrameMs,setStartupFirstFrameMs]=useState<number|null>(null);
  const [internalAuto,setInternalAuto]=useState(initialPrefs.current.autoNext);
  const [internalAutoplay,setInternalAutoplay]=useState(initialPrefs.current.autoplay);
  const auto = controlledAutoNext !== undefined ? controlledAutoNext : internalAuto;
  const autoplay = controlledAutoplay !== undefined ? controlledAutoplay : internalAutoplay;
  const [levels,setLevels]=useState<{index:number;label:string}[]>([]);
  const [quality,setQuality]=useState(-1);
  const [activeQualityLabel,setActiveQualityLabel]=useState<string|undefined>(undefined);
  const [speed,setSpeed]=useState(initialPrefs.current.speed);
  const [videoReady,setVideoReady]=useState(false);
  const [buffering,setBuffering]=useState(false);
  const seekNeedsPlaybackRef=useRef(false);
  const [subtitlePreference,setSubtitlePreference]=useState<string|null|undefined>(undefined);
  const [internalDimLights,setInternalDimLights]=useState(false);
  const dimLights = controlledDimLights !== undefined ? controlledDimLights : internalDimLights;
  const setDimLights = (next:boolean | ((prev:boolean)=>boolean)) => {
    const resolved = typeof next === 'function' ? next(dimLights) : next;
    if (onControlledDimLightsChange) onControlledDimLightsChange(resolved);
    else setInternalDimLights(resolved);
  };
  const [resumePromptSec,setResumePromptSec]=useState(0);
  const hlsRef=useRef<Player|null>(null);
  const playerBox=useRef<HTMLDivElement>(null);
  const bookmark='pokayori:animepahe:'+story.id+':'+episode;
  const lastReportedSeconds=useRef<number>(-1);
  const lastPlayback=useRef<{seconds:number;duration:number;observedAt:number}|null>(null);
  const activity=useRef<{time:number;at:number}|null>(null);
  const reportPlayback=()=> {
    const v=video.current;
    if(!v || !onProgress || !activity.current || !Number.isFinite(v.duration) || v.duration<=0 || v.currentTime<1 || v.ended) return;
    lastReportedSeconds.current=v.currentTime;
    lastPlayback.current={seconds:v.currentTime,duration:v.duration,observedAt:activity.current.at};
    try { localStorage.setItem(bookmark,String(Math.floor(v.currentTime))); } catch {}
    onProgress(v.currentTime/v.duration,v.currentTime,v.duration,activity.current.at);
  };
  const reportPlaybackRef=useRef(reportPlayback);
  reportPlaybackRef.current=reportPlayback;
  useEffect(()=>{
    const flush=()=>reportPlaybackRef.current();
    window.addEventListener('pagehide',flush);
    return ()=>{
      window.removeEventListener('pagehide',flush);
      const last=lastPlayback.current;
      if(last && onProgressRef.current) {
        try { localStorage.setItem(bookmark,String(Math.floor(last.seconds))); } catch {}
        onProgressRef.current(last.seconds/last.duration,last.seconds,last.duration,last.observedAt);
      }
      lastPlayback.current=null;
      activity.current=null;
      lastReportedSeconds.current=-1;
    };
  },[bookmark]);
  const onProgressRef=useRef(onProgress);
  onProgressRef.current=onProgress;
  const preservedTimeRef=useRef<number>(0);
  const onTotalEpisodesRef=useRef(onTotalEpisodes);
  onTotalEpisodesRef.current=onTotalEpisodes;
  const failedSourcesRef=useRef(failedSources);
  failedSourcesRef.current=failedSources;
  const preferredAudioRef=useRef(preferredAudio);
  preferredAudioRef.current=preferredAudio;
  const onlineEnabledRef=useRef(onlineEnabled);
  onlineEnabledRef.current=onlineEnabled;
  const [fallbackDub,setFallbackDub]=useState(false);
  const [fallbackPlayer,setFallbackPlayer]=useState<'megaplay'|'anixo'|'megavid'|'vidlink'|'vidnest'|'justplay'|'pahe'>('megaplay');
  const video=useRef<HTMLVideoElement>(null);
  const mal=providerId(story);
  const aniId=anilistId(story);
  const activeFallback = (fallbackPlayer === 'anixo' || fallbackPlayer === 'vidnest') && !aniId ? 'megaplay' : fallbackPlayer;
  const fallbackLabel = activeFallback === 'megaplay' ? 'Gintoki' : activeFallback === 'anixo' ? 'Okita' : 'Kagura';
  const fallbackAudio = hideInlineSettings ? preferredAudio === 'dub' : fallbackDub;
  const url=result?.options[index]?.url;
  const embedded=url && /^https:\/\/(?:kwik\.(?:si|cx)\/e\/|megaplay\.buzz\/stream\/|anixo\.buzz\/embed\/|megavid\.buzz\/|vidlink\.pro\/anime\/|bingeapi\.st\/embed\/|vidsrc\.sh\/embed\/)/.test(url);
  const writeBookmark=useMemo(()=>createBookmarkWriter(bookmark,5),[bookmark]);

  const handleSelectOption=(nextIndex:number)=>{
    if(video.current && Number.isFinite(video.current.currentTime) && video.current.currentTime>3) {
      preservedTimeRef.current=video.current.currentTime;
    }
    setIndex(nextIndex);
  };

  useEffect(()=>{
    if(lastPreferredSource.current === preferredSource) return;
    lastPreferredSource.current = preferredSource;
    if(video.current && Number.isFinite(video.current.currentTime) && video.current.currentTime>3) {
      preservedTimeRef.current=video.current.currentTime;
    }
    setFailedSources([]);
    setIndex(0);
    setResult(undefined);
    setError('');
    setSource(preferredSource);
  },[preferredSource]);

  const lastAppliedAudioRef=useRef<'sub'|'dub'|undefined>(undefined);
  useEffect(()=>{
    if(!preferredAudio || !result?.options?.length) return;
    // Only auto-switch when user explicitly toggles Sub/Dub or explicitly prefers Dub on load
    if(lastAppliedAudioRef.current === preferredAudio && preferredAudio === 'sub') return;
    lastAppliedAudioRef.current = preferredAudio;
    const wantDub = preferredAudio === 'dub';
    if (result.options[index] && /dub/i.test(result.options[index].label) === wantDub) return;
    const matchIdx = result.options.findIndex((o) => /dub/i.test(o.label) === wantDub);
    if(matchIdx >= 0) {
      if(video.current && Number.isFinite(video.current.currentTime) && video.current.currentTime>3) {
        preservedTimeRef.current=video.current.currentTime;
      }
      setIndex(matchIdx);
    }
  },[preferredAudio,result,index]);

  const handleSpeedChange=(nextSpeed:number)=>{
    setSpeed(nextSpeed);
    savePlayerPrefs({speed:nextSpeed});
  };

  const handleAutoNextChange=(nextAuto:boolean)=>{
    if (onControlledAutoNextChange) onControlledAutoNextChange(nextAuto);
    else setInternalAuto(nextAuto);
    savePlayerPrefs({autoNext:nextAuto});
  };

  const handleAutoplayChange=(nextAutoplay:boolean)=>{
    if (onControlledAutoplayChange) onControlledAutoplayChange(nextAutoplay);
    else setInternalAutoplay(nextAutoplay);
    savePlayerPrefs({autoplay:nextAutoplay});
  };

  const onPlaybackSnapshotRef=useRef(onPlaybackSnapshot);
  onPlaybackSnapshotRef.current=onPlaybackSnapshot;
  const retrySources = useCallback(() => {
    setSource(preferredSource);
    setFailedSources([]);
    setIndex(0);
    setResult(undefined);
    setError('');
    setRetry((n) => n + 1);
  }, [preferredSource]);

  useEffect(()=>{
    if (error && mal && story.mediaType !== 'movie') {
      onPlaybackSnapshotRef.current?.({
        providerLabel: fallbackLabel,
        hasSub: true,
        hasDub: true,
        audio: fallbackAudio ? 'dub' : 'sub',
        embedded: true,
        options: [],
        selectOption: () => {},
        retry: retrySources,
      });
      return;
    }
    if(!result?.options?.length) {
      onPlaybackSnapshotRef.current?.(null);
      return;
    }
    const hasDub = result.options.some((o) => /dub/i.test(o.label));
    const hasSub = result.options.some((o) => !/dub/i.test(o.label));
    onPlaybackSnapshotRef.current?.({
      providerLabel: displayProvider(result.provider),
      sourceKey: result.sourceKey,
      activeOptionLabel: result.options[index]?.label,
      hasSub,
      hasDub,
      audio: /dub/i.test(result.options[index]?.label ?? '') ? 'dub' : 'sub',
      embedded: Boolean(embedded),
      options: result.options.map((o) => ({ label: o.label, url: o.url })),
      selectOption: handleSelectOption,
    });
  },[result, index, embedded, error, mal, story.mediaType, fallbackLabel, fallbackAudio, retrySources]);

  useEffect(() => {
    if(error && story.mediaType === 'movie') onUseServer?.('BingeAPI');
  }, [error, story.mediaType, onUseServer]);

  // Warm HLS.js while the source API is resolving so script download doesn't
  // start only after the provider has already returned an HLS playlist.
  useEffect(()=>{
    if(source==='auto' || source==='anikoto' || source==='miruro' || source==='authorized-hls') {
      void loadHls().catch(()=>{});
    }
  },[source]);

  const skipMetadataKey=useRef('');
  useEffect(()=>{
    const current=result;
    if((current?.provider!=='Anikoto' && current?.provider!=='Miruro') || !mal || !current.options.some(option=>!option.intro || !option.outro)) return;
    const urls=current.options.map(option=>option.url).join('|');
    const key=`${story.id}:${episode}:${source}:${retry}:${urls}`;
    if(skipMetadataKey.current===key) return;
    skipMetadataKey.current=key;
    const controller=new AbortController();
    const params=new URLSearchParams({
      title:story.title,
      year:String(story.year||0),
      episode:String(episode),
      mal:String(mal),
      source:'anikoto',
      skipTimes:'1',
    });
    void fetch(`/api/animepahe?${params}`,{signal:controller.signal,cache:'no-store'})
      .then(async(response)=>response.ok ? response.json() : null)
      .then((data:{intro?:{start:number;end:number}|null;outro?:{start:number;end:number}|null}|null)=>{
        if(!data || controller.signal.aborted) return;
        setResult((previous)=>previous && previous.sourceKey===current.sourceKey &&
          previous.options.map(option=>option.url).join('|')===urls
          ? {...previous,options:previous.options.map(option=>({
            ...option,
            intro:option.intro ?? data.intro ?? null,
            outro:option.outro ?? data.outro ?? null,
          }))}
          : previous);
      })
      .catch(()=>{});
    return ()=>controller.abort();
  },[result,story.id,story.title,story.year,episode,source,retry,mal]);

  useEffect(()=>{
    const measurementKey=`${story.id}:${episode}:${source}:${retry}`;
    if(startupKey.current!==measurementKey) {
      startupKey.current=measurementKey;
      startupStartedAt.current=performance.now();
      setStartupResolutionMs(null);
      setStartupFirstFrameMs(null);
    }
    const masterController=new AbortController();
    let active=true;
    const deadlineAt=Date.now()+OVERALL_DEADLINE_MS;
    const params=new URLSearchParams({
      title:story.title,
      year:String(story.year||0),
      episode:String(episode),
      mediaType:story.mediaType,
      storyId:story.id,
    });
    const alias=story.alternativeTitles?.[0] || (story.id==='frieren-anime'?'Sousou no Frieren':'');
    if(alias) params.set('alternative',alias);
    const malId=story.mediaType==='anime' ? providerId(story) : null;
    if(malId) params.set('mal',String(malId));
    if(aniId) params.set('ani',String(aniId));

    async function lookup(name:string, force:boolean, parentSignal:AbortSignal=masterController.signal):Promise<Result> {
      const remaining=deadlineAt-Date.now();
      if(remaining<=250) {
        const err=new Error('Overall resolution deadline reached');
        err.name='TimeoutError';
        throw err;
      }
      const perProviderController=new AbortController();
      const onParentAbort=()=>perProviderController.abort();
      if(parentSignal.aborted) perProviderController.abort();
      else parentSignal.addEventListener('abort',onParentAbort,{once:true});
      const budget=Math.min(PER_PROVIDER_TIMEOUT_MS,remaining);
      const timer=setTimeout(()=>perProviderController.abort(),budget);
      try {
        const extra=force?'&force=1':'';
        const response=await fetch('/api/animepahe?'+params+'&source='+name+extra,{
          signal:perProviderController.signal,
          cache:'no-store',
        });
        const data=await response.json().catch(()=>null);
        if(typeof data?.totalEpisodes==='number' && data.totalEpisodes>0) {
          onTotalEpisodesRef.current?.(data.totalEpisodes);
          if(episode>data.totalEpisodes) {
            const err=new Error(data?.error || `Only ${data.totalEpisodes} episodes available so far.`);
            (err as Error & {outOfRange?:boolean}).outOfRange=true;
            throw err;
          }
        }
        if(name==='binge' && story.mediaType==='anime' && data?.mediaType && data.mediaType!=='anime') {
          const err=new Error('No anime source available from Sadaharu');
          (err as Error & {code?:string}).code='ANIME_MEDIA_MISMATCH';
          throw err;
        }
        if(!response.ok || !data || !Array.isArray(data.options) || !data.options.length) {
          const err=new Error(
            name==='binge' && story.mediaType==='anime'
              ? 'No anime source available from Sadaharu'
              : (data?.error || data?.notice || 'No playable episode found')
          );
          (err as Error & {code?:string}).code=data?.code || (response.ok ? 'EMPTY_OPTIONS' : `HTTP_${response.status}`);
          throw err;
        }
        return {
          ...data,
          sourceKey:name,
          provider:data.provider || (name==='binge'?'BingeAPI':name==='miruro'?'Miruro':name==='online'?'Online':'Anikoto'),
        };
      } catch(err) {
        if(perProviderController.signal.aborted && !masterController.signal.aborted) {
          const timeoutErr=new Error('Timed out');
          timeoutErr.name='TimeoutError';
          (timeoutErr as Error & {code?:string}).code='TIMEOUT';
          throw timeoutErr;
        }
        throw err;
      } finally {
        clearTimeout(timer);
        parentSignal.removeEventListener('abort',onParentAbort);
      }
    }

    async function run() {
      const attempts: AttemptDiagnostic[] = [];
      const autoChain = story.mediaType === 'anime'
        ? ['anikoto', 'miruro', ...(onlineEnabled ? ['online'] : [])]
        : ['anikoto', 'miruro', 'binge', ...(onlineEnabled ? ['online'] : [])];
      const chain = source !== 'auto'
        ? [source]
        : autoChain.filter(p => !failedSources.includes(p));

      if(!chain.length) {
        if(active) {
          setError('All available streaming sources failed to play this episode.');
        }
        return;
      }

      let resolved:Result|undefined;
      if(source==='auto' && chain.length>1) {
        const raceController=new AbortController();
        const abortRace=()=>raceController.abort();
        masterController.signal.addEventListener('abort',abortRace,{once:true});
        let staggerTimer:ReturnType<typeof setTimeout>|undefined;
        try {
          resolved=await new Promise<Result|undefined>((resolve)=>{
            let nextCandidate=0;
            let inFlight=0;
            let finished=false;
            const stopOnAbort=()=>{
              if(finished) return;
              finished=true;
              resolve(undefined);
            };
            raceController.signal.addEventListener('abort',stopOnAbort,{once:true});
            const launchNext=()=>{
              if(finished || nextCandidate>=chain.length) return;
              if(staggerTimer) clearTimeout(staggerTimer);
              staggerTimer=undefined;
              const name=chain[nextCandidate++];
              inFlight+=1;
              const startedAt=Date.now();
              void lookup(name,retry>0,raceController.signal).then((data)=>{
                const wantDub = preferredAudioRef.current === 'dub';
                const hasWantedAudio = data.options.some((o) => /dub/i.test(o.label) === wantDub);
                if (!wantDub && !hasWantedAudio) {
                  throw new Error('No subbed stream available from this source');
                }
                attempts.push({provider:displayProvider(name),ok:true,durationMs:Date.now()-startedAt});
                if(finished) return;
                finished=true;
                raceController.abort();
                resolve(data);
              }).catch((reason)=>{
                if(finished) return;
                inFlight-=1;
                if(!masterController.signal.aborted) {
                  const msg=reason instanceof Error ? reason.message : 'Lookup failed';
                  const code=(reason as {code?:string})?.code || (reason instanceof Error && reason.name==='TimeoutError' ? 'TIMEOUT' : 'FAILED');
                  attempts.push({provider:displayProvider(name),ok:false,durationMs:Date.now()-startedAt,code,message:msg});
                }
                if(masterController.signal.aborted) {
                  finished=true;
                  resolve(undefined);
                } else if(nextCandidate<chain.length) {
                  launchNext();
                } else if(inFlight===0) {
                  finished=true;
                  resolve(undefined);
                }
              });
              if(nextCandidate<chain.length && !staggerTimer) {
                staggerTimer=setTimeout(launchNext,650);
              }
            };
            launchNext();
          });
        } finally {
          if(staggerTimer) clearTimeout(staggerTimer);
          raceController.abort();
          masterController.signal.removeEventListener('abort',abortRace);
        }
      } else {
        const name=chain[0];
        const startedAt=Date.now();
        try {
          resolved=await lookup(name,source!=='auto' || retry>0);
          attempts.push({provider:displayProvider(name),ok:true,durationMs:Date.now()-startedAt});
        } catch(reason) {
          if(masterController.signal.aborted) return;
          if((reason as {outOfRange?:boolean})?.outOfRange) return;
          const msg=reason instanceof Error ? reason.message : 'Lookup failed';
          const code=(reason as {code?:string})?.code || (reason instanceof Error && reason.name==='TimeoutError' ? 'TIMEOUT' : 'FAILED');
          attempts.push({provider:displayProvider(name),ok:false,durationMs:Date.now()-startedAt,code,message:msg});
        }
      }

      if(!active || masterController.signal.aborted) return;
      if(resolved) {
        setDiagnostics(attempts);
        const resolvedSource=resolved.sourceKey || source;
        setStartupResolutionMs(Math.round(performance.now()-(startupStartedAt.current ?? performance.now())));
        const wantDub = preferredAudioRef.current === 'dub';
        const initialIdx = wantDub
          ? Math.max(0, resolved.options.findIndex((o) => /dub/i.test(o.label)))
          : resolvedSource === 'miruro'
            ? defaultMiruroStreamIndex(resolved.options)
            : Math.max(0, resolved.options.findIndex((o) => !/dub/i.test(o.label)));
        setIndex(initialIdx);
        setResult(resolved);
        if(typeof resolved.totalEpisodes==='number'&&resolved.totalEpisodes>0) onTotalEpisodesRef.current?.(resolved.totalEpisodes);
        return;
      }
      setDiagnostics(attempts);
      setPlaybackState('failed');
      const summary=source==='binge' && story.mediaType==='anime'
        ? 'No anime source available from Sadaharu'
        : attempts.map(a=>`${a.provider}: ${a.message || a.code || 'failed'}`).join(' / ');
      setError(summary || 'No playable source found.');
    }
    setPlaybackState(failedSources.length > 0 ? 'recovering' : 'resolving');
    void run();
    return ()=>{active=false;masterController.abort();};
  },[story,episode,retry,source,onlineEnabled,failedSources,aniId]);

  const activeOption = result?.options[index];
  const isActiveHls = Boolean(activeOption && isHlsOption(activeOption));

  // Attach error handling before a cached or immediately failing source can fire.
  React.useLayoutEffect(()=>{
    const element=video.current;
    if(!element || !url || embedded || !isActiveHls && !activeOption) return;
    setVideoReady(false);
    setBuffering(false);
    seekNeedsPlaybackRef.current=false;
    setPlaybackState('connecting');
    let player:Player|undefined;
    let closed=false;
    const fail=()=>{
      if(closed) return;
      closed=true;
      const currentIsDub = /dub/i.test(result.options[index]?.label ?? '');
      let nextOptionIdx = -1;
      for (let i = index + 1; i < result.options.length; i += 1) {
        if (/dub/i.test(result.options[i].label) === currentIsDub) {
          nextOptionIdx = i;
          break;
        }
      }
      if(nextOptionIdx >= 0) {
        setPlaybackState('recovering');
        handleSelectOption(nextOptionIdx);
      } else if(source==='auto') {
        const currentKey=result.sourceKey || (result.provider==='Miruro'?'miruro':result.provider==='BingeAPI'?'binge':result.provider==='Online'?'online':'anikoto');
        const currentFailed=failedSourcesRef.current;
        const nextFailed=currentFailed.includes(currentKey)?currentFailed:[...currentFailed,currentKey];
        const remaining=[
          'anikoto',
          'miruro',
          ...(story.mediaType==='anime' ? [] : ['binge']),
          ...(onlineEnabledRef.current ? ['online'] : []),
        ].filter(p=>!nextFailed.includes(p));
        if(remaining.length) {
          setPlaybackState('recovering');
          setFailedSources(nextFailed);
          setResult(undefined);
          setIndex(0);
        } else {
          setPlaybackState('failed');
          setError('The resolved streams failed to start playback.');
        }
      } else {
        setPlaybackState('failed');
        setError('The available streams could not start.');
      }
    };
    const timer=setTimeout(fail,18000);
    const formatLevels = (raw: { height?: number; bitrate?: number }[]) => {
      const mapped = raw.map((lvl, i) => ({
        index: i,
        height: lvl.height ?? 0,
        label: lvl.height ? `${lvl.height}p` : lvl.bitrate ? `${Math.round(lvl.bitrate / 1000)}k` : `Level ${i + 1}`,
      }));
      const seen = new Set<string>();
      return mapped
        .filter((item) => {
          if (seen.has(item.label)) return false;
          seen.add(item.label);
          return true;
        })
        .sort((a, b) => b.height - a.height)
        .map(({ index: idx, label }) => ({ index: idx, label }));
    };
    const levelLabel = (lvl: { height?: number; bitrate?: number } | undefined): string | undefined => {
      if (!lvl) return undefined;
      if (lvl.height) return `${lvl.height}p`;
      if (lvl.bitrate) return `${Math.round(lvl.bitrate / 1000)}k`;
      return undefined;
    };
    const syncLevels=(_event?: unknown, data?: { level?: number })=>{
      const raw=player?.levels || [];
      if(!raw.length) return;
      setLevels(formatLevels(raw));
      const idx = typeof data?.level === 'number' && data.level >= 0
        ? data.level
        : (typeof player?.currentLevel === 'number' && player.currentLevel >= 0 ? player.currentLevel : -1);
      setActiveQualityLabel(idx >= 0 ? levelLabel(raw[idx]) : undefined);
    };
    const ready=()=>{clearTimeout(timer);syncLevels();};
    element.addEventListener('loadedmetadata',ready);
    element.addEventListener('error',fail);
    if(isActiveHls) {
      loadHls().then(Hls=>{
        if(closed) return;
        let networkRecoveries = 0;
        let mediaRecoveries = 0;
        player=new Hls({
          startFragPrefetch: true,
          abrEwmaDefaultEstimate: 1_200_000,
          maxBufferLength: 30,
          maxMaxBufferLength: 60,
          backBufferLength: 30,
          maxBufferHole: 1.5,
          nudgeMaxRetry: 8,
          fragLoadingTimeOut: 30000,
          fragLoadingMaxRetry: 4,
          fragLoadingRetryDelay: 1000,
          manifestLoadingTimeOut: 15000,
          levelLoadingTimeOut: 15000,
        });
        hlsRef.current=player;
        player.on(Hls.Events.ERROR,(_,data)=>{
          if(!data.fatal || closed) return;
          const netType = Hls.ErrorTypes?.NETWORK_ERROR ?? 'networkError';
          const mediaType = Hls.ErrorTypes?.MEDIA_ERROR ?? 'mediaError';
          if (data.type === netType && networkRecoveries < 2 && player?.startLoad) {
            networkRecoveries += 1;
            player.startLoad();
            return;
          }
          if (data.type === mediaType && mediaRecoveries < 2 && player?.recoverMediaError) {
            mediaRecoveries += 1;
            player.recoverMediaError();
            return;
          }
          fail();
        });
        player.on(Hls.Events.MANIFEST_PARSED || 'hlsManifestParsed',(_,data)=>{
          const raw=data.levels || player?.levels || [];
          if(raw.length) {
            setLevels(formatLevels(raw));
            setQuality(-1);
          }
        });
        player.on('hlsLevelLoaded',syncLevels);
        player.on('hlsLevelSwitched',syncLevels);
        player.on('hlsBufferAppended',()=>{
          element.dispatchEvent(new Event('progress'));
          // Unstick streams whose first TS keyframe starts slightly after 0:00
          if (
            !element.paused &&
            element.readyState < 3 &&
            element.buffered.length > 0 &&
            element.currentTime < element.buffered.start(0) &&
            element.buffered.start(0) - element.currentTime <= 5
          ) {
            element.currentTime = element.buffered.start(0) + 0.02;
          }
        });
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
      setQuality(-1);
      setActiveQualityLabel(undefined);
      player?.destroy();
      element.removeAttribute('src');
    };
  },[url,index,embedded,isActiveHls,source]);

  useEffect(()=>{
    if(video.current) video.current.playbackRate=speed;
  },[speed,url]);

  if(error && story.mediaType==='movie' && onUseServer) {
    return null;
  }
  if(error && mal) {
    const active = activeFallback;
    const playerUrl=active==='megaplay' ? megaPlayUrl(episode,fallbackAudio,mal,aniId) :
      active==='anixo' && aniId ? aniXoUrl(aniId,episode,fallbackAudio) :
      active==='megavid' ? megaVidUrl(mal,episode,fallbackAudio) :
      active==='vidlink' ? embedUrl('anime',mal,1,episode,fallbackAudio,false,0) :
      active==='vidnest' && aniId ? vidNestUrl(aniId,episode,fallbackAudio) :
      justPlayUrl(mal,episode,fallbackAudio,active==='pahe');
    return <div className="flex flex-col gap-3">
      {!hideInlineSettings && <details className="order-last text-sm text-muted">
        <summary className="cursor-pointer py-2">Audio and sources</summary>
        <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium text-ink">Playing with {fallbackLabel}</span>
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
        <Select
          aria-label="Audio"
          size="sm"
          value={fallbackDub ? 'dub' : 'sub'}
          onValueChange={(v) => setFallbackDub(v === 'dub')}
          options={[
            { value: 'sub', label: 'Subbed' },
            { value: 'dub', label: 'Dubbed' },
          ]}
        />
        <button type="button" className="ml-auto text-accent underline" onClick={retrySources}>Retry sources</button>
      </div>
      </details>}
      <iframe key={playerUrl} src={playerUrl} title={story.title} referrerPolicy="strict-origin"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen className="aspect-video w-full rounded-xl bg-black"/>
    </div>;
  }
  if(error) return <div role="status" className="animate-pk-fade flex aspect-video min-h-48 flex-col items-center justify-center rounded-xl border border-border bg-surface p-4 text-center text-sm text-ink sm:p-6">
    <strong className="font-display text-lg font-medium text-ink">Episode {episode} is temporarily unavailable</strong>
    <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
      None of the streaming sources responded with a playable video. Retry or choose another source below.
    </p>
    <details className="my-3 max-w-md rounded-xl border border-border-subtle bg-bg px-3.5 py-2 text-left text-xs text-muted">
      <summary className="cursor-pointer font-medium text-ink">Technical diagnostics</summary>
      {diagnostics.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {diagnostics.map((d, i) => (
            <li key={`${d.provider}-${i}`} className="flex items-center justify-between gap-3">
              <span className="font-medium text-ink">{d.provider}</span>
              <span className="truncate text-xs">{d.message || d.code || 'Failed'} ({d.durationMs}ms)</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 break-words">{error}</p>
      )}
    </details>
    <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
      {onUseServer && aniId && <button type="button" className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink transition-all duration-150 hover:bg-accent-hover active:scale-95" onClick={()=>onUseServer('MegaPlay')}>Play with Gintoki</button>}
      {!hideInlineSettings && <Select
        aria-label="Streaming source"
        size="sm"
        value={source}
        onValueChange={(v) => {
          setSource(v);
          setFailedSources([]);
          setIndex(0);
          setResult(undefined);
          setError('');
        }}
        options={[
          { value: 'auto', label: 'Automatic (Yorozuya)' },
          ...(onlineEnabled ? [{ value: 'online', label: 'Okita' }] : []),
          { value: 'anikoto', label: 'Yorozuya (Ad-free HLS)' },
          { value: 'miruro', label: 'Shinpachi (Miruro HLS)' },
          ...(authorizedEnabled ? [{ value: 'authorized-hls', label: 'Authorized HLS' }] : []),
          { value: 'binge', label: 'Sadaharu (Ad-free)' },
        ]}
      />}
      <button type="button" className="rounded-lg border border-border bg-bg px-3 py-2 text-xs font-medium text-accent transition-all duration-150 hover:border-accent active:scale-95" onClick={retrySources}>Retry sources</button>
    </div>
  </div>;
  if(result && !url) return (
    <div role="status" className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface px-6 text-center">
      <p className="font-display text-base font-medium text-ink">Episode {episode} is not available yet</p>
      <p className="mt-1 max-w-md text-xs text-muted">
        {result.notice || 'This episode was listed, but no playable stream has been verified yet.'}
      </p>
    </div>
  );
  if(!result || !url) return (
    <div
      role="status"
      aria-label={`Loading episode ${episode}`}
      className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-surface px-6 text-center"
    >
      <PlayerLoadingVisual kind={playbackState === 'recovering' ? 'switching' : 'episode'} />
    </div>
  );
  return <div className="flex flex-col gap-3">
    {!hideInlineSettings && (
      <details className="order-last text-sm">
        <summary className="cursor-pointer py-2 text-muted hover:text-accent">Playback settings</summary>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <strong>{displayProvider(result.provider)}</strong>
          <Select
            aria-label="Streaming source"
            size="sm"
            value={source}
            onValueChange={(v) => {
              setSource(v);
              setResult(undefined);
              setIndex(0);
            }}
            options={[
              { value: 'auto', label: 'Automatic (Yorozuya)' },
              ...(onlineEnabled ? [{ value: 'online', label: 'Okita' }] : []),
              { value: 'anikoto', label: 'Yorozuya (Ad-free HLS)' },
              { value: 'miruro', label: 'Shinpachi (Miruro HLS)' },
              ...(authorizedEnabled ? [{ value: 'authorized-hls', label: 'Authorized HLS' }] : []),
              { value: 'binge', label: 'Sadaharu (Ad-free)' },
            ]}
          />
          <Select
            aria-label="Quality and audio"
            size="sm"
            value={String(index)}
            onValueChange={(v) => handleSelectOption(+v)}
            options={result.options.map((item, i) => ({ value: String(i), label: item.label }))}
            className="max-w-full"
          />
          {!embedded && onNext && <label className="inline-flex cursor-pointer items-center gap-1.5"><input type="checkbox" className="accent-accent" checked={auto} onChange={e=>handleAutoNextChange(e.target.checked)}/> Auto next</label>}
          {!embedded && <label className="inline-flex cursor-pointer items-center gap-1.5"><input type="checkbox" className="accent-accent" checked={autoplay} onChange={e=>handleAutoplayChange(e.target.checked)}/> Autoplay</label>}
          {!embedded && <button type="button" aria-pressed={dimLights} onClick={()=>setDimLights(v=>!v)} className={`ml-auto rounded-lg border px-2.5 py-1 text-xs font-medium transition-all duration-150 active:scale-95 ${dimLights?'border-accent bg-accent text-accent-ink':'border-border bg-bg text-muted hover:text-ink'}`}>{dimLights?'Lights on':'Dim lights'}</button>}
        </div>
      </details>
    )}
    {dimLights && !hideInlineSettings && (
      <div
        aria-hidden="true"
        onClick={()=>setDimLights(false)}
        className="animate-pk-fade fixed inset-0 z-40 bg-black/80 backdrop-blur-[2px]"
      />
    )}
    {embedded ? <iframe src={url} title={result.title} referrerPolicy="strict-origin" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen className="aspect-video w-full rounded-lg bg-black"/> :
      <div ref={playerBox} style={{containerType:'inline-size'}}
        data-resolved-provider={result.provider || result.sourceKey || 'Yorozuya'}
        data-resolved-stream={result.options[index]?.label}
        data-source-resolution-ms={startupResolutionMs ?? undefined}
        data-first-frame-ms={startupFirstFrameMs ?? undefined}
        className={`group relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-black shadow-[0_20px_56px_-20px_rgba(0,0,0,0.65)] ring-1 ring-inset ring-white/5 ${dimLights?'z-50 shadow-[0_0_80px_rgba(229,154,82,0.14)]':''}`}>
        <video ref={video} src={!isHlsOption(result.options[index]) ? url : undefined} crossOrigin={result.options[index].tracks?.length?'anonymous':undefined} key={url} playsInline preload="metadata" className="h-full w-full object-contain"
          onClick={e=>{const v=e.currentTarget; if(v.paused) void v.play().catch(()=>{}); else v.pause();}}
          onLoadedMetadata={e=>{
            setPlaybackState('ready');
            const v=e.currentTarget;
            v.playbackRate=speed;
            if(preservedTimeRef.current>0 && (!Number.isFinite(v.duration) || preservedTimeRef.current<v.duration-5)) {
              v.currentTime=preservedTimeRef.current;
              preservedTimeRef.current=0;
            } else {
              const savedSec=readBookmarkSeconds(bookmark) ||
                (story.mediaType==='anime' ? getEpisodeStates(story.id)['1:'+episode]?.seconds ?? 0 : 0);
              if(savedSec>0 && (!Number.isFinite(v.duration) || savedSec<v.duration-10)) {
                v.currentTime=savedSec;
                if(savedSec>15) setResumePromptSec(savedSec);
              }
            }
            if(autoplay) void v.play().catch(()=>{});
          }}
          onLoadedData={()=>{
            setVideoReady(true);
            if(startupStartedAt.current!==null) setStartupFirstFrameMs(Math.round(performance.now()-startupStartedAt.current));
          }}
          onCanPlay={e=>{
            setVideoReady(true);
            if(startupFirstFrameMs===null && startupStartedAt.current!==null) {
              setStartupFirstFrameMs(Math.round(performance.now()-startupStartedAt.current));
            }
            const v=e.currentTarget;
            if (!seekNeedsPlaybackRef.current || (v.paused && isTimeBuffered(v.buffered, v.currentTime))) setBuffering(false);
            if (v.paused) seekNeedsPlaybackRef.current=false;
          }}
          onPlay={()=>{setPlaybackState('playing');setResumePromptSec(0);}}
          onPlaying={()=>{setVideoReady(true);setBuffering(false);seekNeedsPlaybackRef.current=false;setPlaybackState('playing');}}
          onPause={()=>{if(!video.current?.ended) {setPlaybackState('paused');reportPlayback();}}}
          onSeeked={()=>reportPlayback()}
          onSeeking={e=>{
            const v=e.currentTarget;
            if (!isTimeBuffered(v.buffered, v.currentTime)) {
              seekNeedsPlaybackRef.current=true;
              setBuffering(true);
              setPlaybackState('buffering');
            }
          }}
          onWaiting={()=>{seekNeedsPlaybackRef.current=true;setBuffering(true);setPlaybackState('buffering');}}
          onTimeUpdate={e=>{
            const v=e.currentTarget;
            if (!v.paused && !v.ended && (!activity.current || activity.current.time !== v.currentTime)) {
              activity.current={time:v.currentTime,at:Date.now()};
            }
            if(!v.ended && v.currentTime>0) {
              if(activity.current && Number.isFinite(v.duration) && v.duration>0) {
                lastPlayback.current={seconds:v.currentTime,duration:v.duration,observedAt:activity.current.at};
              }
              writeBookmark(v.currentTime);
              if(onProgress && v.currentTime>=1 && Number.isFinite(v.duration) && v.duration>0) {
                if(lastReportedSeconds.current<0 || Math.abs(v.currentTime-lastReportedSeconds.current)>=5) {
                  reportPlayback();
                }
              }
            }
          }}
          onEnded={()=>{lastPlayback.current=null; clearBookmarkSeconds(bookmark); setPlaybackState('completed'); onComplete?.(); if(auto) onNext?.();}}>
        </video>
        <PlayerLoadingVisual visible={!videoReady || buffering} frameVisible={videoReady}
          kind={buffering ? 'buffering' : playbackState === 'recovering' ? 'switching' : 'episode'} />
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
          activeQualityLabel={activeQualityLabel}
          onQualityChange={next=>{setQuality(next); if(hlsRef.current) hlsRef.current.currentLevel=next;}}
          speed={speed}
          onSpeedChange={handleSpeedChange}
          tracks={(result.options[index].tracks || []).map((track) => ({ ...track, language: subtitleLanguage(track.label) }))}
          subtitleTrackScope={result.options[index].subtitleScope}
          subtitleReferer={result.options[index].subtitleReferer}
          subtitlePreference={subtitlePreference}
          onSubtitlePreferenceChange={setSubtitlePreference}
          options={result.options}
          selectedOption={index}
          onSelectOption={handleSelectOption}
          sourceOptions={sourceOptions}
          activeSourceValue={activeSourceValue}
          activeSourceLabel={activeSourceLabel ?? displayProvider(result.provider)}
          onSourceChange={onSourceChange}
          audio={/dub/i.test(result.options[index].label) ? 'dub' : 'sub'}
          hasSub={result.options.some((o) => !/dub/i.test(o.label))}
          hasDub={result.options.some((o) => /dub/i.test(o.label))}
          onAudioChange={(nextAudio) => {
            onAudioChange?.(nextAudio);
            const matchIdx = result.options.findIndex((o) => /dub/i.test(o.label) === (nextAudio === 'dub'));
            if (matchIdx >= 0) handleSelectOption(matchIdx);
          }}
          autoNext={onNext ? auto : undefined}
          onAutoNextChange={onNext ? handleAutoNextChange : undefined}
          autoplay={hideInlineSettings ? undefined : autoplay}
          onAutoplayChange={hideInlineSettings ? undefined : handleAutoplayChange}
          theaterMode={theaterMode}
          onToggleTheater={onToggleTheater}
          resumeSeconds={resumePromptSec}
          onResume={()=>{setResumePromptSec(0); void video.current?.play().catch(()=>{});}}
          onStartOver={()=>{
            setResumePromptSec(0);
            clearBookmarkSeconds(bookmark);
            if(video.current) {
              video.current.currentTime=0;
              void video.current.play().catch(()=>{});
            }
          }}
          intro={result.options[index].intro}
          outro={result.options[index].outro}
        />
      </div>}
  </div>;
}

