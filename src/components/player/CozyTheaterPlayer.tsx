'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Film,
  FolderOpen,
  Lamp,
  Plus,
  Subtitles,
  Youtube,
} from 'lucide-react';
import { extractYouTubeId } from '@/lib/catalog/trailerFetcher';
import { useShelf } from '@/lib/store/shelfStore';
import type { StoryItem } from '@/types/story';

type PlayerMode = 'youtube' | 'local';

interface CozyTheaterPlayerProps {
  story?: StoryItem;
  initialTrailerId?: string | null;
}

export function CozyTheaterPlayer({ story, initialTrailerId = null }: CozyTheaterPlayerProps) {
  const { getEntry, upsertFromStory, incrementProgress, mounted } = useShelf();
  const [mode, setMode] = useState<PlayerMode>(initialTrailerId ? 'youtube' : 'local');
  const [dimLights, setDimLights] = useState(false);

  // YouTube / Official Trailer / Ani-One state
  const [youtubeInput, setYoutubeInput] = useState('');
  const [activeYouTubeId, setActiveYouTubeId] = useState<string | null>(initialTrailerId);
  const [ytError, setYtError] = useState<string | null>(null);

  // Local Video File (.mp4 / .webm / .mkv) + .vtt subtitle state
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [subtitleUrl, setSubtitleUrl] = useState<string | null>(null);
  const [subtitleName, setSubtitleName] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);

  const [archive, setArchive] = useState('');
  const [matches, setMatches] = useState<import('@/lib/scraper/playback').Match[]>([]);
  const [notice, setNotice] = useState('Searching for episodes or films…');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!story) return;
    const controller = new AbortController();
    const params = new URLSearchParams({title:story.title, type:story.mediaType, year:String(story.year ?? '')});
    setNotice('Searching for episodes or films…');
    setMatches([]);
    fetch('/api/playback?' + params, {signal:controller.signal})
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      }).then(data => {
        if (controller.signal.aborted) return;
        setMatches(data.matches);
        setNotice(data.unavailable ? 'Some sources could not be searched.' :
          data.matches.length ? '' : 'No full-length matches found. Check the provider links below.');
      }).catch(() => {
        if (!controller.signal.aborted) setNotice('Search unavailable.');
      });
    return () => controller.abort();
  }, [story, retry]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);

  const shelfEntry = mounted && story ? getEntry(story.id) : undefined;

  useEffect(() => {
    return () => {
      if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
    };
  }, [localVideoUrl]);

  useEffect(() => {
    return () => {
      if (subtitleUrl) URL.revokeObjectURL(subtitleUrl);
    };
  }, [subtitleUrl]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const handleLoadYouTube = (e: React.FormEvent) => {
    e.preventDefault();
    setYtError(null);
    const id = extractYouTubeId(youtubeInput);
    if (!id) {
      setYtError('Paste a valid YouTube link (e.g., Ani-One, or an official trailer).');
      return;
    }
    setArchive('');
    setActiveYouTubeId(id);
    setYoutubeInput('');
  };

  const handleSelectVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
    setLocalVideoUrl(URL.createObjectURL(file));
    setLocalFileName(file.name);
    setMode('local');
  };

  const handleSelectSubtitle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (subtitleUrl) URL.revokeObjectURL(subtitleUrl);
    setSubtitleUrl(URL.createObjectURL(file));
    setSubtitleName(file.name);
  };

  const handleMarkEpisode = () => {
    if (!story) return;
    if (!shelfEntry) {
      upsertFromStory(story, 'in_progress');
    } else {
      incrementProgress(story.id);
    }
  };

  return (
    <div
      className={`overflow-hidden rounded-2xl border transition-all duration-300 ${
        dimLights
          ? 'border-accent/40 bg-[#0a0908] shadow-2xl'
          : 'border-border bg-surface'
      }`}
    >
      {story && <div className="space-y-2 border-b border-border p-4">
        <h3 className="font-display text-lg">Watch {story.title}</h3>
        {matches.length > 0 && <>
          <p className="text-xs text-muted">Possible matches · Playback depends on regional and embedding permissions.</p>
          <div className="max-h-48 overflow-auto">
            {matches.map(match => (
              <button key={match.provider + match.id} type="button"
                className="block w-full rounded-lg p-2 text-left text-sm hover:bg-elevated"
                onClick={() => {
                  setMode('youtube');
                  setArchive(match.provider === 'Internet Archive' ? match.id : '');
                  setActiveYouTubeId(match.provider === 'Internet Archive' ? null : match.id);
                }}>
                <span className="mr-2 text-accent">{match.provider}</span>{match.title}
              </button>
            ))}
          </div>
        </>}
        <div role="status" className="text-xs text-muted">{notice}
          {notice && !notice.startsWith('Searching') && <button className="ml-2 underline" onClick={() => setRetry(n => n+1)}>Retry</button>}
        </div>
        {initialTrailerId && <button className="text-sm text-accent" onClick={() => {
          setMode('youtube'); setArchive(''); setActiveYouTubeId(initialTrailerId);
        }}>Play trailer</button>}
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Player source mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'youtube'}
            onClick={() => setMode('youtube')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'youtube'
                ? 'bg-accent text-[#110f0d]'
                : 'text-muted hover:bg-elevated hover:text-ink'
            }`}
          >
            <Youtube className="h-3.5 w-3.5" aria-hidden="true" />
            Online
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'local'}
            onClick={() => setMode('local')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'local'
                ? 'bg-accent text-[#110f0d]'
                : 'text-muted hover:bg-elevated hover:text-ink'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Local Video File
          </button>
        </div>

        <div className="flex items-center gap-2">
          {story && (
            <button
              type="button"
              onClick={handleMarkEpisode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sage/40 bg-sage/15 px-2.5 py-1 text-xs font-medium text-sage transition-colors hover:bg-sage/25"
            >
              {shelfEntry ? (
                <>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Log +1 {story.unitLabel} ({shelfEntry.progress}
                  {story.totalUnits ? `/${story.totalUnits}` : ''})
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Track on Shelf
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setDimLights((d) => !d)}
            aria-pressed={dimLights}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              dimLights
                ? 'border-accent/50 bg-accent/15 text-accent'
                : 'border-border bg-bg text-muted hover:text-ink'
            }`}
          >
            <Lamp className="h-3.5 w-3.5" aria-hidden="true" />
            {dimLights ? 'Lights On' : 'Dim Lights'}
          </button>
        </div>
      </div>

      {/* Main Viewport (16:9 Cinema Frame) */}
      <div className="relative aspect-video w-full bg-black">
        {mode === 'youtube' ? (
          archive ? (
            <iframe className="h-full w-full" title="Internet Archive film"
              src={'https://archive.org/embed/' + archive} allowFullScreen />
          ) : activeYouTubeId ? (
            <iframe
              key={activeYouTubeId}
              src={`https://www.youtube-nocookie.com/embed/${activeYouTubeId}?rel=0&modestbranding=1`}
              title={story ? `${story.title} — Cozy Theater` : 'Pokayori Cozy Theater'}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <Youtube className="h-10 w-10 text-accent/70" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-semibold text-[#f2ebe1]">
                Paste an official YouTube episode or trailer URL below
              </p>
              <p className="mt-1 max-w-md text-xs text-[#9e9386]">
                Works great with licensed free anime channels like Ani-One Asia, or
                any official film trailer.
              </p>
            </div>
          )
        ) : localVideoUrl ? (
          <video
            ref={videoRef}
            key={localVideoUrl}
            src={localVideoUrl}
            controls
            playsInline
            className="h-full w-full bg-black"
          >
            {subtitleUrl && (
              <track
                kind="subtitles"
                src={subtitleUrl}
                label={subtitleName ?? 'Subtitles'}
                default
              />
            )}
          </video>
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <Film className="h-10 w-10 text-accent/70" aria-hidden="true" />
            <p className="mt-3 font-display text-lg font-semibold text-[#f2ebe1]">
              Watch your own video files in Pokayori
            </p>
            <p className="mt-1 max-w-md text-xs text-[#9e9386]">
              Pick an .mp4 or .webm movie or anime episode from your computer — plays locally in
              your browser with optional .vtt subtitles.
            </p>
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-[#110f0d] transition-colors hover:bg-accent-hover"
            >
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              Choose Video File
            </button>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <div className="border-t border-border/60 px-4 py-3">
        {mode === 'youtube' ? (
          <div className="space-y-2">
            <form onSubmit={handleLoadYouTube} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={youtubeInput}
                onChange={(e) => setYoutubeInput(e.target.value)}
                placeholder="Paste YouTube URL (official trailer, Ani-One...)"
                aria-label="YouTube video URL"
                className="flex-1 rounded-lg border border-border bg-bg px-3 py-1.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-accent hover:text-[#110f0d]"
              >
                Load Video
              </button>
            </form>
            {ytError && <p className="text-xs text-rose">{ytError}</p>}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-3 py-1.5 font-medium text-ink hover:border-accent"
              >
                <FolderOpen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {localFileName ? 'Change Video' : 'Open Video (.mp4 / .webm)'}
              </button>
              <button
                type="button"
                onClick={() => subInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-3 py-1.5 font-medium text-muted hover:border-accent hover:text-ink"
              >
                <Subtitles className="h-3.5 w-3.5" aria-hidden="true" />
                {subtitleName ? `Subs: ${subtitleName}` : 'Add .vtt Subtitles'}
              </button>
              {localFileName && (
                <span className="max-w-[200px] truncate text-muted">{localFileName}</span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-muted">Speed:</span>
              {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    playbackRate === rate
                      ? 'bg-accent text-[#110f0d]'
                      : 'bg-bg text-muted hover:text-ink'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/ogg,video/x-matroska,.mp4,.webm,.mkv"
              onChange={handleSelectVideo}
              aria-label="Choose local video file"
              className="hidden"
            />
            <input
              ref={subInputRef}
              type="file"
              accept=".vtt,text/vtt"
              onChange={handleSelectSubtitle}
              aria-label="Choose VTT subtitle file"
              className="hidden"
            />
          </div>
        )}
      </div>
    </div>
  );
}


