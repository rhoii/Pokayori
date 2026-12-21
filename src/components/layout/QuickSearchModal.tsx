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
      panelClassName="bg-elevated rounded-xl"
    >
      <div className="flex flex-col overflow-hidden">
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
          <Search size={16} strokeWidth={1.85} className="shrink-0 text-accent" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search movies, TV, anime, manga, or your shelf..."
            aria-label="Search query"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="pk-touch-target inline-flex items-center justify-center rounded-lg p-1.5 text-muted transition-colors hover:text-ink"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-md border border-border bg-surface px-2 py-1 text-xs text-muted transition-colors hover:text-ink"
          >
            Esc
          </button>
        </div>

        {/* Results Body */}
        <div className="max-h-[60vh] overflow-y-auto p-3">
          {/* Recent Searches */}
          {!trimmed && recent.length > 0 && (
            <div className="mb-3 px-2">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium tracking-wide text-muted">
                  Recent searches
                </span>
                <button
                  type="button"
                  onClick={() => setRecent(writeRecent([]))}
                  className="text-xs text-muted transition-colors hover:text-ink"
                >
                  Clear all
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((term) => (
                  <div
                    key={term}
                    className="inline-flex items-center rounded-lg border border-border bg-surface text-xs text-ink"
                  >
                    <button
                      type="button"
                      onClick={() => setQuery(term)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 transition-colors hover:text-accent"
                    >
                      <Clock size={12} className="text-muted" aria-hidden="true" />
                      <span>{term}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${term} from recent searches`}
                      onClick={() => setRecent(writeRecent(recent.filter((t) => t !== term)))}
                      className="border-l border-border px-1.5 py-1.5 text-muted transition-colors hover:text-ink"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  Try again
                </button>
              }
            />
          ) : combinedRows.length > 0 ? (
            <div role="listbox" aria-label="Search results" className="space-y-1">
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
                    className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      selected ? 'bg-surface text-ink' : 'text-ink hover:bg-surface/60'
                    }`}
                  >
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-2 left-0 w-0.5 rounded-r-full bg-accent"
                      />
                    )}
                    <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md border border-border bg-bg">
                      <SafeCoverImage
                        src={row.coverImage}
                        alt=""
                        mediaType={row.mediaType}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-sm font-semibold text-ink">
                        {row.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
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
                      </p>
                    </div>
                    {row.progressLabel && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-xs font-medium text-accent">
                        <Bookmark size={11} aria-hidden="true" />
                        {row.progressLabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : trimmed.length >= 2 ? (
            loading ? (
              <div className="py-10 text-center text-xs text-muted">
                Searching your library &amp; catalog…
              </div>
            ) : (
              <EmptyState
                title={`No matches for “${trimmed}”`}
                description="Try a shorter title or browse the full catalog in Explore."
              />
            )
          ) : (
            <div className="py-8 text-center text-xs text-muted">
              Type a title—or include a year like <span className="text-ink">dune 2021</span>.
            </div>
          )}
        </div>

        {/* Keyboard Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-border bg-surface px-4 py-2.5 text-xs text-muted sm:px-5">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-border bg-bg px-1.5 py-0.5 text-xs text-ink">↑</kbd>{' '}
              <kbd className="rounded border border-border bg-bg px-1.5 py-0.5 text-xs text-ink">↓</kbd> navigate
            </span>
            <span>
              <kbd className="rounded border border-border bg-bg px-1.5 py-0.5 text-xs text-ink">Enter</kbd> open
            </span>
          </div>
          {trimmed && (
            <button
              type="button"
              onClick={() => navigateTo(`/explore?q=${encodeURIComponent(trimmed)}`, trimmed)}
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              All results in Explore
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
