'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import type { HealthStatus } from '@/lib/streaming/types';

export interface ServerOptionItem {
  id: string;
  name: string;
  format: 'HLS' | 'MP4' | 'Embed';
  status: HealthStatus;
  latencyMs?: number;
  disabled?: boolean;
}

interface ServerSelectorProps {
  options: ServerOptionItem[];
  selectedId: string;
  switchingId?: string | null;
  onSelect: (id: string) => void;
}

const STATUS_COPY: Record<HealthStatus, string> = {
  healthy: 'Available',
  degraded: 'Slow response',
  unavailable: 'Temporarily unavailable',
};

export function ServerSelector({
  options,
  selectedId,
  switchingId = null,
  onSelect,
}: ServerSelectorProps) {
  if (!options.length) return null;

  return (
    <section
      aria-label="Streaming servers"
      className="rounded-2xl border border-border bg-surface p-3.5 sm:p-4"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-muted">
          Streaming Servers
        </p>
        {switchingId && (
          <span role="status" className="inline-flex items-center gap-1.5 text-[11px] text-accent">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            Switching streaming server…
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {options.map((opt) => {
          const selected = opt.id === selectedId;
          const isUnavailable = opt.disabled || opt.status === 'unavailable';
          const isSwitching = switchingId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={isUnavailable}
              aria-pressed={selected}
              onClick={() => onSelect(opt.id)}
              className={`group relative flex min-h-11 items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
                selected
                  ? 'border-accent bg-elevated text-ink'
                  : 'border-border bg-bg text-ink hover:border-accent hover:bg-elevated'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    selected
                      ? 'bg-accent'
                      : opt.status === 'healthy'
                        ? 'bg-sage'
                        : opt.status === 'degraded'
                          ? 'bg-accent opacity-60'
                          : 'bg-rose opacity-70'
                  }`}
                />
                <span className="truncate font-display text-xs font-semibold text-ink">
                  {opt.name}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 text-[10px]">
                <span
                  className={`rounded px-1.5 py-0.5 font-semibold tracking-wide ${
                    opt.format === 'HLS'
                      ? 'bg-surface text-accent'
                      : 'bg-surface text-muted'
                  }`}
                >
                  {opt.format}
                </span>
                <span className="text-muted">
                  {isSwitching
                    ? 'Loading…'
                    : opt.latencyMs && opt.status === 'healthy'
                      ? `${opt.latencyMs}ms`
                      : STATUS_COPY[opt.status]}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
