'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Bookmark, Clock, RotateCcw, Search, Star, X } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useOptionalShelf } from '@/lib/store/shelfStore';
import type { ShelfEntry, StoryItem } from '@/types/story';

const RECENT_KEY = 'pokayori:recent-searches:v1';
const CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 30;

const searchCache = new Map<string, { items: StoryItem[]; ts: number }>();
const inflightSearches = new Map<string, Promise<StoryItem[]>>();

const TYPE_LABEL: Record<string, string> = {
  movie: 'Film',
  tv: 'TV Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

function loadRecent(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

function writeRecent(items: string[]): string[] {
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(RECENT_KEY);
    } else {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore storage errors
  }
  return items;
}

function saveRecent(term: string): string[] {
  const clean = term.trim();
  if (!clean) return loadRecent();
  const next = [clean, ...loadRecent().filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
  return writeRecent(next);
}

function formatShelfProgress(entry: ShelfEntry): string {
  if (entry.status === 'completed') return 'Completed';
  if (entry.progress > 0) {
    return entry.totalUnits
      ? `${entry.progress}/${entry.totalUnits} ${entry.unitLabel}`
      : `${entry.progress} ${entry.unitLabel}`;
  }
  return 'Saved';
}

async function fetchCatalogSearch(query: string, signal: AbortSignal): Promise<StoryItem[]> {
  const key = query.toLowerCase();
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.items;
  }

  let pending = inflightSearches.get(key);
  if (!pending) {
    pending = fetch(`/api/catalog?q=${encodeURIComponent(query)}`, { signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ items?: StoryItem[] }>;
      })
      .then((data) => {
        const items = (data.items ?? []).slice(0, 8);
        if (searchCache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = searchCache.keys().next().value;
          if (oldestKey) searchCache.delete(oldestKey);
        }
        searchCache.set(key, { items, ts: Date.now() });
        return items;
      })
      .finally(() => {
        inflightSearches.delete(key);
      });
    inflightSearches.set(key, pending);
  }

  return pending;
}

interface SearchRow {
  id: string;
  href: string;
  title: string;
  mediaType: StoryItem['mediaType'];
  coverImage: string | null;
  year?: number | null;
  rating?: number | null;
  progressLabel?: string;
}

