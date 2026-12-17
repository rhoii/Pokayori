'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { StoryItem, StoryRelation } from '@/types/story';
import { anilistId, aniXoUrl, bingeApiUrl, cineSrcUrl, embedUrl, justPlayUrl, megaPlayUrl, megaVidUrl, providerId, vidNestUrl, vixSrcUrl } from '@/lib/media/providers';
import { getEpisodeStates, markEpisodeInProgress, markEpisodeWatched, toggleEpisodeWatched, type EpisodeWatchMap } from '@/lib/media/watched';
import { loadPlayerPrefs, savePlayerPrefs } from '@/lib/media/playerPrefs';
import { EpisodePicker } from './EpisodePicker';
import { AnimePahe } from './AnimePahe';
import { CineProPlayer } from './CineProPlayer';
import { TvEpisodePanel } from './TvEpisodePanel';
import { ServerSelector, type ServerOptionItem } from './ServerSelector';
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

function saved(key:string) {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  } catch { return 0; }
}
function remember(key:string, value:number) {
  try { localStorage.setItem(key, String(value)); } catch { /* Private session */ }
}

export function StoryPlayer({story,onlineEnabled=false,relations=[]}:{story:StoryItem;trailer?:string|null;onlineEnabled?:boolean;relations?:StoryRelation[]}) {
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
  const [seasonMax, setSeasonMax] = useState<number | null>(null);
  const max = solo ? 12 : type === 'tv' && seasonMax ? seasonMax : anime && story.totalUnits ? story.totalUnits : 9999;
  const [episode,setEpisode] = useState(() => Math.min(saved(key+':episode') || 1,max));
  const [watchStates,setWatchStates] = useState<EpisodeWatchMap>(() => ({}));
  const [server,setServer] = useState(anime ? 'Episodes' : isAnimeLike ? 'Yorozuya' : 'BingeAPI');
  const position = key + ':' + season + ':' + episode;
  const [showPlayers,setShowPlayers] = useState(false);
  const streamMediaType = type === 'movie' || type === 'tv' ? type : 'anime';
  const { providers: liveProviders } = useStreamingProviders(streamMediaType);
  const [auto,setAuto] = useState(() => loadPlayerPrefs().autoNext);
  const [theaterMode,setTheaterMode] = useState(() => loadPlayerPrefs().theaterMode);
  const frame = useRef<HTMLIFrameElement>(null);
  const lastIframeSaveRef = useRef<number>(-1);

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

  const handleCineProFallback = useCallback(() => {
    setServer('BingeAPI');
    setFailoverNote('CinePro Core had no direct HLS stream right now — switched to Sadaharu.');
  }, []);

  function select(s:number,e:number) {
    setSeason(s);
    setEpisode(e);
    setStart(saved(key + ':' + s + ':' + e));
    remember(key+':season',s);
    remember(key+':episode',e);
  }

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

  useEffect(() => {
    if (legacy || (server !== 'VidLink' && server !== 'BingeAPI')) return;
    function receive(event:MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      if (server === 'BingeAPI') {
        if (event.origin !== 'https://bingeapi.st' || event.data?.source !== 'bingeapi_player') return;
        if (event.data.event === 'ended') {
          remember(position,0);
          handleComplete(season, episode);
          if (auto && next) select(season,episode+1);
        } else if (event.data.event === 'time' && Number.isFinite(event.data.info) && event.data.info >= 0) {
          const sec = Math.floor(event.data.info);
          if (lastIframeSaveRef.current < 0 || Math.abs(sec - lastIframeSaveRef.current) >= 5) {
            lastIframeSaveRef.current = sec;
            remember(position, sec);
          }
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
        handleComplete(season, episode);
        if (auto && next) select(season,episode+1);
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
        status: p ? (p.enabled ? p.health.status : 'unavailable') : 'healthy',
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

  const quickSources =
    type === 'anime'
      ? selectorOptions.filter((o) => o.id === 'Episodes' || o.id === 'Miruro')
      : isAnimeLike
        ? selectorOptions.filter((o) => o.id === 'Yorozuya' || o.id === 'Miruro' || o.id === 'BingeAPI')
        : selectorOptions.filter((o) => o.id === 'BingeAPI' || o.id === 'CinePro');

  const handleSelectServer = (name: string) => {
    setShowPlayers(false);
    setServer(name);
    setFailoverNote('');
    setStart(saved(position));
  };

  return <div className="space-y-4">
    {(id || aniId || type === 'anime') && <div className="min-w-0 space-y-4">
      {failoverNote && <p role="status" className="text-xs text-accent">{failoverNote}</p>}
      {solo && server !== 'Episodes' && server !== 'Miruro' && episode === 1 && <a className="inline-block text-sm text-accent underline" target="_blank" rel="noreferrer"
        href="https://www.crunchyroll.com/watch/G9DUEMW42/im-used-to-it">Watch episode 1 on Crunchyroll</a>}
      {server === 'Episodes' || server === 'Miruro' ? (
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
          select={n=>select(1,n)}
          watchStates={watchStates}
          onProgress={(n,frac)=>handleProgress(1,n,frac)}
          onComplete={n=>handleComplete(1,n)}
          onToggleWatched={n=>handleToggleWatched(1,n)}
          relations={relations}
          onUseServer={(id || aniId) ? handleSelectServer : undefined}
        />
      ) :
      type === 'tv' && id ? <div className="space-y-4">
        <div className={`grid grid-cols-1 items-start gap-6 ${theaterMode ? 'grid-cols-1' : 'lg:grid-cols-[minmax(0,1fr)_18.5rem] xl:grid-cols-[minmax(0,1fr)_20rem]'}`}>
          <div className="min-w-0 space-y-3">
            {server === 'CinePro' ? (
              <CineProPlayer hideEpisodeBar story={story} tmdbId={id} season={season} episode={episode} maxEpisode={max} onSelect={select} onSwitchServer={handleCineProFallback} />
            ) : server === 'Yorozuya' || server === 'Miruro' ? (
              <AnimePahe key={episode} preferredSource={server === 'Miruro' ? 'miruro' : 'auto'} onlineEnabled={onlineEnabled} story={story} episode={episode} onNext={next ? ()=>select(season,episode+1) : undefined} onUseServer={handleSelectServer} theaterMode={theaterMode} onToggleTheater={toggleTheaterMode} />
            ) : (
              <>
                <iframe key={url+reload} ref={frame} title={story.title} src={url}
                  referrerPolicy="strict-origin" allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  allowFullScreen className="aspect-video w-full rounded-lg bg-black" />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>External player ({serverLabel(server)}). <button className="text-accent underline" onClick={()=>setReload(n=>n+1)}>Reload player</button></span>
                  <a className="text-accent underline" target="_blank" rel="noreferrer" href={url}>Open in a new tab</a>
                </div>
              </>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs">
              <div className="flex items-center gap-2">
                <Button variant="secondary" disabled={episode <= 1} onClick={() => select(season, episode - 1)}>Previous</Button>
                <span className="px-1.5 font-medium tabular-nums text-muted">Season {season} · Episode {episode}</span>
                <Button variant="secondary" disabled={!next} onClick={() => select(season, episode + 1)}>Next</Button>
              </div>
              <div className="flex items-center gap-3 text-muted">
                {(server === 'VidLink' || server === 'BingeAPI') && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={auto} onChange={e => handleAutoChange(e.target.checked)} className="accent-accent" /> Auto next
                  </label>
                )}
                <button
                  type="button"
                  aria-pressed={theaterMode}
                  onClick={toggleTheaterMode}
                  className={`hidden min-h-8 items-center rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 lg:inline-flex ${
                    theaterMode
                      ? 'bg-surface text-accent'
                      : 'text-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  {theaterMode ? 'Exit cinema' : 'Cinema mode'}
                </button>
              </div>
            </div>
          </div>
          <TvEpisodePanel tmdbId={id} season={season} episode={episode} onSelect={select} onSeasonEpisodeCount={setSeasonMax} watchStates={watchStates} onToggleWatched={handleToggleWatched} />
        </div>
      </div> :
      server === 'CinePro' && id ? <CineProPlayer story={story} tmdbId={id} season={season} episode={episode} maxEpisode={max} onSelect={select} onSwitchServer={handleCineProFallback} /> :
      server === 'Yorozuya' || server === 'Miruro' ? <div className="space-y-3">
        {type === 'tv' && <div className="flex flex-wrap items-center gap-3 text-sm">
          <Button variant="secondary" disabled={episode <= 1} onClick={() => select(season,episode-1)}>Previous</Button>
          <label>Episode <input className="w-20 rounded bg-bg p-2" type="number" min={1} max={max}
            value={episode} onChange={e => e.target.validity.valid && select(season,+e.target.value || 1)} /></label>
          <Button variant="secondary" disabled={!next} onClick={() => select(season,episode+1)}>Next</Button>
        </div>}
        <AnimePahe key={episode} preferredSource={server === 'Miruro' ? 'miruro' : 'auto'} onlineEnabled={onlineEnabled} story={story} episode={episode} onNext={type === 'tv' && next ? ()=>select(season,episode+1) : undefined} onUseServer={id ? handleSelectServer : undefined} />
      </div> : !legacy && <>
        <iframe key={url+reload} ref={frame} title={story.title} src={url}
          referrerPolicy="strict-origin" allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen className="aspect-video w-full rounded-lg bg-black" />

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
        <details className="text-sm text-muted">
          <summary className="cursor-pointer py-2 hover:text-accent">Playback help</summary>
        <p className="text-xs text-muted">External player. Availability, ads and quality controls depend on {serverLabel(server)}. If playback fails, try another source.</p>
        {server==='JustPlay' && <label className="block text-sm"><input type="checkbox" checked={hardSub} onChange={e=>setHardSub(e.target.checked)} /> Use Pahe subtitles through JustPlay</label>}
        <div className="flex flex-wrap items-center gap-3 text-sm">

          <button className="text-accent underline" onClick={()=>setReload(n=>n+1)}>Reload player</button>
          {type === 'anime' && <button className="text-accent underline" onClick={()=>{
            
            setShowPlayers(false); setServer('Episodes');
            setStart(saved(position));
          }}>Back to episodes</button>}
        </div>
          <a className="inline-block text-xs text-accent underline" target="_blank" rel="noreferrer" href={url}>Open {serverLabel(server)} in a new tab</a>
        </details>
      </>}

      {/* Integrated Screening Room Source Toolbar (for Movies, TV, and alternate embed players) */}
      {server !== 'Episodes' && server !== 'Miruro' && (
        <div className="space-y-2.5 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 text-xs">
              <span className="mr-1.5 text-muted">Source</span>
              {!showPlayers && quickSources.map((opt) => {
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
                      active
                        ? 'bg-surface font-semibold text-ink'
                        : 'text-muted hover:bg-surface hover:text-ink'
                    }`}
                  >
                    {active && (
                      <span aria-hidden="true" className="pointer-events-none absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-accent" />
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
              {showPlayers
                ? 'Hide alternate players'
                : 'Player: ' + serverLabel(server) + ' · Change'}
            </button>
          </div>

          {showPlayers && (
            <ServerSelector
              options={selectorOptions}
              selectedId={server}
              onSelect={handleSelectServer}
            />
          )}
        </div>
      )}
    </div>}
    {legacy && <section aria-label="Online source availability" className="border-t border-border py-8 text-center">
      <h2 className="font-display text-xl font-semibold">No additional online player available</h2>
      <p className="mt-2 text-sm text-muted">Check the title&apos;s provider links below or select another streaming source above.</p>
      {anime&&<Button className="mt-4" onClick={()=>setServer('Episodes')}>Back to episodes</Button>}
    </section>}
  </div>;
}
