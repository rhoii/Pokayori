'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ShelfEntry } from '@/types/story';
import { PhysicalBook } from './PhysicalBook';
import { displayBookDimensions, packShelfRows, type ShelfFormat } from './shelfView';

type ShelfGroup = { id: ShelfFormat; label: string; entries: ShelfEntry[] };

export function compartmentWidth(entries: ShelfEntry[]) {
  return Math.min(560, Math.max(270, 44 + entries.reduce((sum, entry) => sum + displayBookDimensions(entry.storyId).width + 18, 0)));
}

export function compartmentSpan(entries: ShelfEntry[], available: number, hasWideGroup = false) {
  const desired = compartmentWidth(entries);
  if (available < 540) return 12;
  if (!hasWideGroup) return available >= 810 ? 4 : 6;
  if (desired >= 420 && available < 648) return 12;
  if (available < 810) {
    if (available < 648) return 6;
    const wideSpan = 7;
    return desired >= 420 ? wideSpan : 12 - wideSpan;
  }
  return desired >= 420 ? 8 : 4;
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
  const wallWidth = Math.min(width, groups.reduce((sum, group) => sum + compartmentWidth(group.entries), 0));
  const hasWideGroup = groups.some(group => compartmentWidth(group.entries) >= 420);
  const allWide = groups.every(group => compartmentWidth(group.entries) >= 420);
  return <div ref={host} className="shelf-wall-host">
    <div className="shelf-wall" style={{ width: wallWidth }}>
      {groups.map(group => <MeasuredCompartment key={group.id} label={group.label}
        span={groups.length === 1 ? 12 : allWide && wallWidth >= 540 ? 6 :
          compartmentSpan(group.entries, wallWidth, hasWideGroup)}>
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
  useLayoutEffect(() => {
    const element = rowsRef.current;
    if (!element) return;
    const measure = () => { if (element.clientWidth > 32) setWidth(element.clientWidth - 32); };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const rows = useMemo(() => packShelfRows(entries, width, id => displayBookDimensions(id).width, 18), [entries, width]);
  return <div className="shelf-compartment-body">
    <div ref={rowsRef} className="shelf-case-rows">
      {rows.map((row, index) => <div key={index} className="shelf-case-row">
        <div className="shelf-case-interior">
          {row.map(entry => <PhysicalBook key={entry.storyId} entry={entry} coverUrl={getCover(entry)}
            onSelect={onSelect} readStorage={readStorage} selected={selectedId === entry.storyId} />)}
        </div>
        <div className="shelf-case-plank" aria-hidden="true" />
      </div>)}
    </div>
  </div>;
}
