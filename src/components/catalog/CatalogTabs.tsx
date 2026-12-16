'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';

type Props = {
  label: string;
  panelId: string;
  tabs: readonly { id: string; label: string }[];
  active: number;
  onSelect: (index: number) => void;
};

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function CatalogTabs({ label, panelId, tabs, active, onSelect }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const { canScrollLeft, canScrollRight } = useScrollEdges(listRef, [tabs.length, active]);

  useIsoLayoutEffect(() => {
    const measure = () => {
      const btn = buttonRefs.current[active];
      if (!btn) return;
      const left = btn.offsetLeft;
      const width = btn.offsetWidth;
      if (width <= 0) return;
      setIndicator((prev) =>
        prev.left === left && prev.width === width && prev.ready
          ? prev
          : { left, width, ready: true }
      );
    };
    measure();
    const listEl = listRef.current;
    let ro: ResizeObserver | null = null;
    if (listEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(listEl);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [active, tabs.length]);

  return (
    <div className="relative min-w-0">
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        className="no-scrollbar relative flex w-full justify-between gap-1 overflow-x-auto border-b border-border sm:justify-start sm:gap-5 lg:gap-8"
      >
        {tabs.map((format, index) => (
          <button
            key={format.id}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={panelId + '-' + format.id}
            aria-controls={panelId}
            aria-selected={index === active}
            tabIndex={index === active ? 0 : -1}
            onClick={() => onSelect(index)}
            onKeyDown={(event) => {
              const keys: Record<string, number> = {
                ArrowLeft: (index + tabs.length - 1) % tabs.length,
                ArrowRight: (index + 1) % tabs.length,
                Home: 0,
                End: tabs.length - 1,
              };
              const next = keys[event.key];
              if (next === undefined) return;
              event.preventDefault();
              onSelect(next);
              document.getElementById(panelId + '-' + tabs[next].id)?.focus();
            }}
            className={
              (tabs.length > 3 ? 'max-[374px]:text-xs ' : '') +
              'min-h-11 min-w-11 shrink-0 whitespace-nowrap border-b-2 text-sm font-semibold transition-colors focus-visible:-outline-offset-2 lg:text-base ' +
              (index === active
                ? indicator.ready
                  ? 'border-transparent text-accent'
                  : 'border-accent text-accent'
                : 'border-transparent text-muted hover:text-ink')
            }
          >
            {format.label}
          </button>
        ))}

        {/* Gliding 2px amber bookmark underline */}
        {indicator.ready && (
          <span
            aria-hidden="true"
            data-testid="sliding-tab-indicator"
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-accent transition-[transform,width] duration-200 ease-out"
            style={{
              width: `${indicator.width}px`,
              transform: `translateX(${indicator.left}px)`,
            }}
          />
        )}
      </div>

      {canScrollLeft && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-bg to-transparent"
        />
      )}
      {canScrollRight && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-bg to-transparent"
        />
      )}
    </div>
  );
}