export function QuickSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const shelf = useOptionalShelf();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveItems, setLiveItems] = useState<StoryItem[]>([]);
  const [liveQuery, setLiveQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!open) return;
    setRecent(loadRecent());
    setActiveIndex(0);
    setError(null);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(focusTimer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setLiveItems([]);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    setLoading(true);
    setError(null);

    const timer = window.setTimeout(() => {
      fetchCatalogSearch(q, controller.signal)
        .then((items) => {
          if (cancelled) return;
          setLiveItems(items);
          setLiveQuery(q);
          setLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setLoading(false);
          setError('Unable to reach the catalog right now.');
        }).finally(() => window.clearTimeout(timeout));
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query, open, retryTick]);

  const shelfMatches = useMemo<SearchRow[]>(() => {
    if (!shelf?.entries?.length) return [];
    const q = query.trim().toLowerCase();
    const list = q
      ? shelf.entries.filter((e) => e.title.toLowerCase().includes(q))
      : shelf.entries.slice(0, 3);
    return list.slice(0, 4).map((e) => ({
      id: `shelf:${e.storyId}`,
      href: `/story/${e.storyId}`,
      title: e.title,
      mediaType: e.mediaType,
      coverImage: e.coverImage,
      progressLabel: formatShelfProgress(e),
    }));
  }, [shelf?.entries, query]);

  const catalogRows = useMemo<SearchRow[]>(() => {
    const shelfStoryIds = new Set(shelfMatches.map((m) => m.href));
    return (liveQuery === query.trim() ? liveItems : [])
      .filter((item) => !shelfStoryIds.has(storyPath(item)))
      .map((item) => ({
        id: `cat:${item.id}`,
        href: storyPath(item),
        title: item.title,
        mediaType: item.mediaType,
        coverImage: item.coverImage,
        year: item.year,
        rating: item.rating,
      }));
  }, [liveItems, liveQuery, query, shelfMatches]);

  const combinedRows = useMemo(
    () => [...shelfMatches, ...catalogRows],
    [shelfMatches, catalogRows]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, combinedRows.length]);

  const navigateTo = useCallback(
    (href: string, searchTerm?: string) => {
      if (searchTerm) setRecent(saveRecent(searchTerm));
      onClose();
      setQuery('');
      router.push(href);
    },
    [onClose, router]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (combinedRows.length > 0) {
        setActiveIndex((prev) => (prev + 1) % combinedRows.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (combinedRows.length > 0) {
        setActiveIndex((prev) => (prev - 1 + combinedRows.length) % combinedRows.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = combinedRows[activeIndex];
      if (selected) {
        navigateTo(selected.href, query.trim() || selected.title);
      } else if (query.trim()) {
        navigateTo(`/explore?q=${encodeURIComponent(query.trim())}`, query.trim());
      }
    }
  };

  const trimmed = query.trim();

  return (
    <Modal
      open={open}
      onClose={onClose}
      ariaLabel="Search Pokayori"
      maxWidthClass="max-w-xl"
      panelClassName="bg-elevated rounded-2xl border-border-subtle"
    >
      <div className="flex flex-col overflow-hidden">
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-3.5 sm:px-5">
          <Search size={17} strokeWidth={1.85} className="shrink-0 text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search stories..."
            aria-label="Search query"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-muted focus:outline-none sm:text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="pk-touch-target inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink sm:h-auto sm:w-auto sm:rounded-md sm:border sm:border-border-subtle sm:bg-surface/80 sm:px-2 sm:py-1 sm:text-xs"
          >
            <X size={16} aria-hidden="true" className="sm:hidden" />
            <span className="hidden sm:inline">Esc</span>
          </button>
        </div>

        {/* Results Body */}
        <div className="max-h-[62vh] overflow-y-auto px-3 py-3 sm:px-4">
          {/* Recent Searches */}
          {!trimmed && recent.length > 0 && (
            <div className="mb-4 px-1.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-medium text-muted">
                  Recent
                </span>
                <button
                  type="button"
                  onClick={() => setRecent(writeRecent([]))}
                  className="text-[11px] text-muted transition-colors hover:text-ink"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((term) => (
                  <div
                    key={term}
                    className="inline-flex items-center rounded-full bg-surface/80 text-xs text-ink/90"
                  >
                    <button
                      type="button"
                      onClick={() => setQuery(term)}
                      className="inline-flex items-center gap-1.5 py-1.5 pl-3 pr-1.5 transition-colors hover:text-accent"
                    >
                      <Clock size={11} className="text-muted" aria-hidden="true" />
                      <span>{term}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${term} from recent searches`}
                      onClick={() => setRecent(writeRecent(recent.filter((t) => t !== term)))}
                      className="rounded-r-full py-1.5 pl-0.5 pr-2.5 text-muted/80 transition-colors hover:text-ink"
                    >
                      <X size={11} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Error State */}
          {error && trimmed.length >= 2 && combinedRows.length === 0 ? (
            <EmptyState
              title="Search couldn't load"
              description={error}
              action={
                <button
                  type="button"
                  onClick={() => setRetryTick((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  Try again
                </button>
              }
            />
          ) : combinedRows.length > 0 ? (
            <div>
              {!trimmed && shelfMatches.length > 0 && (
                <p className="mb-1.5 px-2 text-[11px] font-medium text-muted">
                  On your shelf
                </p>
              )}
              <div role="listbox" aria-label="Search results" className="space-y-0.5">
                {combinedRows.map((row, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => navigateTo(row.href, trimmed || row.title)}
                      className={`group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors ${
                        selected ? 'sm:bg-surface/85' : ''
                      } hover:bg-surface/70`}
                    >
                      <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-bg">
                        <SafeCoverImage
                          src={row.coverImage}
                          alt=""
                          mediaType={row.mediaType}
                          className="h-full w-full"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-[15px] font-medium leading-snug text-ink transition-colors group-hover:text-accent">
                          {row.title}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          <span>{TYPE_LABEL[row.mediaType] ?? row.mediaType}</span>
                          {row.year && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{row.year}</span>
                            </>
                          )}
                          {row.rating !== undefined && row.rating !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 text-accent">
                                <Star size={11} className="fill-accent" aria-hidden="true" />
                                {row.rating.toFixed(1)}
                              </span>
                            </>
                          )}
                          {row.progressLabel && (trimmed || row.progressLabel !== 'Saved') && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-accent">
                                <Bookmark size={10} aria-hidden="true" />
                                {row.progressLabel}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : trimmed.length >= 2 ? (
            loading ? (
              <div className="py-10 text-center text-xs text-muted">
                Searching…
              </div>
            ) : (
              <EmptyState
                title={`No matches for “${trimmed}”`}
                description="Try a shorter title or browse in Explore."
              />
            )
          ) : (
            <div className="py-8 text-center text-xs text-muted">
              Type a title or year, like <span className="text-ink">Frieren</span> or <span className="text-ink">Dune 2021</span>.
            </div>
          )}
        </div>

        {/* Footer: keyboard hints on desktop only; Explore action when searching */}
        <div
          className={`${
            trimmed ? 'flex' : 'hidden sm:flex'
          } items-center justify-between gap-3 border-t border-border-subtle bg-surface/60 px-4 py-2.5 text-xs text-muted sm:px-5`}
        >
          <div className="hidden items-center gap-3 sm:flex">
            <span>
              <kbd className="rounded border border-border-subtle bg-bg px-1.5 py-0.5 text-xs text-ink">↑</kbd>{' '}
              <kbd className="rounded border border-border-subtle bg-bg px-1.5 py-0.5 text-xs text-ink">↓</kbd> navigate
            </span>
            <span>
              <kbd className="rounded border border-border-subtle bg-bg px-1.5 py-0.5 text-xs text-ink">Enter</kbd> open
            </span>
          </div>
          {trimmed && (
            <button
              type="button"
              onClick={() => navigateTo(`/explore?q=${encodeURIComponent(trimmed)}`, trimmed)}
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              See all in Explore
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
