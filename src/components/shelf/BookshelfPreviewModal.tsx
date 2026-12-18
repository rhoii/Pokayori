'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Check,
  Heart,
  MoreHorizontal,
  Play,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { getEpisodeStates } from '@/lib/media/watched';
import type { MediaType, ShelfEntry, ShelfStatus } from '@/types/story';
import { PhysicalBookLarge, isWatchableMedia } from './PhysicalBook';

const MEDIA_LABEL: Record<MediaType, string> = {
  movie: 'Movie',
  tv: 'TV Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

interface BookshelfPreviewModalProps {
  entry: ShelfEntry;
  coverUrl: string | null;
  year?: number;
  synopsis?: string;
  isFavorite: boolean;
  mounted: boolean;
  onClose: () => void;
  onToggleFavorite: () => void;
  onUpdateStatus: (status: ShelfStatus) => void;
  onSetRating: (rating: number | null) => void;
  onResetProgress: () => void;
  onRemove: () => void;
}

export function BookshelfPreviewModal({
  entry,
  coverUrl,
  year,
  synopsis,
  isFavorite,
  mounted,
  onClose,
  onToggleFavorite,
  onUpdateStatus,
  onSetRating,
  onResetProgress,
  onRemove,
}: BookshelfPreviewModalProps) {
  const [manageOpen, setManageOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const watchable = isWatchableMedia(entry.mediaType);
  const primaryAction =
    entry.status === 'completed'
      ? watchable
        ? 'Rewatch'
        : 'Reread'
      : entry.progress > 0
        ? 'Resume'
        : watchable
          ? 'Watch'
          : 'Read';

  let progressDetail = 'Not started yet';
  if (entry.status === 'completed') {
    progressDetail = entry.totalUnits
      ? `Completed · ${entry.totalUnits} ${entry.unitLabel}`
      : 'Completed';
  } else if (watchable) {
    if (entry.mediaType === 'movie') {
      progressDetail = entry.progress > 0 ? `${entry.progress} min watched` : 'Ready to watch';
    } else {
      const epStates = mounted ? getEpisodeStates(entry.storyId) : {};
      const inProgKey = Object.keys(epStates).find((k) => epStates[k]?.status === 'in_progress');
      if (inProgKey) {
        const [s, ep] = inProgKey.split(':');
        const pct = epStates[inProgKey]?.progress;
        const pctText = typeof pct === 'number' && pct > 0 ? ` · ${Math.round(pct * 100)}%` : '';
        progressDetail = `Season ${s} · Episode ${ep}${pctText}`;
      } else if (entry.progress > 0) {
        progressDetail = entry.totalUnits
          ? `Episode ${entry.progress} of ${entry.totalUnits}`
          : `Episode ${entry.progress}`;
      }
    }
  } else if (entry.progress > 0) {
    let savedPage = 0;
    if (mounted) {
      try {
        const p = Number(localStorage.getItem(`pokayori:reader:${entry.storyId}:page`) || 0);
        if (p > 1) savedPage = p;
      } catch {
        // Ignore
      }
    }
    const chPart = entry.totalUnits
      ? `Chapter ${entry.progress} of ${entry.totalUnits}`
      : `Chapter ${entry.progress}`;
    progressDetail = savedPage > 1 ? `${chPart} · Page ${savedPage}` : chPart;
  }

  const pct =
    entry.status === 'completed'
      ? 100
      : entry.totalUnits && entry.totalUnits > 0
        ? Math.min(100, Math.round((entry.progress / entry.totalUnits) * 100))
        : entry.progress > 0
          ? 24
          : 0;

  const statusChoices: { value: ShelfStatus; label: string }[] = [
    { value: 'in_progress', label: watchable ? 'Watching' : 'Reading' },
    { value: 'plan_to', label: 'Saved for later' },
    { value: 'completed', label: 'Completed' },
    { value: 'paused', label: 'On hold' },
    { value: 'dropped', label: 'Archived' },
  ];

  return (
    <Modal
      open
      onClose={onClose}
      ariaLabel={`Story preview for ${entry.title}`}
      maxWidthClass="max-w-2xl"
      placement="bottom-sm-center"
      panelClassName="overflow-y-auto p-5 sm:p-7"
    >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="pk-touch-target absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-ink"
        >
          <X size={15} aria-hidden="true" />
        </button>

        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          {/* Left: Large dimensional physical book */}
          <div className="shrink-0 sm:pt-1">
            <PhysicalBookLarge entry={entry} coverUrl={coverUrl} />
          </div>

          {/* Right: Story details & controls */}
          <div className="min-w-0 flex-1 space-y-4">
            <div className="pr-8">
              <p className="text-xs font-medium tracking-wide text-muted">
                {MEDIA_LABEL[entry.mediaType]}
                {year ? ` · ${year}` : ''}
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold leading-tight text-ink sm:text-2xl">
                {entry.title}
              </h2>
            </div>

            {/* Interactive star rating */}
            <div className="flex items-center gap-1" aria-label="Story rating">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-label={`Rate ${entry.title} ${s} out of 5`}
                  onClick={() => onSetRating(entry.rating === s ? null : s)}
                  className="p-0.5 text-muted transition-colors hover:text-accent"
                >
                  <Star
                    size={15}
                    className={entry.rating && s <= entry.rating ? 'text-accent' : 'text-muted/60'}
                    fill={entry.rating && s <= entry.rating ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                </button>
              ))}
              {entry.rating && (
                <span className="ml-1.5 text-xs tabular-nums text-muted">{entry.rating}/5</span>
              )}
            </div>

            {synopsis && (
              <p className="line-clamp-3 text-xs leading-relaxed text-muted sm:text-sm">
                {synopsis}
              </p>
            )}

            {/* Reading / Watching progress */}
            <div className="rounded-[10px] border border-border bg-surface/75 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-ink">{progressDetail}</span>
                {entry.totalUnits ? (
                  <span className="tabular-nums text-muted">{pct}%</span>
                ) : null}
              </div>
              {pct > 0 && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-bg">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      entry.status === 'completed' ? 'bg-sage' : 'bg-accent'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
            </div>

            {/* Primary actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href={`/story/${entry.storyId}?open=1`}
                className={buttonClasses({ variant: 'primary', size: 'md' })}
              >
                {watchable ? (
                  <Play size={14} fill="currentColor" aria-hidden="true" />
                ) : (
                  <BookOpen size={14} aria-hidden="true" />
                )}
                {primaryAction}
              </Link>

              <Link
                href={`/story/${entry.storyId}`}
                className={buttonClasses({ variant: 'secondary', size: 'md' })}
              >
                View details
              </Link>

              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={isFavorite ? `Remove ${entry.title} from favorites` : `Add ${entry.title} to favorites`}
                aria-pressed={isFavorite}
                className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] border px-3 text-xs font-medium transition-colors ${
                  isFavorite
                    ? 'border-rose/40 bg-rose/10 text-rose'
                    : 'border-border bg-surface text-muted hover:border-accent hover:text-ink'
                }`}
              >
                <Heart size={13} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
                <span>{isFavorite ? 'Favorited' : 'Favorite'}</span>
              </button>

              {/* Small management menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setManageOpen((v) => !v);
                    setConfirmReset(false);
                  }}
                  aria-expanded={manageOpen}
                  aria-label={`Manage ${entry.title}`}
                  className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-ink"
                >
                  <MoreHorizontal size={15} aria-hidden="true" />
                </button>

                {manageOpen && (
                  <div
                    role="menu"
                    aria-label={`Management actions for ${entry.title}`}
                    className="animate-pk-select absolute right-0 bottom-11 z-20 w-52 rounded-[12px] border border-border bg-elevated p-1.5 text-xs text-ink shadow-[0_18px_44px_rgba(0,0,0,0.55)]"
                  >
                    <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-muted">
                      Status
                    </div>
                    {statusChoices.map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => {
                          onUpdateStatus(st.value);
                          setManageOpen(false);
                        }}
                        className={`flex min-h-7 w-full items-center justify-between rounded-[7px] px-2.5 py-1 text-left transition-colors ${
                          entry.status === st.value
                            ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] font-medium text-accent'
                            : 'text-ink hover:bg-surface'
                        }`}
                      >
                        <span>{st.label}</span>
                        {entry.status === st.value && <Check size={12} aria-hidden="true" />}
                      </button>
                    ))}

                    <div className="my-1 border-t border-border" />

                    {entry.progress > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!confirmReset) {
                            setConfirmReset(true);
                            return;
                          }
                          onResetProgress();
                          setManageOpen(false);
                        }}
                        className="flex min-h-8 w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-ink transition-colors hover:bg-surface"
                      >
                        <RotateCcw size={12} aria-hidden="true" className="text-muted" />
                        <span>{confirmReset ? 'Confirm reset progress?' : 'Reset progress'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label={`Remove ${entry.title} from shelf`}
                      onClick={() => {
                        onRemove();
                        setManageOpen(false);
                      }}
                      className="flex min-h-8 w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-rose transition-colors hover:bg-surface"
                    >
                      <Trash2 size={12} aria-hidden="true" />
                      <span>Remove from shelf</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
    </Modal>
  );
}
