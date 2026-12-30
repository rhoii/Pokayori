'use client';

import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ShelfEntry } from '@/types/story';
import { PhysicalBook } from './PhysicalBook';
import { displayBookDimensions, packShelfRows, type ShelfFormat } from './shelfView';

type ShelfGroup = { id: ShelfFormat; label: string; entries: ShelfEntry[] };

export function visibleShelfRows(rows: ShelfEntry[][], expanded: boolean, searching: boolean) {
  return expanded || searching ? rows : rows.slice(0, 2);
}

export function ShelfWall({ groups, getCover, onSelect, readStorage, selectedId, searching = false }: {
  groups: ShelfGroup[];
  getCover: (entry: ShelfEntry) => string | null;
  onSelect: (entry: ShelfEntry, anchor?: HTMLButtonElement, keyboard?: boolean) => void;
  readStorage: boolean;
  selectedId: string | null;
  searching?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = () => {
      if (element.clientWidth > 0) setWidth(element.clientWidth);
      setCompact(window.innerWidth <= 600);
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  return <div ref={host} className="shelf-wall-host">
    <div className="shelf-wall">
      {groups.filter(group => group.entries.length > 0).map(group => <section key={group.id} aria-label={group.label} className="shelf-compartment">
          <div className="shelf-compartment-heading">
            <div className="shelf-nameplate">
              <h2>{group.label}</h2><span>{group.entries.length} {group.entries.length === 1 ? 'story' : 'stories'}</span>
            </div>
          </div>
          <ShelfBookcase entries={group.entries} getCover={getCover} onSelect={onSelect}
            readStorage={readStorage} selectedId={selectedId} compact={compact}
            searching={searching} availableWidth={Math.max(1, width - 10 - (compact ? 24 : 32) - 2)} />
      </section>)}
    </div>
  </div>;
}

export function ShelfBookcase({ entries, getCover, onSelect, readStorage, selectedId, availableWidth, compact, searching = false }: {
  entries: ShelfEntry[];
  getCover: (entry: ShelfEntry) => string | null;
  onSelect: (entry: ShelfEntry, anchor?: HTMLButtonElement, keyboard?: boolean) => void;
  readStorage: boolean;
  selectedId?: string | null;
  availableWidth: number;
  compact: boolean;
  searching?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const rowsId = useId();
  const width = availableWidth;
  const gap = compact ? 10 : width < 960 ? 18 : 22;
  const bookWidth = displayBookDimensions(entries[0]?.storyId ?? '').width;
  const twoBookScale = (width - gap - 2) / (2 * bookWidth);
  const scale = compact && twoBookScale >= .8 && twoBookScale < 1
    ? twoBookScale
    : Math.min(1, width / bookWidth);
  const renderedBookWidth = Math.round(bookWidth * scale);
  const capacity = Math.max(1, Math.floor((width + gap) / (renderedBookWidth + gap)));
  const rows = useMemo(() => packShelfRows(entries, width,
    id => Math.round(displayBookDimensions(id).width * scale), gap), [entries, width, scale, gap]);
  return <div className="shelf-compartment-body">
    <div className="shelf-case-rows" id={rowsId}>
      {visibleShelfRows(rows, expanded, searching).map((row, index) => <div key={index} className="shelf-case-row">
        <div className="shelf-case-interior" style={{ gridTemplateColumns: `repeat(${capacity}, minmax(0, 1fr))` }}>
          <div className="shelf-case-lighting" aria-hidden="true">
            {row.map(entry => <span key={entry.storyId} className="shelf-case-light-pool"><i /></span>)}
          </div>
          {row.map(entry => <PhysicalBook key={entry.storyId} entry={entry} coverUrl={getCover(entry)}
            onSelect={onSelect} readStorage={readStorage} scale={scale} selected={selectedId === entry.storyId} />)}
        </div>
        <div className="shelf-case-plank" aria-hidden="true" />
      </div>)}
    </div>
    {rows.length > 2 && !searching && <button type="button" className="shelf-case-expand"
      aria-expanded={expanded} aria-controls={rowsId} onClick={() => setExpanded(value => !value)}>
      {expanded ? 'Show less' : 'View all ' + entries.length + ' stories'}
    </button>}
  </div>;
}
