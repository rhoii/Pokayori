'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, LayoutPanelLeft } from 'lucide-react';

export const EPISODE_LAYOUT_OPTIONS = [
  { value: 'below', label: 'Below player' },
  { value: 'beside', label: 'Beside player' },
] as const;
type EpisodeLayout = typeof EPISODE_LAYOUT_OPTIONS[number]['value'];

export function EpisodeLayoutControl({ value, onChange, showLabel = false }: {
  value: EpisodeLayout;
  onChange: (value: EpisodeLayout) => void;
  showLabel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState<React.CSSProperties>({});
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const id = React.useId();

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(180, window.innerWidth - 16);
      const height = menu.current?.offsetHeight || 90;
      const below = window.innerHeight - rect.bottom - 8;
      const top = below >= height + 6 ? rect.bottom + 6 : Math.max(8, rect.top - height - 6);
      setPosition({ width, left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
        top, maxHeight: Math.max(1, window.innerHeight - top - 8) });
    };
    place();
    options.current[EPISODE_LAYOUT_OPTIONS.findIndex(option => option.value === value)]?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !menu.current?.contains(target)) setOpen(false);
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, value]);

  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }); };
  return <>
    <button ref={trigger} type="button" className="sidebar-layout-trigger" aria-label="Change episode layout"
      aria-haspopup="listbox" aria-expanded={open} aria-controls={id} onClick={() => setOpen(current => !current)}
      onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true); }
        if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); }
      }}>
      <LayoutPanelLeft size={13} aria-hidden="true" />{showLabel && <span>Layout</span>}<ChevronDown size={13} className="sidebar-layout-chevron" aria-hidden="true" />
    </button>
    {mounted && createPortal(<div ref={menu} id={id} role="listbox" aria-label="Episode layout"
      className="sidebar-layout-menu" data-open={open} aria-hidden={!open} inert={!open} style={position}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
        if (event.key === 'Tab') { setOpen(false); return; }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const index = options.current.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 :
          (index + (event.key === 'ArrowDown' ? 1 : -1) + 2) % 2;
        options.current[next]?.focus();
      }}>
      {EPISODE_LAYOUT_OPTIONS.map((option, index) => <button key={option.value} ref={element => { options.current[index] = element; }}
        type="button" role="option" aria-selected={value === option.value} tabIndex={-1}
        onClick={() => { close(); onChange(option.value); }}>
        {option.label}{value === option.value && <Check size={15} aria-hidden="true" />}
      </button>)}
    </div>, document.body)}
  </>;
}
