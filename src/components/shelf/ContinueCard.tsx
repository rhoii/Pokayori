'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { ArrowRight, Check, Ellipsis, Eye, ListMinus, Play, Trash2 } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import type { ShelfEntry } from '@/types/story';
import { continueMaterial, isWatchableMedia, shelfPlaybackDetail, shelfProgress, shelfResumeUrl, SHELF_FORMATS, type ShelfFormat } from './shelfView';

export function ContinueCard({ entry, coverUrl, format, onComplete, onRemoveContinue, onRemoveShelf }: {
  entry: ShelfEntry; coverUrl: string | null; format?: ShelfFormat;
  onComplete: () => void; onRemoveContinue: () => void; onRemoveShelf: () => void;
}) {
  const progress = shelfProgress(entry, true);
  const playbackDetail = shelfPlaybackDetail(entry);
  const resume = isWatchableMedia(entry.mediaType) ? 'Resume watching' : 'Resume reading';
  const category = format ?? entry.displayCategory ?? entry.mediaType;
  const label = category === 'unclassified' ? 'Unclassified animation' : SHELF_FORMATS.find(item => item.id === category)?.label;
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const height = menu.current?.offsetHeight || 230;
      setPosition({ left: Math.max(8, Math.min(rect.right - 190, window.innerWidth - 198)),
        top: rect.bottom + height + 8 <= window.innerHeight ? rect.bottom + 4 : Math.max(8, rect.top - height - 4) });
    };
    const outside = (event: PointerEvent) => {
      if (!trigger.current?.contains(event.target as Node) && !menu.current?.contains(event.target as Node)) setOpen(false);
    };
    place();
    menu.current?.querySelector<HTMLElement>('a, button')?.focus();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);

  const close = () => { setOpen(false); trigger.current?.focus(); };
  return <div className="shelf-continue-item" data-material={continueMaterial(entry.storyId)}>
    <span className="shelf-card-fittings" aria-hidden="true" />
    <Link href={shelfResumeUrl(entry)} className="shelf-continue-link"
      aria-label={resume + ' ' + entry.title + ', ' + progress.label + (progress.percent === null ? '' : ', ' + progress.percent + '%')}>
      <span className="shelf-continue-cover">
        <SafeCoverImage src={coverUrl} alt="" mediaType={entry.mediaType} className="h-full w-full object-contain" />
      </span>
      <span className="shelf-continue-body">
        <span className="shelf-continue-title-wrap">
          <span className="shelf-continue-title">{entry.title}</span>
          <span className="shelf-continue-title-tooltip" aria-hidden="true">{entry.title}</span>
        </span>
        <span className="shelf-continue-context">{progress.label}{label && ' · ' + label}</span>
        {(playbackDetail || progress.percent !== null) && <span className="shelf-continue-progress">
          {playbackDetail}{playbackDetail && progress.percent !== null && ' · '}
          {progress.percent !== null && progress.percent + '%'}
        </span>}
        <span className="shelf-continue-bottom">
          {progress.percent !== null && <span className="shelf-progress-track" aria-hidden="true"><span style={{ width: progress.percent + '%' }} /></span>}
          <span className="shelf-resume-action">Resume <ArrowRight size={13} aria-hidden="true" /></span>
        </span>
      </span>
    </Link>
    <button ref={trigger} type="button" className="shelf-continue-menu-trigger" aria-label={'Continue options for ' + entry.title}
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} onClick={() => setOpen(value => !value)}>
      <Ellipsis size={19} />
    </button>
    {open && createPortal(<div ref={menu} id={menuId} role="menu" aria-label={'Options for ' + entry.title}
      className="shelf-continue-menu" style={position} onKeyDown={event => {
        const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
        const index = items.indexOf(document.activeElement as HTMLElement);
        if (event.key === 'Escape') { event.preventDefault(); close(); }
        else if (event.key === 'Tab') setOpen(false);
        else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && items.length) {
          event.preventDefault();
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
            (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          items[next].focus();
        }
      }}>
      <Link role="menuitem" href={shelfResumeUrl(entry)} onClick={() => setOpen(false)}><Play size={15} /> Resume</Link>
      <Link role="menuitem" href={storyPath({ id: entry.storyId, title: entry.title })} onClick={() => setOpen(false)}><Eye size={15} /> View story</Link>
      <button type="button" role="menuitem" onClick={() => { close(); onComplete(); }}><Check size={15} /> Mark as completed</button>
      <button type="button" role="menuitem" onClick={() => { close(); onRemoveContinue(); }}><ListMinus size={15} /> Remove from Continue</button>
      <button type="button" role="menuitem" onClick={() => { close(); onRemoveShelf(); }}><Trash2 size={15} /> Remove from My Shelf</button>
    </div>, document.body)}
  </div>;
}
