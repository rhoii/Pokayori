'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  FileVideo,
  FolderOpen,
  RotateCw,
  SlidersHorizontal,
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

export function LocalScreeningVideo({
  file,
  onNext,
  onClear,
}: {
  file: File;
  onNext?: () => void;
  onClear: () => void;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  const storageKey = `pokayori:video:${file.name}:${file.size}`;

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
            const savedTime = Number(localStorage.getItem(storageKey));
            if (savedTime > 0 && savedTime < e.currentTarget.duration) {
              e.currentTarget.currentTime = savedTime;
            }
          } catch {
            // Private session
          }
        }}
        onTimeUpdate={(e) => {
          try {
            localStorage.setItem(storageKey, String(Math.floor(e.currentTarget.currentTime)));
          } catch {
            // Private session
          }
        }}
        onError={() => setError(true)}
        onEnded={() => {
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
  embedUrl?: string;
  serverDisplayName: string;
  onReload?: () => void;
  onLocalFile?: (file: File) => void;
  onLocalFolder?: (files: FileList) => void;
  localNotice?: string;
  showAlternatePlayers: boolean;
  onToggleAlternatePlayers: () => void;
  alternatePlayersSlot?: React.ReactNode;
}

export function OtherWaysAccordion({
  externalLinks,
  embedUrl,
  serverDisplayName,
  onReload,
  onLocalFile,
  onLocalFolder,
  localNotice,
  showAlternatePlayers,
  onToggleAlternatePlayers,
  alternatePlayersSlot,
}: OtherWaysAccordionProps) {
  const [open, setOpen] = useState(false);

  const safeLinks = externalLinks
    .map((link) => {
      const safe = sanitizeExternalUrl(link.url);
      return safe ? { ...link, url: safe } : null;
    })
    .filter((l): l is NonNullable<typeof l> => l !== null);

  return (
    <div className="rounded-lg border border-border bg-surface">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-elevated"
      >
        <div className="flex min-w-0 items-center gap-3">
          <ExternalLink size={15} className="shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">Other ways to watch</p>
            <p className="truncate text-[11px] text-muted">
              Official links, local files and player options
            </p>
          </div>
        </div>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="space-y-4 border-t border-border px-4 py-3.5 text-xs">
          {/* Official Platforms & Reference Links */}
          {safeLinks.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium text-muted">Official &amp; reference links</p>
              <div className="divide-y divide-border rounded-md border border-border bg-bg">
                {safeLinks.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-ink transition-colors hover:bg-surface hover:text-accent"
                  >
                    <span className="flex items-center gap-2.5 font-medium">
                      <Tv size={14} className="text-accent" aria-hidden="true" />
                      <span>{link.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                      <span>Open</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Local Video Playback */}
          {(onLocalFile || onLocalFolder) && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium text-muted">Local playback</p>
              <div className="flex flex-wrap items-center gap-2">
                {onLocalFile && (
                  <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-md border border-border bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent">
                    <FileVideo size={13} className="text-accent" aria-hidden="true" />
                    <span>Play local video</span>
                    <input
                      type="file"
                      accept="video/*"
                      aria-label="Play local video"
                      className="sr-only"
                      onChange={(e) => {
                        const picked = e.target.files?.[0];
                        e.target.value = '';
                        if (picked) onLocalFile(picked);
                      }}
                    />
                  </label>
                )}
                {onLocalFolder && (
                  <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-md border border-border bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent">
                    <FolderOpen size={13} className="text-accent" aria-hidden="true" />
                    <span>Open season folder</span>
                    <input
                      type="file"
                      multiple
                      accept="video/*"
                      aria-label="Open season folder"
                      className="sr-only"
                      {...({ webkitdirectory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          onLocalFolder(e.target.files);
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
              {localNotice && <p className="text-[11px] text-accent">{localNotice}</p>}
            </div>
          )}

          {/* Player Utilities & Alternate Players */}
          <div className="space-y-2.5 border-t border-border pt-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {onReload && (
                <button
                  type="button"
                  onClick={onReload}
                  className="inline-flex items-center gap-1.5 font-medium text-muted transition-colors hover:text-accent"
                >
                  <RotateCw size={12} aria-hidden="true" />
                  <span>Reload player</span>
                </button>
              )}
              {embedUrl && (
                <a
                  href={embedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-muted transition-colors hover:text-accent"
                >
                  <ExternalLink size={12} aria-hidden="true" />
                  <span>Open {serverDisplayName} in new tab</span>
                </a>
              )}
              <button
                type="button"
                aria-expanded={showAlternatePlayers}
                onClick={onToggleAlternatePlayers}
                className="inline-flex items-center gap-1.5 font-medium text-muted transition-colors hover:text-accent"
              >
                <SlidersHorizontal size={12} aria-hidden="true" />
                <span>{showAlternatePlayers ? 'Hide alternate players' : 'Show alternate players'}</span>
              </button>
            </div>

            {showAlternatePlayers && alternatePlayersSlot}
          </div>
        </div>
      )}
    </div>
  );
}
