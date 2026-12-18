'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<SelectOption<T>>;
  'aria-label'?: string;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  size?: 'sm' | 'md';
  triggerLabel?: string;
  active?: boolean;
  className?: string;
  menuClassName?: string;
}

export function Select<T extends string = string>({
  value,
  onValueChange,
  options,
  'aria-label': ariaLabel,
  id,
  placeholder = 'Select…',
  disabled = false,
  searchable,
  searchPlaceholder = 'Filter options…',
  size = 'md',
  triggerLabel,
  active = false,
  className = '',
  menuClassName = '',
}: SelectProps<T>) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);
  const typeAheadRef = useRef('');
  const typeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    minWidth: number;
    maxHeight: number;
    placement: 'bottom' | 'top';
  }>({ top: 0, left: 0, minWidth: 160, maxHeight: 280, placement: 'bottom' });

  useEffect(() => {
    setMounted(true);
  }, []);

  const showSearch = searchable ?? options.length >= 16;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const gap = 6;
    const margin = 8;
    const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
    const spaceAbove = rect.top - gap - margin;
    const preferTop = spaceBelow < 180 && spaceAbove > spaceBelow;
    const placement: 'bottom' | 'top' = preferTop ? 'top' : 'bottom';
    const maxHeight = Math.max(120, Math.min(288, placement === 'bottom' ? spaceBelow : spaceAbove));
    const minWidth = Math.max(rect.width, 150);
    const maxAllowedLeft = Math.max(margin, window.innerWidth - minWidth - margin);
    const left = Math.min(Math.max(margin, rect.left), maxAllowedLeft);
    const top = placement === 'bottom' ? rect.bottom + gap : rect.top - gap;

    setCoords({ top, left, minWidth, maxHeight, placement });
  }, []);

  const closeMenu = useCallback((restoreFocus = true) => {
    setOpen(false);
    setQuery('');
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const openMenu = useCallback(() => {
    if (disabled) return;
    updatePosition();
    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setHighlightedIndex(idx >= 0 ? idx : options.findIndex((o) => !o.disabled));
    setOpen(true);
  }, [disabled, options, updatePosition, value]);

  // Position & outside-click / Escape / scroll handling while open
  useEffect(() => {
    if (!open) return;
    updatePosition();

    const raf = requestAnimationFrame(() => {
      if (showSearch) {
        searchRef.current?.focus();
      } else {
        activeOptionRef.current?.scrollIntoView({ block: 'nearest' });
      }
    });

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeMenu(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      }
    };

    const onViewportChange = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      updatePosition();
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, showSearch, updatePosition, closeMenu]);

  const moveHighlight = useCallback(
    (delta: 1 | -1) => {
      if (!filteredOptions.length) return;
      let next = highlightedIndex;
      for (let step = 0; step < filteredOptions.length; step++) {
        next = (next + delta + filteredOptions.length) % filteredOptions.length;
        if (!filteredOptions[next]?.disabled) {
          setHighlightedIndex(next);
          return;
        }
      }
    },
    [filteredOptions, highlightedIndex]
  );

  const selectOption = useCallback(
    (opt: SelectOption<T>) => {
      if (opt.disabled) return;
      if (opt.value !== value) {
        onValueChange(opt.value);
      }
      closeMenu(true);
    },
    [closeMenu, onValueChange, value]
  );

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else if (e.key === 'ArrowDown') {
        moveHighlight(1);
      } else if (e.key === 'ArrowUp') {
        moveHighlight(-1);
      } else if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
        selectOption(filteredOptions[highlightedIndex]);
      }
      return;
    }

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      typeAheadRef.current += e.key.toLowerCase();
      if (typeTimerRef.current) clearTimeout(typeTimerRef.current);
      typeTimerRef.current = setTimeout(() => {
        typeAheadRef.current = '';
      }, 500);
      const matchIdx = options.findIndex(
        (o) => !o.disabled && o.label.toLowerCase().startsWith(typeAheadRef.current)
      );
      if (matchIdx >= 0) {
        if (open) setHighlightedIndex(matchIdx);
        else onValueChange(options[matchIdx].value);
      }
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveHighlight(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = filteredOptions.findIndex((o) => !o.disabled);
      if (first >= 0) setHighlightedIndex(first);
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = filteredOptions.length - 1; i >= 0; i--) {
        if (!filteredOptions[i]?.disabled) {
          setHighlightedIndex(i);
          break;
        }
      }
    } else if (e.key === 'Enter') {
      if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
        e.preventDefault();
        selectOption(filteredOptions[highlightedIndex]);
      }
    }
  };

  const sizeClass =
    size === 'sm'
      ? 'min-h-9 px-3 py-1.5 text-xs rounded-[10px]'
      : 'min-h-10 sm:min-h-11 px-3.5 py-2 text-xs sm:text-sm rounded-[11px]';

  const menu =
    open && mounted
      ? createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            onKeyDown={handleMenuKeyDown}
            style={{
              position: 'fixed',
              top: coords.placement === 'bottom' ? `${coords.top}px` : undefined,
              bottom:
                coords.placement === 'top'
                  ? `${window.innerHeight - coords.top}px`
                  : undefined,
              left: `${coords.left}px`,
              minWidth: `${coords.minWidth}px`,
              maxWidth: 'min(22rem, calc(100vw - 16px))',
            }}
            className={`animate-pk-select z-[160] flex flex-col overflow-hidden rounded-[12px] border border-border bg-elevated p-1.5 text-ink shadow-[0_16px_44px_rgba(0,0,0,0.45)] ${menuClassName}`}
          >
            {showSearch && (
              <div className="relative mb-1.5">
                <Search
                  size={13}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted"
                />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="min-h-8 w-full rounded-[8px] border border-border bg-surface pl-8 pr-2.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>
            )}
            <div
              style={{ maxHeight: `${coords.maxHeight}px` }}
              className="flex-1 space-y-0.5 overflow-y-auto"
            >
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-muted">No matches</p>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const selected = opt.value === value;
                  const highlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={opt.value}
                      ref={selected ? activeOptionRef : undefined}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      aria-disabled={opt.disabled || undefined}
                      disabled={opt.disabled}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => selectOption(opt)}
                      className={`flex min-h-[36px] w-full items-center justify-between gap-3 rounded-[8px] px-3 py-1.5 text-left text-xs transition-colors duration-150 sm:text-[13px] ${
                        opt.disabled
                          ? 'cursor-not-allowed text-muted opacity-40'
                          : selected
                            ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] font-medium text-accent'
                            : highlighted
                              ? 'bg-surface text-ink'
                              : 'text-ink hover:bg-surface'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {selected && (
                        <Check size={14} className="shrink-0 text-accent" aria-hidden="true" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => (open ? closeMenu(true) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex items-center justify-between gap-2 border bg-surface text-left font-medium transition-colors duration-150 hover:border-accent/60 focus-visible:border-accent focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45 ${sizeClass} ${
          open
            ? 'border-accent text-ink'
            : active
              ? 'border-[color-mix(in_srgb,var(--accent)_45%,transparent)] text-accent'
              : 'border-border text-ink'
        } ${className}`}
      >
        <span className="min-w-0 flex-1 truncate">
          {triggerLabel ?? (selectedOption ? selectedOption.label : placeholder)}
        </span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform duration-150 ${
            open ? 'rotate-180 text-accent' : ''
          }`}
        />
      </button>
      {menu}
    </>
  );
}
