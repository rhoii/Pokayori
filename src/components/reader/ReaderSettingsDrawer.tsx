'use client';

import React, { useState } from 'react';
import { ChevronDown, FolderOpen, Link2, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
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

function SegmentedRow<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium text-muted">{label}</p>
      <div
        role="group"
        aria-label={label}
        className="grid gap-1 rounded-lg border border-border bg-bg p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt.value)}
              className={`min-h-8 rounded-md px-2 py-1 text-xs font-medium transition-colors duration-150 ${
                active
                  ? 'bg-accent font-semibold text-accent-ink'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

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

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Reading settings"
      className="fixed inset-0 z-[120] flex justify-end bg-black/55"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-sm flex-col border-l border-border bg-surface text-ink shadow-cozy-lg">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="font-display text-base font-semibold tracking-tight text-ink">
            Reading preferences
          </h2>
          <button
            type="button"
            aria-label="Close reading settings"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-elevated hover:text-ink"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Preferences Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <SegmentedRow<ReaderMode>
            label="Reading layout"
            value={effectiveMode}
            onChange={(mode) => onUpdate({ mode })}
            options={[
              { value: 'vertical', label: 'Continuous' },
              { value: 'single', label: 'Single' },
              { value: 'double', label: 'Double' },
            ]}
          />

          {effectiveMode !== 'vertical' && (
            <SegmentedRow<ReadingDirection>
              label="Reading direction"
              value={effectiveDirection}
              onChange={(direction) => onUpdate({ direction })}
              options={[
                { value: 'rtl', label: 'Right to left' },
                { value: 'ltr', label: 'Left to right' },
              ]}
            />
          )}

          <SegmentedRow<ReaderWidth>
            label="Page width"
            value={prefs.width}
            onChange={(width) => onUpdate({ width })}
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'standard', label: 'Standard' },
              { value: 'wide', label: 'Wide' },
              { value: 'full', label: 'Full' },
            ]}
          />

          <SegmentedRow<ReaderQuality>
            label="Image quality"
            value={prefs.quality}
            onChange={(quality) => onUpdate({ quality })}
            options={[
              { value: 'original', label: 'Original' },
              { value: 'data-saver', label: 'Data saver' },
            ]}
          />

          <SegmentedRow<ReaderBackground>
            label="Reader surface"
            value={prefs.background}
            onChange={(background) => onUpdate({ background })}
            options={[
              { value: 'espresso', label: 'Espresso' },
              { value: 'obsidian', label: 'Obsidian' },
              { value: 'sepia', label: 'Sepia' },
              { value: 'paper', label: 'Paper' },
            ]}
          />

          {effectiveMode === 'vertical' && (
            <SegmentedRow<AutoScrollSpeed>
              label="Auto-scroll"
              value={prefs.autoScroll}
              onChange={(autoScroll) => onUpdate({ autoScroll })}
              options={[
                { value: 0, label: 'Off' },
                { value: 1, label: 'Slow' },
                { value: 2, label: 'Medium' },
                { value: 3, label: 'Fast' },
              ]}
            />
          )}

          {/* Auto-hide chrome toggle */}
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

          {/* Secondary Local Reading Options (kept out of primary reading canvas) */}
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

        {/* Footer: Reset */}
        <div className="border-t border-border px-5 py-3">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-accent"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset preferences</span>
          </button>
        </div>
      </div>
    </div>
  );
}
