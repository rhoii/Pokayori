'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Bookmark, Clock, Search, Star, X } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useOptionalShelf } from '@/lib/store/shelfStore';
import type { StoryItem } from '@/types/story';

const RECENT_KEY = 'pokayori:recent-searches:v1';

const TYPE_LABEL: Record<string, string> = {
  movie: 'Film',
  tv: 'TV',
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

function saveRecent(term: string): string[] {
  const clean = term.trim();
  if (!clean) return loadRecent();
  const next = [clean, ...loadRecent().filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

interface SearchRow {
  id: string;
  href: string;
  title: string;
  mediaType: StoryItem['mediaType'];
  coverImage: string | null;
  year?: number | null;
  rating?: number | null;
  badge?: string;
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
  const [liveItems, setLiveItems] = useState<StoryItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  // Body scroll lock, Escape dismiss & autofocus
  useEffect(() => {
    if (!open) return;
    setRecent(loadRecent());
    setActiveIndex(0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // Debounced live catalog lookup
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setLiveItems([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/catalog?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : { items: [] }))
        .then((data: { items?: StoryItem[] }) => {
          setLiveItems((data.items ?? []).slice(0, 8));
          setLoading(false);
        })
        .catch((err) => {
          if (err instanceof Error && err.name === 'AbortError') return;
          setLoading(false);
        });
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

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
      badge: 'On My Shelf',
    }));
  }, [shelf?.entries, query]);

  const catalogRows = useMemo<SearchRow[]>(() => {
    const shelfStoryIds = new Set(shelfMatches.map((m) => m.href));
    return liveItems
      .filter((item) => !shelfStoryIds.has(`/story/${item.id}`))
      .map((item) => ({
        id: `cat:${item.id}`,
        href: `/story/${item.id}`,
        title: item.title,
        mediaType: item.mediaType,
        coverImage: item.coverImage,
        year: item.year,
        rating: item.rating,
      }));
  }, [liveItems, shelfMatches]);

  const combinedRows = useMemo(
    () => [...shelfMatches, ...catalogRows],
    [shelfMatches, catalogRows]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, combinedRows.length]);

  const navigateTo = (href: string, searchTerm?: string) => {
    if (searchTerm) setRecent(saveRecent(searchTerm));
    onClose();
    setQuery('');
    router.push(href);
  };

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

  if (!open) return null;

  const trimmed = query.trim();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick search Pokayori"
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[10vh] sm:p-6 sm:pt-[12vh]"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="animate-pk-fade fixed inset-0 bg-black/75 backdrop-blur-sm"
      />

      <div className="animate-pk-pop relative z-10 w-full max-w-xl overflow-hidden rounded-3xl border border-border bg-surface shadow-[0_28px_80px_rgba(0,0,0,0.75)]">
        {/* Subtle warm brass top hairline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-60"
        />

        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-border px-5 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search movies, TV, anime, manga, or your shelf..."
            aria-label="Quick search query"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-bg hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick search"
            className="rounded-lg border border-border bg-bg px-2 py-1 text-[10px] font-medium text-muted transition-colors hover:border-accent hover:text-ink"
          >
            Esc
          </button>
        </div>

        {/* Results Body */}
        <div className="max-h-[60vh] overflow-y-auto p-3">
          {/* Recent Searches (when input is empty) */}
          {!trimmed && recent.length > 0 && (
            <div className="mb-3 px-2">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">
                  Recent searches
                </span>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      window.localStorage.removeItem(RECENT_KEY);
                    } catch {
                      // Ignore
                    }
                    setRecent([]);
                  }}
                  className="text-[11px] text-muted transition-colors hover:text-ink"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent"
                  >
                    <Clock className="h-3 w-3 text-muted" aria-hidden="true" />
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live / Shelf Result List */}
          {combinedRows.length > 0 ? (
            <div role="listbox" aria-label="Quick search results" className="space-y-1">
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
                    className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                      selected ? 'bg-elevated text-ink' : 'text-ink hover:bg-bg'
                    }`}
                  >
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-2 left-0 w-[2.5px] rounded-r-full bg-accent"
                      />
                    )}
                    <div className="h-11 w-8 shrink-0 overflow-hidden rounded-md border border-border bg-bg">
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
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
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
                              <Star className="h-2.5 w-2.5 fill-accent" aria-hidden="true" />
                              {row.rating.toFixed(1)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    {row.badge && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-[10px] font-medium text-accent">
                        <Bookmark className="h-2.5 w-2.5" aria-hidden="true" />
                        Shelf
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : trimmed.length >= 2 ? (
            <div className="py-10 text-center text-xs text-muted">
              {loading ? 'Searching your library & catalog…' : `No quick matches for “${trimmed}”.`}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-muted">
              Type a title—or add a release year like <span className="text-ink">dune 2021</span>.
            </div>
          )}
        </div>

        {/* Quiet Keyboard Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-border bg-bg px-5 py-2.5 text-[11px] text-muted">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-border bg-surface px-1 py-0.5 text-[10px] text-ink">↑</kbd>{' '}
              <kbd className="rounded border border-border bg-surface px-1 py-0.5 text-[10px] text-ink">↓</kbd> navigate
            </span>
            <span>
              <kbd className="rounded border border-border bg-surface px-1 py-0.5 text-[10px] text-ink">Enter</kbd> open
            </span>
          </div>
          {trimmed && (
            <button
              type="button"
              onClick={() => navigateTo(`/explore?q=${encodeURIComponent(trimmed)}`, trimmed)}
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              All results in Explore
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
