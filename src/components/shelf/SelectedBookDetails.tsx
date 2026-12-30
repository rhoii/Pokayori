'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Check, ChevronDown, Heart, RotateCcw, Star, Trash2, X } from 'lucide-react';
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

export function SelectedBookDetails({
  anchor, keyboardSelection, entry, coverUrl, displayCategory, year, synopsis, isFavorite,
  mounted, onClose, onToggleFavorite, onUpdateStatus, onSetRating, onResetProgress, onRemove,
}: Props) {
  const [manageOpen, setManageOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const manageButton = useRef<HTMLButtonElement>(null);
  const managementId = useId();
  const [placement, setPlacement] = useState<React.CSSProperties>({ visibility: 'hidden' });
  const closeAndFocus = () => { onClose(); anchor.focus({ preventScroll: true }); };

  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const margin = 16, gap = 14;
      const width = Math.min(410, window.innerWidth - margin * 2);
      const maxHeight = Math.min(620, window.innerHeight - margin * 2);
      const height = Math.min(element.offsetHeight || 420, maxHeight);
      const right = window.innerWidth - rect.right - gap - margin;
      const left = rect.left - gap - margin;
      let x: number, y: number;
      if (right >= width || left >= width) {
        x = right >= width ? rect.right + gap : rect.left - gap - width;
        y = Math.max(margin, Math.min(rect.top, window.innerHeight - height - margin));
      } else {
        const below = window.innerHeight - rect.bottom - gap - margin;
        const above = rect.top - gap - margin;
        const useBelow = below >= above;
        x = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
        y = Math.max(margin, Math.min(useBelow ? rect.bottom + gap : rect.top - gap - height, window.innerHeight - height - margin));
      }
      const next = { left: x, top: y, width, maxHeight, visibility: 'visible' as const };
      setPlacement(old => old.left === x && old.top === y && old.width === width && old.maxHeight === maxHeight ? old : next);
    };
    position();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position);
    observer?.observe(element);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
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
      if (event.key === 'Escape') {
        event.preventDefault();
        if (manageOpen) {
          setManageOpen(false); setConfirmRemove(false); setConfirmReset(false);
          manageButton.current?.focus();
        } else { onClose(); anchor.focus({ preventScroll: true }); }
      }
    };
    document.addEventListener('pointerdown', pointer);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', pointer);
      document.removeEventListener('keydown', key);
    };
  }, [anchor, keyboardSelection, onClose, manageOpen]);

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
    mounted && hasResumeProgress(entry) ? (watchable ? 'Resume watching' : 'Continue reading') : watchable ? 'Watch' : 'Read';

  return createPortal(
    <section
      ref={panel}
      id="shelf-selected-details"
      role="dialog"
      aria-label={'Story selection for ' + entry.title}
      className="shelf-preview-popover"
      style={placement}
    >
      <div className="shelf-preview-header">
        <div className="shelf-preview-summary">
          <PhysicalBookLarge entry={entry} coverUrl={coverUrl} />
          <div className="shelf-preview-heading">
            <p className="shelf-preview-eyebrow">{format}{year ? ' · ' + year : ''}</p>
            <h2 className="shelf-preview-title">{entry.title}</h2>
            <span className="shelf-preview-status">{choices.find(choice => choice.value === entry.status)?.label}</span>
          </div>
        </div>
        <button
          ref={closeButton}
          type="button"
          onClick={closeAndFocus}
          aria-label="Close selection"
          className="shelf-selection-close pk-touch-target"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>

      <div className="shelf-selection-info">
        {synopsis && <p className="line-clamp-3 shelf-preview-synopsis">{synopsis}</p>}

        <div className="shelf-preview-progress">
          <div className="shelf-preview-progress-meta">
            <span>{progress.label}</span>
            {progress.percent !== null && <span className="tabular-nums text-accent">{progress.percent}%</span>}
          </div>
          {progress.percent !== null && (
            <div className="shelf-progress-track" aria-hidden="true">
              <span style={{ width: progress.percent + '%' }} />
            </div>
          )}
        </div>

        <div className="shelf-preview-actions">
          <Link
            href={shelfResumeUrl(entry)}
            className={buttonClasses({ variant: 'primary', size: 'md', className: 'flex-1 justify-center' })}
          >
            {action}
          </Link>
          <Link
            href={storyPath({ id: entry.storyId, title: entry.title })}
            className={buttonClasses({ variant: 'secondary', size: 'md' })}
          >
            View story
          </Link>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={isFavorite}
            title={isFavorite ? 'Favorited' : 'Favorite'}
            aria-label={isFavorite ? 'Remove ' + entry.title + ' from favorites' : 'Add ' + entry.title + ' to favorites'}
            className="shelf-preview-fav pk-touch-target"
          >
            <Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        </div>

        <div className="shelf-preview-section shelf-preview-rating-row">
          <p className="shelf-preview-label">Your rating</p>
          <div className="shelf-preview-stars" role="group" aria-label="Story rating">
            {[1, 2, 3, 4, 5].map(value => (
              <button
                key={value}
                type="button"
                aria-label={'Rate ' + entry.title + ' ' + value + ' out of 5'}
                aria-pressed={entry.rating === value}
                data-filled={Boolean(entry.rating && value <= entry.rating)}
                onClick={() => onSetRating(entry.rating === value ? null : value)}
              >
                <Star size={18} fill={entry.rating && value <= entry.rating ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <div className="shelf-preview-section">
          <button
            ref={manageButton}
            type="button"
            aria-expanded={manageOpen}
            aria-controls={managementId}
            aria-label={'Manage ' + entry.title}
            onClick={() => { setManageOpen(value => !value); setConfirmReset(false); setConfirmRemove(false); }}
            className="shelf-preview-manage"
          >
            <span>Shelf status</span>
            <span>{choices.find(choice => choice.value === entry.status)?.label} <ChevronDown size={15} aria-hidden="true" /></span>
          </button>
          <div id={managementId} className="shelf-management-transition" data-open={manageOpen} aria-hidden={!manageOpen} inert={!manageOpen}>
            <div className="shelf-management-clip">
              <div className="shelf-selection-management" role="group" aria-label={'Manage ' + entry.title}>
                {choices.map(choice => (
                  <button
                    key={choice.value}
                    type="button"
                    aria-pressed={entry.status === choice.value}
                    className="shelf-preview-option"
                    onClick={() => {
                      manageButton.current?.focus({ preventScroll: true });
                      onUpdateStatus(choice.value);
                      setManageOpen(false);
                    }}
                  >
                    <span>{choice.label}</span>
                    {entry.status === choice.value && <Check size={15} className="text-accent" aria-hidden="true" />}
                  </button>
                ))}
                {entry.progress > 0 && (
                  <button
                    type="button"
                    className="shelf-preview-option"
                    onClick={() => {
                      if (!confirmReset) { setConfirmReset(true); return; }
                      manageButton.current?.focus({ preventScroll: true });
                      onResetProgress();
                      setManageOpen(false);
                      setConfirmReset(false);
                    }}
                  >
                    <span className="inline-flex items-center gap-2">
                      <RotateCcw size={14} aria-hidden="true" />
                      {confirmReset ? 'Confirm reset progress?' : 'Reset progress'}
                    </span>
                  </button>
                )}
                <div className="shelf-preview-remove">
                  {confirmRemove ? (
                    <div role="group" aria-label="Confirm removal" className="shelf-preview-confirm">
                      <p>Remove from your shelf?</p>
                      <div className="shelf-preview-confirm-actions">
                        <button type="button" className="shelf-preview-cancel" onClick={() => setConfirmRemove(false)}>
                          Cancel
                        </button>
                        <button type="button" className="shelf-preview-danger-btn" onClick={onRemove}>
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={'Remove ' + entry.title + ' from shelf'}
                      className="shelf-preview-danger"
                      onClick={() => setConfirmRemove(true)}
                    >
                      <Trash2 size={14} aria-hidden="true" /> Remove from shelf
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>,
    document.body
  );
}
