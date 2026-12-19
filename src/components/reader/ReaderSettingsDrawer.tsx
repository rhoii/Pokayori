'use client';

import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Columns2,
  FolderOpen,
  Link2,
  RotateCcw,
  ScrollText,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ReaderModal } from './ReaderModal';
import type {
  AutoScrollSpeed,
  ReaderBackground,
  ReaderMode,
  ReaderPrefs,
  ReaderQuality,
  ReaderWidth,
  ReadingDirection,
} from '@/lib/manga/readerPrefs';

interface ReaderSettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  prefs: ReaderPrefs;
  effectiveMode: ReaderMode;
  effectiveDirection: ReadingDirection;
  onUpdate: (patch: Partial<ReaderPrefs>) => void;
  onReset: () => void;
  onLocalFiles?: (files: File[]) => void;
  onDirectLinks?: (urls: string[]) => void;
  showLocalOptions?: boolean;
}

const WIDTH_OPTIONS: { value: ReaderWidth; label: string; hint: string }[] = [
  { value: 'compact', label: 'Compact', hint: '580px' },
  { value: 'standard', label: 'Standard', hint: '700–780px' },
  { value: 'wide', label: 'Wide', hint: '900px' },
  { value: 'full', label: 'Full', hint: 'Edge to edge' },
];

const SURFACE_SWATCHES: {
  value: ReaderBackground;
  label: string;
  swatch: string;
  ring: string;
}[] = [
  { value: 'theme', label: 'Theme', swatch: 'var(--bg)', ring: 'var(--accent)' },
  { value: 'espresso', label: 'Espresso', swatch: '#171310', ring: '#d89b52' },
  { value: 'obsidian', label: 'Obsidian', swatch: '#0b0a09', ring: '#d89b52' },
  { value: 'sepia', label: 'Sepia', swatch: '#221b15', ring: '#d89b52' },
  { value: 'paper', label: 'Paper', swatch: '#ece4d8', ring: '#9c5a18' },
];

