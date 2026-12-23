'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

const VIEWPORT_MARGIN = 8;
const NAVBAR_SAFE_TOP = 72;
const TRIGGER_GAP = 6;
const MENU_MIN_WIDTH = 200;
const MENU_MAX_WIDTH = 240;

let activeSelectCloser: (() => void) | null = null;

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  group?: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<SelectOption<T>>;
  'aria-label'?: string;
  'aria-describedby'?: string;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  size?: 'sm' | 'md';
  variant?: 'default' | 'ghost';
  triggerLabel?: string;
  active?: boolean;
  className?: string;
  menuClassName?: string;
  menuWidth?: number;
  compact?: boolean;
}

export function Select<T extends string = string>({
  value,
  onValueChange,
  options,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  id,
  placeholder = 'Select…',
  disabled = false,
  searchable,
  searchPlaceholder = 'Filter options…',
  size = 'md',
  variant = 'default',
  triggerLabel,
  active = false,
  className = '',
  menuClassName = '',
  menuWidth = MENU_MIN_WIDTH,
  compact = false,
}: SelectProps<T>) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);
  const typeAheadRef = useRef('');
  const typeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxListHeight: number;
    placement: 'bottom' | 'top';
  }>({ top: 0, left: 0, width: MENU_MIN_WIDTH, maxListHeight: 240, placement: 'bottom' });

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

  const closeMenu = useCallback((restoreFocus = true) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (compact && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setClosing(true);
      closeTimer.current = setTimeout(() => { setOpen(false); setClosing(false); }, 160);
    } else {
      setOpen(false);
      setClosing(false);
    }
    setQuery('');
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
    }
  }, [compact]);

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  const updatePosition = useCallback((isScrollUpdate = false) => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return false;
    const rect = trigger.getBoundingClientRect();
    const hasLayout = rect.width > 0 || rect.height > 0;

    // Close if a measured trigger scrolled behind the sticky navbar or out of the viewport
    if (
      hasLayout &&
      (rect.bottom <= (isScrollUpdate ? 64 : 0) ||
        rect.top >= window.innerHeight - VIEWPORT_MARGIN ||
        rect.right <= VIEWPORT_MARGIN ||
        rect.left >= window.innerWidth - VIEWPORT_MARGIN)
    ) {
      return false;
    }

    const spaceBelow = window.innerHeight - rect.bottom - TRIGGER_GAP - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - TRIGGER_GAP - NAVBAR_SAFE_TOP;
    const preferTop = spaceBelow < 180 && spaceAbove > spaceBelow;
    const placement: 'bottom' | 'top' = preferTop ? 'top' : 'bottom';
    const availableSpace = placement === 'bottom' ? spaceBelow : spaceAbove;
    const chromeHeight = showSearch ? 52 : 12;
    const maxListHeight = Math.max(1, Math.min(264, availableSpace - chromeHeight));

    const targetWidth = Math.min(
      Math.max(rect.width, menuWidth),
      Math.max(rect.width, MENU_MAX_WIDTH, menuWidth),
      window.innerWidth - VIEWPORT_MARGIN * 2
    );
    const measuredWidth = menuRef.current?.offsetWidth || targetWidth;
    const maxAllowedLeft = Math.max(
      VIEWPORT_MARGIN,
      window.innerWidth - measuredWidth - VIEWPORT_MARGIN
    );
    const left = Math.min(Math.max(VIEWPORT_MARGIN, rect.left), maxAllowedLeft);
    const top = placement === 'bottom' ? rect.bottom + TRIGGER_GAP : rect.top - TRIGGER_GAP;

    setCoords({ top, left, width: targetWidth, maxListHeight, placement });
    return true;
  }, [showSearch, menuWidth]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setClosing(false);
    if (activeSelectCloser && activeSelectCloser !== closeMenu) {
      activeSelectCloser();
    }
    if (!updatePosition()) return;
    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setHighlightedIndex(idx >= 0 ? idx : options.findIndex((o) => !o.disabled));
    setOpen(true);
  }, [closeMenu, disabled, options, updatePosition, value]);

  // Register active closer so only one dropdown stays open at a time
  useEffect(() => {
    if (!open || closing) return;
    const closeSelf = () => closeMenu(false);
    activeSelectCloser = closeSelf;
    return () => {
      if (activeSelectCloser === closeSelf) {
        activeSelectCloser = null;
      }
    };
  }, [open, closing, closeMenu]);

  // Position & outside-click / Escape / scroll handling while open
  useEffect(() => {
    if (!open || closing) return;
    if (!updatePosition()) {
      closeMenu(false);
      return;
    }

    const raf = requestAnimationFrame(() => {
      if (showSearch) {
        searchRef.current?.focus({ preventScroll: true });
      }
      // Reveal selected option inside the internal list only — never scroll the page
      const list = listRef.current;
      const activeEl = activeOptionRef.current;
      if (list && activeEl) {
        const optionTop = activeEl.offsetTop;
        const optionBottom = optionTop + activeEl.offsetHeight;
        if (optionTop < list.scrollTop) {
          list.scrollTop = optionTop;
        } else if (optionBottom > list.scrollTop + list.clientHeight) {
          list.scrollTop = optionBottom - list.clientHeight;
        }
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
      if (e.key === 'Tab') closeMenu(false);
    };

    const onViewportChange = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      if (!updatePosition(e.type === 'scroll')) {
        closeMenu(false);
      }
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && triggerRef.current) {
      ro = new ResizeObserver(() => {
        if (!updatePosition()) closeMenu(false);
      });
      ro.observe(triggerRef.current);
    }

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, closing, showSearch, updatePosition, closeMenu]);

  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    const list = listRef.current;
    const option = list?.querySelectorAll<HTMLElement>('[role="option"]')[highlightedIndex];
    if (!list || !option) return;
    const top = option.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + option.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top + option.offsetHeight - list.clientHeight;
    }
  }, [open, highlightedIndex]);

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
              width: `${coords.width}px`,
              maxWidth: 'calc(100vw - 16px)',
            }}
            className={`${compact ? '' : 'animate-pk-select'} z-[45] flex flex-col overflow-hidden rounded-[10px] border border-border bg-elevated p-1.5 text-ink shadow-[0_14px_38px_rgba(0,0,0,0.42)] ${closing ? 'pk-select-closing' : ''} ${menuClassName}`}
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
                  className="min-h-8 w-full rounded-[8px] border border-border-subtle bg-surface pl-8 pr-2.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>
            )}
            <div
              ref={listRef}
              style={{ maxHeight: `${coords.maxListHeight}px` }}
              className="flex-1 space-y-0.5 overflow-y-auto [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]"
            >
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-muted">No matches</p>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const selected = opt.value === value;
                  const highlighted = idx === highlightedIndex;
                  return (
                    <React.Fragment key={opt.value}>
                    {opt.group && (idx === 0 || filteredOptions[idx - 1]?.group !== opt.group) && (
                      <p role="presentation" className="px-3 pb-1 pt-2 text-xs text-muted">{opt.group}</p>
                    )}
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
                      <span className={opt.description ? 'min-w-0 whitespace-normal break-words' : 'truncate'}>
                        <span className="block">{opt.label}</span>
                        {opt.description && <span className="mt-0.5 block text-xs font-normal leading-snug text-muted">{opt.description}</span>}
                      </span>
                      {selected && (
                        <Check size={14} className="shrink-0 text-accent" aria-hidden="true" />
                      )}
                    </button>
                    </React.Fragment>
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
        aria-describedby={ariaDescribedBy}
        aria-haspopup="listbox"
        aria-expanded={open && !closing}
        aria-controls={open ? listboxId : undefined}
        onClick={() => (open && !closing ? closeMenu(true) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex items-center justify-between gap-1.5 border text-left font-medium transition-colors duration-150 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45 ${sizeClass} ${
          variant === 'ghost'
            ? open
              ? 'border-transparent bg-surface text-ink'
              : active
                ? 'border-transparent bg-accent-subtle text-accent'
                : 'border-transparent bg-transparent text-muted hover:bg-surface/75 hover:text-ink'
            : `bg-surface hover:border-accent/60 focus-visible:border-accent ${
                open
                  ? 'border-accent text-ink'
                  : active
                    ? 'border-[color-mix(in_srgb,var(--accent)_45%,transparent)] text-accent'
                    : 'border-border text-ink'
              }`
        } ${className}`}
      >
        <span className="min-w-0 flex-1 truncate">
          {triggerLabel ?? (selectedOption ? selectedOption.label : placeholder)}
        </span>
        <ChevronDown
          size={variant === 'ghost' ? 13 : 14}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-accent' : active && variant === 'ghost' ? 'text-accent' : 'text-muted'
          }`}
        />
      </button>
      {menu}
    </>
  );
}
