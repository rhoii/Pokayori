'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  FileVideo,
  FolderOpen,
  Tv,
} from 'lucide-react';
import type { ExternalLink as StoryExternalLink } from '@/types/story';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';

export function ScreeningToggleSwitch({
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
      className="pk-touch-target group inline-flex min-h-8 items-center gap-2 text-xs text-muted transition-colors hover:text-ink"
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

export function LocalScreeningVideo({
  file,
  onNext,
  onClear,
  onPlaybackProgress,
  onPlaybackComplete,
  resumeSeconds,
}: {
  file: File;
  onNext?: () => void;
  onClear: () => void;
  onPlaybackProgress?: (time: number, duration?: number) => void;
  onPlaybackComplete?: (time: number, duration?: number) => void;
  resumeSeconds?: number;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  const storageKey = `pokayori:video:${file.name}:${file.size}`;
  const lastReported = React.useRef(0);
  const report = (video: HTMLVideoElement) => onPlaybackProgress?.(video.currentTime,
    Number.isFinite(video.duration) ? video.duration : undefined);

  useEffect(() => {
    const src = URL.createObjectURL(file);
    setUrl(src);
    setError(false);
    return () => URL.revokeObjectURL(src);
  }, [file]);

  if (!url) return null;

  return (
    <div className="space-y-2">
      <video
        className="aspect-video w-full rounded-xl bg-black"
        src={url}
        controls
        playsInline
        autoPlay
        onLoadedMetadata={(e) => {
          try {
            const savedTime = resumeSeconds ?? Number(localStorage.getItem(storageKey));
            if (savedTime > 0 && savedTime < e.currentTarget.duration) {
              e.currentTarget.currentTime = savedTime;
            }
          } catch {
            // Private session
          }
        }}
        onTimeUpdate={(e) => {
          if (Math.abs(e.currentTarget.currentTime - lastReported.current) >= 5) {
            lastReported.current = e.currentTarget.currentTime;
            report(e.currentTarget);
          }
          try {
            localStorage.setItem(storageKey, String(Math.floor(e.currentTarget.currentTime)));
          } catch {
            // Private session
          }
        }}
        onPause={e => report(e.currentTarget)}
        onSeeked={e => report(e.currentTarget)}
        onError={() => setError(true)}
        onEnded={(e) => {
          onPlaybackComplete?.(e.currentTarget.currentTime, Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : undefined);
          try {
            localStorage.removeItem(storageKey);
          } catch {
            // Private session
          }
          onNext?.();
        }}
      />
      {error && (
        <p role="alert" className="text-xs text-accent">
          This browser could not play the selected file. Try an H.264 MP4.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="min-w-0 truncate">{file.name}</span>
        <button
          type="button"
          onClick={onClear}
          className="shrink-0 font-medium text-accent transition-colors hover:text-ink"
        >
          Return to online stream
        </button>
      </div>
    </div>
  );
}

interface OtherWaysAccordionProps {
  externalLinks: StoryExternalLink[];
  onLocalFile?: (file: File) => void;
  onLocalFolder?: (files: FileList) => void;
  localNotice?: string;
}

export function OtherWaysAccordion({
  externalLinks, onLocalFile, onLocalFolder, localNotice,
}: OtherWaysAccordionProps) {
  const safeLinks = externalLinks.flatMap((link) => {
    const url = sanitizeExternalUrl(link.url);
    return url ? [{ ...link, url }] : [];
  });
  if (!safeLinks.length && !onLocalFile && !onLocalFolder) return null;

  const fileClass = 'pk-touch-target inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md bg-surface px-3 py-1.5 text-xs text-ink hover:bg-elevated focus-within:outline focus-within:outline-2 focus-within:outline-accent';
  return (
    <details className="group text-sm">
      <summary className="pk-touch-target flex min-h-9 w-fit cursor-pointer list-none items-center gap-2 rounded-md font-medium text-muted hover:text-accent [&::-webkit-details-marker]:hidden">
        Other ways to watch
        <ChevronDown size={15} className="group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="mt-2 space-y-3 rounded-lg bg-surface p-3 sm:p-4">
        {safeLinks.length > 0 && (
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {safeLinks.map((link) => (
              <li key={link.url}>
                <a href={link.url} target="_blank" rel="noreferrer"
                  className="pk-touch-target inline-flex min-h-8 items-center gap-2 rounded-md text-xs font-medium text-ink hover:text-accent">
                  <Tv size={14} aria-hidden="true" /> {link.label} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {onLocalFile && (
            <label className={fileClass}>
              <FileVideo size={14} aria-hidden="true" /> Play local video
              <input type="file" accept="video/*" aria-label="Play local video" className="sr-only" onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onLocalFile(file);
                event.target.value = '';
              }} />
            </label>
          )}
          {onLocalFolder && (
            <label className={fileClass}>
              <FolderOpen size={14} aria-hidden="true" /> Open season folder
              <input type="file" multiple accept="video/*" aria-label="Open season folder" className="sr-only"
                {...({ webkitdirectory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
                onChange={(event) => {
                  if (event.target.files?.length) onLocalFolder(event.target.files);
                  event.target.value = '';
                }} />
            </label>
          )}
        </div>
        {localNotice && <p role="status" className="text-xs text-muted">{localNotice}</p>}
      </div>
    </details>
  );
}
