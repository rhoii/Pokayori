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
  healthy: '',
  degraded: 'Slow',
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
      className="border-y border-border py-2.5"
    >
      {switchingId && (
        <div role="status" className="mb-2 inline-flex items-center gap-1.5 text-xs text-accent">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Switching streaming server…</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5">
        {options.map((opt) => {
          const selected = opt.id === selectedId;
          const isUnavailable = opt.disabled || opt.status === 'unavailable';
          const isSwitching = switchingId === opt.id;
          const meta = isSwitching
            ? 'Loading…'
            : opt.latencyMs && opt.status === 'healthy'
              ? `${opt.latencyMs}ms`
              : STATUS_COPY[opt.status];

          return (
            <button
              key={opt.id}
              type="button"
              disabled={isUnavailable}
              aria-pressed={selected}
              onClick={() => onSelect(opt.id)}
              className={`group relative inline-flex min-h-9 items-center gap-2 rounded-md px-3 py-1.5 text-left text-xs transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
                selected
                  ? 'bg-surface font-semibold text-ink'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              {selected && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-accent"
                />
              )}
              <span className="truncate font-medium">{opt.name}</span>
              <span
                className={`text-[10px] tracking-wide ${
                  opt.format === 'HLS'
                    ? selected
                      ? 'text-accent'
                      : 'text-accent opacity-80'
                    : 'text-muted opacity-75'
                }`}
              >
                {opt.format}
              </span>
              {meta && (
                <span className="text-[10px] tabular-nums text-muted">
                  {meta}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
