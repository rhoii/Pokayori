'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  BookOpen,
  Check,
  Heart,
  MoreHorizontal,
  Play,
  Trash2,
} from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import type { MediaType, ShelfEntry, ShelfStatus } from '@/types/story';

export type BookPresentation = 'front' | 'spine';

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isWatchableMedia(mediaType: MediaType): boolean {
  return mediaType === 'movie' || mediaType === 'tv' || mediaType === 'anime';
}

export function formatBookProgress(entry: ShelfEntry): string {
  if (entry.status === 'completed') {
    return entry.totalUnits
      ? `Completed · ${entry.totalUnits} ${entry.unitLabel}`
      : 'Completed';
  }
  if (entry.progress > 0) {
    return entry.totalUnits
      ? `${entry.progress} / ${entry.totalUnits} ${entry.unitLabel}`
      : `${entry.progress} ${entry.unitLabel}`;
  }
  return entry.status === 'plan_to' ? 'Saved for later' : 'Not started';
}

const MEDIA_LABEL: Record<MediaType, string> = {
  movie: 'Movie',
  tv: 'TV Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

const SPINE_TONES: Record<MediaType, string[]> = {
  manga: ['from-[#2c241e] to-[#1d1814]', 'from-[#28211c] to-[#1a1612]', 'from-[#332922] to-[#211b16]'],
  manhwa: ['from-[#1f262e] to-[#141920]', 'from-[#24232d] to-[#18171f]', 'from-[#1d2727] to-[#131b1b]'],
  anime: ['from-[#2d2118] to-[#1e150f]', 'from-[#2b2019] to-[#1c1410]', 'from-[#33251a] to-[#221810]'],
  movie: ['from-[#23201e] to-[#151312]', 'from-[#272220] to-[#181513]'],
  tv: ['from-[#222427] to-[#151719]', 'from-[#262321] to-[#191614]'],
};

const MEDIA_SHORT: Record<MediaType, string> = {
  manga: 'VOL',
  manhwa: 'ED',
  anime: 'BOX',
  movie: 'FILM',
  tv: 'SERIES',
};

interface PhysicalBookProps {
  entry: ShelfEntry;
  coverUrl: string | null;
  year?: number;
  isFavorite: boolean;
  presentation: BookPresentation;
  leanDeg?: number;
  selected: boolean;
  isDragging?: boolean;
  onSelect: (entry: ShelfEntry) => void;
  onToggleFavorite: (storyId: string) => void;
  onUpdateStatus: (storyId: string, status: ShelfStatus) => void;
  onRemove: (storyId: string) => void;
}

export function PhysicalBook({
  entry,
  coverUrl,
  year,
  isFavorite,
  presentation,
  leanDeg = 0,
  selected,
  isDragging = false,
  onSelect,
  onToggleFavorite,
  onUpdateStatus,
  onRemove,
}: PhysicalBookProps) {
  const h = hashId(entry.storyId);
  const watchable = isWatchableMedia(entry.mediaType);
  const progressText = formatBookProgress(entry);
  const isInProgress = entry.status === 'in_progress';
  const isCompleted = entry.status === 'completed';

  const anchorRef = useRef<HTMLDivElement>(null);
  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  useEffect(() => {
    setMounted(true);
    return () => {
      if (showTimerRef.current) window.clearTimeout(showTimerRef.current);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (isDragging || selected) {
      if (showTimerRef.current) window.clearTimeout(showTimerRef.current);
      setPreviewOpen(false);
      setMenuOpen(false);
    }
  }, [isDragging, selected]);

  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewOpen]);

  const positionPreview = () => {
    const el = anchorRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const cardW = 244;
    const cardH = 178;
    const gap = 12;

    const fitsRight = rect.right + gap + cardW <= window.innerWidth - 12;
    const left = fitsRight
      ? rect.right + gap
      : Math.max(12, rect.left - gap - cardW);

    const top = Math.max(76, Math.min(rect.top + 8, window.innerHeight - cardH - 16));
    setCoords({ left, top });
  };

  const openWithDelay = (delayMs: number) => {
    if (isDragging || selected) return;
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (previewOpen) return;
    if (showTimerRef.current) window.clearTimeout(showTimerRef.current);
    showTimerRef.current = window.setTimeout(() => {
      positionPreview();
      setPreviewOpen(true);
    }, delayMs);
  };

  const scheduleClose = () => {
    if (showTimerRef.current) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setPreviewOpen(false);
      setMenuOpen(false);
    }, 180);
  };

  const cancelClose = () => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  // Deterministic subtle height & thickness variations
  const heightOffset = (h % 11) - 5; // -5px to +5px
  const spineWidth = entry.mediaType === 'anime' ? 46 : 38 + (h % 9); // 38-46px
  const tones = SPINE_TONES[entry.mediaType];
  const spineTone = tones[h % tones.length];

  const baseHeight =
    entry.mediaType === 'manhwa'
      ? 222 + heightOffset
      : entry.mediaType === 'anime'
        ? 214 + heightOffset
        : 210 + heightOffset;

  const frontWidth =
    entry.mediaType === 'anime'
      ? 148
      : entry.mediaType === 'movie' || entry.mediaType === 'tv'
        ? 144
        : 142;

  const pct =
    entry.status === 'completed'
      ? 100
      : entry.totalUnits && entry.totalUnits > 0
        ? Math.min(100, Math.round((entry.progress / entry.totalUnits) * 100))
        : entry.progress > 0
          ? 25
          : 0;

  const quickLabel =
    entry.status === 'completed'
      ? watchable
        ? 'Rewatch'
        : 'Reread'
      : entry.progress > 0
        ? 'Resume'
        : 'Start';

  const statusChoices: { value: ShelfStatus; label: string }[] = [
    { value: 'in_progress', label: watchable ? 'Watching' : 'Reading' },
    { value: 'plan_to', label: 'Saved for later' },
    { value: 'completed', label: 'Completed' },
    { value: 'paused', label: 'On hold' },
    { value: 'dropped', label: 'Archive' },
  ];

  const floatingCard =
    previewOpen && mounted
      ? createPortal(
          <div
            role="region"
            aria-label={`Quick preview for ${entry.title}`}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              width: '244px',
            }}
            className="animate-pk-select z-[140] rounded-xl border border-border bg-elevated p-3.5 text-ink shadow-[0_18px_46px_rgba(0,0,0,0.52)]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted">
                  {MEDIA_LABEL[entry.mediaType]}
                  {year ? ` · ${year}` : ''}
                </p>
                <h3 className="mt-0.5 line-clamp-2 font-display text-sm font-semibold leading-snug text-ink">
                  {entry.title}
                </h3>
              </div>
              {isFavorite && (
                <Heart size={13} className="mt-0.5 shrink-0 text-rose" fill="currentColor" aria-hidden="true" />
              )}
            </div>

            <p className="mt-2 text-xs text-muted">{progressText}</p>

            {/* Thin amber progress indicator */}
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-bg">
              <div
                className={`h-full rounded-full ${isCompleted ? 'bg-sage' : 'bg-accent'}`}
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="mt-3 flex items-center gap-2">
              <Link
                href={`/story/${entry.storyId}?open=1`}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-2.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
              >
                {watchable ? <Play size={11} fill="currentColor" aria-hidden="true" /> : <BookOpen size={11} aria-hidden="true" />}
                {quickLabel}
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-label={`Quick actions for ${entry.title}`}
                  aria-expanded={menuOpen}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-ink"
                >
                  <MoreHorizontal size={14} aria-hidden="true" />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="animate-pk-select absolute right-0 bottom-9 z-10 w-44 rounded-[10px] border border-border bg-elevated p-1 text-xs shadow-[0_14px_34px_rgba(0,0,0,0.5)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onToggleFavorite(entry.storyId);
                        setMenuOpen(false);
                      }}
                      className="flex min-h-7 w-full items-center justify-between rounded-[6px] px-2 py-1 text-left hover:bg-surface"
                    >
                      <span>{isFavorite ? 'Remove favorite' : 'Favorite'}</span>
                      <Heart size={11} className={isFavorite ? 'text-rose' : 'text-muted'} fill={isFavorite ? 'currentColor' : 'none'} />
                    </button>
                    {statusChoices.map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => {
                          onUpdateStatus(entry.storyId, st.value);
                          setMenuOpen(false);
                        }}
                        className="flex min-h-7 w-full items-center justify-between rounded-[6px] px-2 py-1 text-left hover:bg-surface"
                      >
                        <span>{st.label}</span>
                        {entry.status === st.value && <Check size={11} className="text-accent" />}
                      </button>
                    ))}
                    <div className="my-1 border-t border-border" />
                    <button
                      type="button"
                      onClick={() => {
                        onRemove(entry.storyId);
                        setPreviewOpen(false);
                        setMenuOpen(false);
                      }}
                      className="flex min-h-7 w-full items-center gap-1.5 rounded-[6px] px-2 py-1 text-left text-rose hover:bg-surface"
                    >
                      <Trash2 size={11} />
                      <span>Remove</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        ref={anchorRef}
        data-selected={selected ? 'true' : 'false'}
        onMouseEnter={() => openWithDelay(130)}
        onMouseLeave={scheduleClose}
        onFocus={() => openWithDelay(40)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) scheduleClose();
        }}
        style={{
          transform: leanDeg !== 0 ? `rotate(${leanDeg}deg)` : undefined,
          transformOrigin: 'bottom center',
        }}
        className="pk-book-wrap pk-book-perspective group relative shrink-0 select-none"
      >
        {/* Natural contact shadow resting directly on the wood surface */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 left-1 right-0 h-2.5 rounded-full bg-black/65 blur-[4px] transition-all duration-300 group-hover:scale-x-95 group-hover:opacity-75"
        />

        {presentation === 'spine' ? (
          <button
            type="button"
            onClick={() => onSelect(entry)}
            aria-label={`${entry.title} — ${progressText}`}
            style={{ width: `${spineWidth}px`, height: `${baseHeight}px` }}
            className={`pk-book-3d relative flex flex-col items-center justify-between overflow-visible rounded-t-[4px] rounded-b-[2px] border border-white/10 bg-gradient-to-r ${spineTone} px-1 py-2.5 text-[#f2ebe1] shadow-[inset_2px_0_4px_rgba(255,255,255,0.09),inset_-2px_0_5px_rgba(0,0,0,0.62),3px_6px_12px_rgba(0,0,0,0.48)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
          >
            {/* Top cream page block */}
            <span
              aria-hidden="true"
              className="pk-book-page-edges pointer-events-none absolute -top-[4px] left-[2px] right-[2px] h-[4px] rounded-t-[2px] opacity-90"
            />
            {isInProgress && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2 right-1.5 h-4 w-2 bg-accent shadow-sm"
                style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%)' }}
              />
            )}
            {isCompleted && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-sage shadow-sm"
              />
            )}
            <span className="h-[1px] w-4/5 bg-white/15" aria-hidden="true" />
            <span className="text-[8px] font-semibold tracking-[0.16em] text-accent/85">
              {MEDIA_SHORT[entry.mediaType]}
            </span>
            <span
              style={{ writingMode: 'vertical-rl' }}
              className="my-1 line-clamp-1 max-h-[132px] rotate-180 overflow-hidden text-ellipsis font-display text-[11px] font-medium tracking-wide text-[#f2ebe1]/92"
            >
              {entry.title}
            </span>
            <span className="h-[1px] w-4/5 bg-white/15" aria-hidden="true" />
          </button>
        ) : (
          <div
            style={{ width: `${frontWidth}px`, height: `${baseHeight}px` }}
            className="pk-book-3d relative"
          >
            {/* Cream-colored page block along outer right edge */}
            <span
              aria-hidden="true"
              className="pk-book-page-edges pointer-events-none absolute bottom-[3px] -right-[6px] top-[3px] w-[6px] rounded-r-[2px] border-y border-r border-black/25 shadow-sm transition-transform duration-300 group-hover:translate-x-[1px]"
            />

            {/* Narrow dimensional spine on left */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-[1px] -left-[8px] top-[1px] w-[8px] rounded-l-[3px] border-y border-l border-white/10 bg-gradient-to-r ${spineTone} shadow-[inset_1px_0_2px_rgba(255,255,255,0.16)]`}
            />

            <button
              type="button"
              onClick={() => onSelect(entry)}
              aria-label={`${entry.title} — ${progressText}`}
              className={`relative block h-full w-full overflow-hidden rounded-r-[5px] rounded-l-[2px] border bg-surface text-left shadow-[0_10px_20px_-5px_rgba(0,0,0,0.62),inset_3px_0_6px_rgba(0,0,0,0.38)] transition-shadow duration-300 group-hover:shadow-[0_22px_36px_-8px_rgba(0,0,0,0.78)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                entry.mediaType === 'anime' ? 'border-accent/25' : 'border-white/12'
              }`}
            >
              <SafeCoverImage
                src={coverUrl}
                alt={entry.title}
                mediaType={entry.mediaType}
                className="h-full w-full object-cover"
              />

              {/* Crisp binding crease & subtle natural sheen (never obscures artwork) */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/45 via-white/10 to-transparent"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/15 via-transparent to-white/8"
              />

              {/* Physical bookmark ribbon (in-progress) or subtle completion dot */}
              {isInProgress && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 right-2.5 h-7 w-3 bg-accent shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                  style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)' }}
                />
              )}
              {isCompleted && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-sage text-[#110f0d] shadow-md"
                >
                  <Check size={11} strokeWidth={2.7} />
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {floatingCard}
    </>
  );
}

/** Large dimensional book used inside the centered Story Preview modal. */
export function PhysicalBookLarge({
  entry,
  coverUrl,
}: {
  entry: ShelfEntry;
  coverUrl: string | null;
}) {
  const h = hashId(entry.storyId);
  const tones = SPINE_TONES[entry.mediaType];
  const spineTone = tones[h % tones.length];

  return (
    <div className="pk-book-perspective flex justify-center py-2">
      <div
        className="relative h-[240px] w-[166px] sm:h-[268px] sm:w-[184px]"
        style={{
          transform: 'rotateY(-9deg)',
          transformStyle: 'preserve-3d',
        }}
      >
        <span
          aria-hidden="true"
          className="pk-book-page-edges pointer-events-none absolute bottom-[4px] -right-[7px] top-[4px] w-[7px] rounded-r-[3px] border-y border-r border-black/30"
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-[1px] -left-[10px] top-[1px] w-[10px] rounded-l-[4px] border-y border-l border-white/10 bg-gradient-to-r ${spineTone}`}
        />
        <div className="relative h-full w-full overflow-hidden rounded-r-[6px] rounded-l-[2px] border border-white/12 bg-surface shadow-[0_20px_38px_-10px_rgba(0,0,0,0.68),inset_4px_0_8px_rgba(0,0,0,0.4)]">
          <SafeCoverImage
            src={coverUrl}
            alt={entry.title}
            mediaType={entry.mediaType}
            className="h-full w-full object-cover"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-black/45 via-white/10 to-transparent"
          />
          {entry.status === 'in_progress' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-3 h-9 w-3.5 bg-accent shadow-md"
              style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)' }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** Refined angled wooden bookend matching the active shelf wood finish. */
export function WoodenBookend({ side }: { side: 'left' | 'right' }) {
  return (
    <div
      aria-hidden="true"
      className={`relative hidden h-28 w-7 shrink-0 self-end sm:block ${
        side === 'left' ? 'mr-1' : 'ml-1'
      }`}
    >
      <div className="pointer-events-none absolute -bottom-1 inset-x-0 h-2 rounded-full bg-black/45 blur-[3px]" />
      <svg
        viewBox="0 0 28 112"
        className={`h-full w-full drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)] ${
          side === 'right' ? '-scale-x-100' : ''
        }`}
        fill="none"
      >
        <path
          d="M20 8 C20 4 24 4 24 8 L24 104 L4 104 L4 98 C12 96 16 84 17 52 L17 12 Z"
          fill="var(--shelf-wood-front)"
          stroke="var(--shelf-wood-edge)"
          strokeWidth="1"
        />
        <path
          d="M17 12 C18 8 21 6 24 8 L24 104 L21 104 L21 12 Z"
          fill="var(--shelf-wood-top)"
          opacity="0.7"
        />
      </svg>
    </div>
  );
}

/** Carefully illustrated trailing shelf plant resting directly on the wood surface. */
export function ShelfTrailingPlant() {
  return (
    <div aria-hidden="true" className="relative hidden shrink-0 self-end sm:block">
      <div className="pointer-events-none absolute -bottom-1 left-2 right-2 h-2 rounded-full bg-black/45 blur-[3px]" />
      <svg
        width="56"
        height="68"
        viewBox="0 0 56 68"
        fill="none"
        className="overflow-visible drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]"
      >
        <path d="M28 28C22 19 14 16 9 18C11 25 19 29 28 29Z" fill="#688560" />
        <path d="M28 28C35 18 43 15 48 17C46 24 38 29 28 29Z" fill="#7d9d74" />
        <path d="M28 28C27 17 30 9 35 6C37 13 34 21 28 28Z" fill="#8da889" />
        <path d="M27 28C21 20 18 12 20 8C25 12 28 20 27 28Z" fill="#75946d" />
        <path
          d="M23 31C16 34 13 42 12 52C11 56 10 60 8 63"
          stroke="#688560"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <ellipse cx="14" cy="40" rx="4.2" ry="2.4" transform="rotate(-28 14 40)" fill="#7d9d74" />
        <ellipse cx="12" cy="50" rx="3.8" ry="2.2" transform="rotate(-18 12 50)" fill="#688560" />
        <ellipse cx="9" cy="60" rx="3.2" ry="1.9" transform="rotate(-12 9 60)" fill="#8da889" />
        <path d="M16 31H40L36.5 62H19.5L16 31Z" fill="#7c5945" />
        <path d="M16 31H24L25 62H19.5L16 31Z" fill="#8b654f" opacity="0.5" />
        <rect x="14.5" y="28" width="27" height="5" rx="2" fill="#936b54" />
      </svg>
    </div>
  );
}
