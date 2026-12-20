'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Check, Heart, MoreHorizontal, RotateCcw, Star, Trash2, X } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { PhysicalBookLarge } from './PhysicalBook';
import { hasResumeProgress, isWatchableMedia, shelfProgress, shelfResumeUrl, SHELF_FORMATS, type ShelfFormat } from './shelfView';
import type { ShelfEntry, ShelfStatus } from '@/types/story';

interface Props {
  anchor: HTMLButtonElement;
  keyboardSelection: boolean;
  entry: ShelfEntry;
  coverUrl: string | null;
  displayCategory?: ShelfFormat;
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

export function SelectedBookDetails({ anchor, keyboardSelection, entry, coverUrl, displayCategory, year, synopsis, isFavorite,
  mounted, onClose, onToggleFavorite, onUpdateStatus, onSetRating, onResetProgress, onRemove }: Props) {
  const [manageOpen, setManageOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [placement, setPlacement] = useState<React.CSSProperties>({ visibility: 'hidden' });
  const closeAndFocus = () => { onClose(); anchor.focus({ preventScroll: true }); };
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const margin = 12, gap = 14;
      const width = Math.min(390, window.innerWidth - margin * 2);
      const height = Math.min(element.offsetHeight || 360, window.innerHeight - margin * 2);
      const right = window.innerWidth - rect.right - gap - margin;
      const left = rect.left - gap - margin;
      let x: number, y: number, maxHeight = window.innerHeight - margin * 2;
      if (right >= width || left >= width) {
        x = right >= width ? rect.right + gap : rect.left - gap - width;
        y = Math.max(margin, Math.min(rect.top, window.innerHeight - height - margin));
      } else {
        const below = window.innerHeight - rect.bottom - gap - margin;
        const above = rect.top - gap - margin;
        const useBelow = below >= above;
        maxHeight = Math.max(0, useBelow ? below : above);
        x = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
        y = useBelow ? rect.bottom + gap : Math.max(margin, rect.top - gap - Math.min(height, maxHeight));
      }
      const next = { left: x, top: y, width, maxHeight, visibility: 'visible' as const };
      setPlacement(old => old.left === x && old.top === y && old.width === width && old.maxHeight === maxHeight ? old : next);
    };
    position();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position);
    observer?.observe(element);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => { observer?.disconnect(); window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true); };
  }, [anchor]);
  useEffect(() => {
    if (keyboardSelection) closeButton.current?.focus({ preventScroll: true });
  }, [anchor, keyboardSelection]);
  useEffect(() => {
    const pointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchor.contains(target)) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); anchor.focus({ preventScroll: true }); }
    };
    document.addEventListener('pointerdown', pointer);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', pointer); document.removeEventListener('keydown', key); };
  }, [anchor, keyboardSelection, onClose]);
  const watchable = isWatchableMedia(entry.mediaType);
  const progress = shelfProgress(entry, mounted);
  const choices: { value: ShelfStatus; label: string }[] = [
    { value: 'in_progress', label: watchable ? 'Watching' : 'Reading' },
    { value: 'plan_to', label: 'Saved for later' },
    { value: 'completed', label: 'Completed' },
    { value: 'paused', label: 'On hold' },
    { value: 'dropped', label: 'Archived' },
  ];
  const format = displayCategory === 'unclassified' ? 'Unclassified animation' :
    SHELF_FORMATS.find(item => item.id === (displayCategory ?? entry.displayCategory ?? entry.mediaType))?.label;
  const action = entry.status === 'completed' ? (watchable ? 'Rewatch' : 'Reread') :
    mounted && hasResumeProgress(entry) ? (watchable ? 'Resume watching' : 'Resume reading') : watchable ? 'Watch' : 'Read';

  return createPortal(<section ref={panel} id="shelf-selected-details" role="dialog" aria-label={'Story selection for ' + entry.title}
    className="shelf-preview-popover" style={placement}>
    <button ref={closeButton} type="button" onClick={closeAndFocus} aria-label="Close selection" className="shelf-selection-close pk-touch-target">
      <X size={18} aria-hidden="true" />
    </button>
    <div className="shelf-preview-summary">
      <PhysicalBookLarge entry={entry} coverUrl={coverUrl} />
      <div className="shelf-preview-heading">
        <p className="text-xs text-muted">{format}{year ? ' · ' + year : ''}</p>
        <h2 className="font-display text-xl font-medium leading-tight text-ink">{entry.title}</h2>
        {choices.find(choice => choice.value === entry.status)?.label !== progress.label &&
          <p className="text-sm text-muted">{choices.find(choice => choice.value === entry.status)?.label}</p>}
      </div>
    </div>
    <div className="shelf-selection-info">
      <p className="text-sm text-muted">{progress.label}{progress.percent !== null && ' · ' + progress.percent + '%'}</p>
      {progress.percent !== null && <div className="shelf-progress-track" aria-hidden="true">
        <span style={{ width: progress.percent + '%' }} />
      </div>}
      {synopsis && <p className="line-clamp-3 max-w-2xl text-sm leading-relaxed text-muted">{synopsis}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Link href={shelfResumeUrl(entry)} className={buttonClasses({ variant: 'primary', size: 'md' })}>{action}</Link>
        <Link href={storyPath({ id: entry.storyId, title: entry.title })} className={buttonClasses({ variant: 'secondary', size: 'md' })}>View story</Link>
        <button type="button" onClick={onToggleFavorite} aria-pressed={isFavorite}
          aria-label={isFavorite ? 'Remove ' + entry.title + ' from favorites' : 'Add ' + entry.title + ' to favorites'}
          className="shelf-header-action pk-touch-target">
          <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" /> {isFavorite ? 'Favorited' : 'Favorite'}
        </button>
        <button type="button" aria-expanded={manageOpen} aria-label={'Manage ' + entry.title}
          onClick={() => { setManageOpen(value => !value); setConfirmReset(false); }}
          className="shelf-header-action pk-touch-target"><MoreHorizontal size={17} aria-hidden="true" /> Manage</button>
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Story rating">
        {[1, 2, 3, 4, 5].map(value => <button key={value} type="button"
          aria-label={'Rate ' + entry.title + ' ' + value + ' out of 5'}
          onClick={() => onSetRating(entry.rating === value ? null : value)} className="p-1 text-muted hover:text-accent">
          <Star size={16} fill={entry.rating && value <= entry.rating ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>)}
      </div>
      {manageOpen && <div className="shelf-selection-management" role="group" aria-label={'Manage ' + entry.title}>
        <p className="text-xs font-semibold text-muted">Shelf status</p>
        <div className="flex flex-wrap gap-2">
          {choices.map(choice => <button key={choice.value} type="button" aria-pressed={entry.status === choice.value}
            className="shelf-header-action pk-touch-target" onClick={() => { onUpdateStatus(choice.value); setManageOpen(false); }}>
            {choice.label}{entry.status === choice.value && <Check size={14} aria-hidden="true" />}
          </button>)}
        </div>
        <div className="flex flex-wrap gap-2">
          {entry.progress > 0 && <button type="button" className="shelf-header-action pk-touch-target" onClick={() => {
            if (!confirmReset) { setConfirmReset(true); return; }
            onResetProgress(); setManageOpen(false); setConfirmReset(false);
          }}><RotateCcw size={15} aria-hidden="true" /> {confirmReset ? 'Confirm reset progress?' : 'Reset progress'}</button>}
          <button type="button" aria-label={'Remove ' + entry.title + ' from shelf'} onClick={onRemove}
            className="shelf-header-action pk-touch-target text-rose"><Trash2 size={15} aria-hidden="true" /> Remove from shelf</button>
        </div>
      </div>}
    </div>
  </section>, document.body);
}