export function ReaderSettingsDrawer({
  open,
  onClose,
  prefs,
  effectiveMode,
  effectiveDirection,
  onUpdate,
  onReset,
  onLocalFiles,
  onDirectLinks,
  showLocalOptions = true,
}: ReaderSettingsDrawerProps) {
  const [localExpanded, setLocalExpanded] = useState(false);
  const [linksInput, setLinksInput] = useState('');
  const [linkError, setLinkError] = useState('');

  const widthIndex = Math.max(
    0,
    WIDTH_OPTIONS.findIndex((w) => w.value === prefs.width)
  );
  const activeWidthMeta = WIDTH_OPTIONS[widthIndex];

  return (
    <ReaderModal open={open} onClose={onClose} ariaLabel="Reading settings" maxWidthClass="max-w-[520px]">
      {/* Modal Header */}
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink">
          Reading preferences
        </h2>
        <button
          type="button"
          aria-label="Close reading settings"
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-elevated hover:text-ink"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
        {/* 1. Reading Layout (Visual Preview Cards) */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted">Reading layout</p>
          <div role="group" aria-label="Reading layout" className="grid grid-cols-3 gap-2.5">
            {(
              [
                { value: 'single', label: 'Single page', desc: 'Portrait volume', Icon: BookOpen },
                { value: 'double', label: 'Double page', desc: 'Two-page spread', Icon: Columns2 },
                { value: 'vertical', label: 'Continuous', desc: 'Vertical scroll', Icon: ScrollText },
              ] as const
            ).map(({ value, label, desc, Icon }) => {
              const active = effectiveMode === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdate({ mode: value })}
                  className={`flex flex-col items-start gap-1.5 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 ${
                    active
                      ? 'border-accent bg-elevated text-ink'
                      : 'border-border bg-bg text-muted hover:border-accent/60 hover:text-ink'
                  }`}
                >
                  <Icon
                    size={16}
                    aria-hidden="true"
                    className={active ? 'text-accent' : 'text-muted'}
                  />
                  <span className="text-xs font-semibold leading-tight text-ink">{label}</span>
                  <span className="text-[10px] leading-tight text-muted">{desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Page Width Slider */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="pk-reader-width-slider" className="text-xs font-medium text-muted">
              Page width
            </label>
            <span className="text-xs font-medium text-accent">
              {activeWidthMeta.label} · {activeWidthMeta.hint}
            </span>
          </div>
          <div className="space-y-1.5">
            <input
              id="pk-reader-width-slider"
              aria-label="Page width"
              type="range"
              min={0}
              max={WIDTH_OPTIONS.length - 1}
              step={1}
              value={widthIndex}
              onChange={(e) => {
                const next = WIDTH_OPTIONS[Number(e.target.value)]?.value;
                if (next) onUpdate({ width: next });
              }}
              className="w-full cursor-pointer accent-accent"
            />
            <div className="flex justify-between text-[10px] text-muted">
              {WIDTH_OPTIONS.map((w) => (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => onUpdate({ width: w.value })}
                  className={`transition-colors ${
                    prefs.width === w.value ? 'font-semibold text-accent' : 'hover:text-ink'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3. Reading Direction (only shown in Single / Double page mode) */}
        {effectiveMode !== 'vertical' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-muted">Reading direction</p>
            <div
              role="group"
              aria-label="Reading direction"
              className="inline-flex rounded-lg border border-border bg-bg p-0.5"
            >
              {(
                [
                  { value: 'rtl', label: 'Right to left' },
                  { value: 'ltr', label: 'Left to right' },
                ] as { value: ReadingDirection; label: string }[]
              ).map((opt) => {
                const active = effectiveDirection === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdate({ direction: opt.value })}
                    className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                      active ? 'bg-accent font-semibold text-accent-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. Reader Surface (Actual Color Swatches) */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted">Reader surface</p>
          <div role="group" aria-label="Reader surface" className="grid grid-cols-5 gap-2">
            {SURFACE_SWATCHES.map((s) => {
              const active = prefs.background === s.value;
              return (
                <button
                  key={s.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdate({ background: s.value })}
                  className={`flex flex-col items-center gap-1.5 rounded-lg border px-2 py-2.5 text-xs transition-colors duration-150 ${
                    active
                      ? 'border-accent bg-elevated font-semibold text-ink'
                      : 'border-border bg-bg text-muted hover:border-accent/60 hover:text-ink'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="relative flex h-6 w-6 items-center justify-center rounded-full border border-white/15"
                    style={{
                      backgroundColor: s.swatch,
                      boxShadow: active ? `0 0 0 2px ${s.ring}` : undefined,
                    }}
                  >
                    {active && (
                      <Check
                        size={12}
                        className={s.value === 'paper' ? 'text-[#221c17]' : 'text-[#f2ebe1]'}
                        strokeWidth={2.5}
                      />
                    )}
                  </span>
                  <span className="text-[11px]">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          {effectiveMode !== 'vertical' && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted">Page fit</p>
              <div role="group" aria-label="Page fit" className="flex gap-2">
                {([['width', 'Fit width'], ['screen', 'Fit screen']] as const).map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={prefs.fit === value}
                    onClick={() => onUpdate({ fit: value })}
                    className={`pk-touch-target rounded-lg px-3 py-2 text-xs ${prefs.fit === value ? 'bg-accent text-accent-ink' : 'bg-bg text-ink'}`}>{label}</button>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">Page spacing</p>
            <div role="group" aria-label="Page spacing" className="flex gap-2">
              {([['none', 'None'], ['small', 'Small'], ['comfortable', 'Comfortable']] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={prefs.spacing === value}
                  onClick={() => onUpdate({ spacing: value })}
                  className={`pk-touch-target rounded-lg px-3 py-2 text-xs ${prefs.spacing === value ? 'bg-accent text-accent-ink' : 'bg-bg text-ink'}`}>{label}</button>
              ))}
            </div>
          </div>
          <label className="flex min-h-10 items-center justify-between gap-3 text-sm text-ink">
            Reading progress
            <input type="checkbox" className="h-5 w-5 accent-accent" checked={prefs.showProgress}
              onChange={(event) => onUpdate({ showProgress: event.target.checked })} />
          </label>
        </div>

        {/* 5. Image Quality & Auto-Scroll */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">Image quality</p>
            <div
              role="group"
              aria-label="Image quality"
              className="inline-flex w-full rounded-lg border border-border bg-bg p-0.5"
            >
              {(
                [
                  { value: 'original', label: 'Original' },
                  { value: 'data-saver', label: 'Data saver' },
                ] as { value: ReaderQuality; label: string }[]
              ).map((opt) => {
                const active = prefs.quality === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdate({ quality: opt.value })}
                    className={`min-h-8 flex-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                      active ? 'bg-accent font-semibold text-accent-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {effectiveMode === 'vertical' && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted">Auto-scroll</p>
              <div
                role="group"
                aria-label="Auto-scroll"
                className="inline-flex w-full rounded-lg border border-border bg-bg p-0.5"
              >
                {(
                  [
                    { value: 0, label: 'Off' },
                    { value: 1, label: 'Slow' },
                    { value: 2, label: 'Med' },
                    { value: 3, label: 'Fast' },
                  ] as { value: AutoScrollSpeed; label: string }[]
                ).map((opt) => {
                  const active = prefs.autoScroll === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdate({ autoScroll: opt.value })}
                      className={`min-h-8 flex-1 rounded-md px-1.5 py-1 text-xs font-medium transition-colors duration-150 ${
                        active ? 'bg-accent font-semibold text-accent-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 6. Auto-hide controls switch */}
        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink">Auto-hide controls</p>
            <p className="text-[11px] text-muted">
              Quietly tuck reader controls while scrolling down
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.autoHideChrome}
            aria-label="Auto-hide controls"
            onClick={() => onUpdate({ autoHideChrome: !prefs.autoHideChrome })}
            className={`relative inline-flex h-[20px] w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
              prefs.autoHideChrome ? 'bg-accent' : 'bg-elevated ring-1 ring-inset ring-border'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
                prefs.autoHideChrome
                  ? 'translate-x-[18px] bg-accent-ink'
                  : 'translate-x-[2px] bg-ink opacity-80'
              }`}
            />
          </button>
        </div>

        {/* 7. Secondary Local Reading Options */}
        {showLocalOptions && (onLocalFiles || onDirectLinks) && (
          <div className="border-t border-border pt-4">
            <button
              type="button"
              aria-expanded={localExpanded}
              onClick={() => setLocalExpanded((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-muted transition-colors hover:text-ink"
            >
              <span>Open your own pages</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`transition-transform duration-150 ${localExpanded ? 'rotate-180' : ''}`}
              />
            </button>

            {localExpanded && (
              <div className="mt-3 space-y-3 rounded-lg border border-border bg-bg p-3 text-xs">
                {onLocalFiles && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-muted">
                      Files stay on this device and open in filename order.
                    </p>
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent">
                      <FolderOpen size={13} className="text-accent" aria-hidden="true" />
                      <span>Choose chapter images</span>
                      <input
                        type="file"
                        multiple
                        aria-label="Choose chapter images"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="sr-only"
                        onChange={(event) => {
                          const files = Array.from(event.target.files ?? []).sort((a, b) =>
                            a.name.localeCompare(b.name, undefined, { numeric: true })
                          );
                          event.target.value = '';
                          if (files.length) {
                            onLocalFiles(files);
                            onClose();
                          }
                        }}
                      />
                    </label>
                  </div>
                )}

                {onDirectLinks && (
                  <div className="space-y-2 border-t border-border pt-3">
                    <label className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                      <Link2 size={12} aria-hidden="true" />
                      <span>Direct HTTPS image links</span>
                    </label>
                    <textarea
                      aria-label="Image links"
                      className="w-full rounded-md border border-border bg-surface p-2 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                      rows={3}
                      placeholder="One HTTPS image link per line"
                      value={linksInput}
                      onChange={(e) => setLinksInput(e.target.value)}
                    />
                    <Button
                      size="sm"
                      onClick={() => {
                        const urls = linksInput
                          .split(/\r?\n/)
                          .map((line) => line.trim())
                          .filter(Boolean);
                        if (
                          !urls.length ||
                          !urls.every((value) => {
                            try {
                              const url = new URL(value);
                              return url.protocol === 'https:' && !url.username && !url.password;
                            } catch {
                              return false;
                            }
                          })
                        ) {
                          setLinkError('Enter one valid HTTPS image link per line.');
                          return;
                        }
                        setLinkError('');
                        onDirectLinks(urls);
                        onClose();
                      }}
                    >
                      Load pages
                    </Button>
                    {linkError && (
                      <p role="alert" className="text-[11px] text-accent">
                        {linkError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Footer */}
      <div className="flex items-center justify-between border-t border-border px-5 py-3">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-accent"
        >
          <RotateCcw size={13} aria-hidden="true" />
          <span>Reset preferences</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-9 items-center rounded-lg bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:text-accent"
        >
          Done
        </button>
      </div>
    </ReaderModal>
  );
}
