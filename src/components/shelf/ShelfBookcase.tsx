'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ShelfEntry } from '@/types/story';
import { PhysicalBook } from './PhysicalBook';
import { displayBookDimensions, packShelfRows, type ShelfFormat } from './shelfView';

type ShelfGroup = { id: ShelfFormat; label: string; entries: ShelfEntry[] };

export function shelfColumns(width: number) {
  return width >= 1100 ? 4 : width >= 850 ? 3 : width >= 580 ? 2 : 1;
}

export function compartmentSpan(entries: ShelfEntry[], available: number, hasOtherGroups = false) {
  const columns = shelfColumns(available);
  const needed = 42 + entries.reduce((sum, entry) => sum + displayBookDimensions(entry.storyId).width + 18, 0);
  const limit = hasOtherGroups && columns > 1 ? columns - 1 : columns;
  return Math.max(1, Math.min(limit, Math.ceil(needed / (available / columns))));
}

export function planShelfLayout<T extends { entries: ShelfEntry[] }>(groups: T[], width: number) {
  const columns = shelfColumns(width);
  if (groups.length <= 1) return groups.map(group => ({ group, span: compartmentSpan(group.entries, width) }));
  const ordered = [...groups].sort((a, b) => b.entries.length - a.entries.length);
  // Keep substantial collections at least two columns wide on desktop.
  // Half-width bays can still fit side by side as the wall grows.
  if (columns >= 4 && ordered.filter(group => group.entries.length >= 4).length >= 2) {
    return ordered.map(group => ({
      group, span: Math.min(Math.ceil(columns / 2), compartmentSpan(group.entries, width, true)),
    }));
  }
  const rowCount = Math.ceil(ordered.length / columns);
  const result: { group: T; span: number }[] = [];
  let index = 0;
  for (let row = 0; row < rowCount; row++) {
    const count = Math.ceil((ordered.length - index) / (rowCount - row));
    const base = Math.floor(columns / count);
    const extra = columns % count;
    for (let i = 0; i < count; i++) {
      result.push({ group: ordered[index++], span: base + (i < extra ? 1 : 0) });
    }
  }
  return result;
}

export function ShelfWall({ groups, getCover, onSelect, readStorage, selectedId }: {
  groups: ShelfGroup[];
  getCover: (entry: ShelfEntry) => string | null;
  onSelect: (entry: ShelfEntry, anchor?: HTMLButtonElement, keyboard?: boolean) => void;
  readStorage: boolean;
  selectedId: string | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = () => { if (element.clientWidth > 0) setWidth(element.clientWidth); };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const columns = shelfColumns(width);
  const arranged = planShelfLayout(groups, width);
  return <div ref={host} className="shelf-wall-host">
    <div className="shelf-wall" style={{ gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))' }}>
      {arranged.map(({ group, span }) => <MeasuredCompartment key={group.id} label={group.label}
        span={span}>
          <div className="shelf-compartment-heading">
            <div className="shelf-nameplate">
              <h2>{group.label}</h2><span>{group.entries.length} {group.entries.length === 1 ? 'story' : 'stories'}</span>
            </div>
          </div>
          <ShelfBookcase entries={group.entries} getCover={getCover} onSelect={onSelect}
            readStorage={readStorage} selectedId={selectedId} />
      </MeasuredCompartment>)}
    </div>
  </div>;
}

function MeasuredCompartment({ label, span, children }: {
  label: string; span: number; children: React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(320);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      if (element.offsetHeight > 0) setHeight(element.offsetHeight);
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  return <section ref={ref} aria-label={label} className="shelf-compartment"
    style={{ gridColumnEnd: 'span ' + span, gridRowEnd: 'span ' + height }}>{children}</section>;
}

export function ShelfBookcase({ entries, getCover, onSelect, readStorage, selectedId }: {
  entries: ShelfEntry[];
  getCover: (entry: ShelfEntry) => string | null;
  onSelect: (entry: ShelfEntry, anchor?: HTMLButtonElement, keyboard?: boolean) => void;
  readStorage: boolean;
  selectedId?: string | null;
}) {
  const rowsRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const element = rowsRef.current;
    if (!element) return;
    const measure = () => {
      const mobile = window.innerWidth <= 600;
      setCompact(mobile);
      const padding = mobile ? 24 : 32;
      if (element.clientWidth > padding) setWidth(element.clientWidth - padding);
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const gap = compact ? 8 : 18;
  const fitScale = (width - gap) / (2 * 165);
  const scale = compact && fitScale >= .84 ? Math.min(1, fitScale) : 1;
  const rows = useMemo(() => packShelfRows(entries, width,
    id => Math.round(displayBookDimensions(id).width * scale), gap), [entries, width, scale, gap]);
  return <div className="shelf-compartment-body">
    <div ref={rowsRef} className="shelf-case-rows">
      {rows.map((row, index) => <div key={index} className="shelf-case-row">
        <div className="shelf-case-interior">
          {row.map(entry => <PhysicalBook key={entry.storyId} entry={entry} coverUrl={getCover(entry)}
            onSelect={onSelect} readStorage={readStorage} scale={scale} selected={selectedId === entry.storyId} />)}
        </div>
        <div className="shelf-case-plank" aria-hidden="true" />
      </div>)}
    </div>
  </div>;
}
