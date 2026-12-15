'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  Download,
  LayoutGrid,
  List as ListIcon,
  Minus,
  Plus,
  Search,
  Star,
  StickyNote,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useShelf } from '@/lib/store/shelfStore';
import type { MediaType, ShelfStatus } from '@/types/story';

const STATUS_TABS: { value: ShelfStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All Stories' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'plan_to', label: 'Plan to' },
  { value: 'completed', label: 'Completed' },
  { value: 'paused', label: 'Paused' },
  { value: 'dropped', label: 'Dropped' },
];

const MEDIA_FILTERS: { value: MediaType | 'all'; label: string }[] = [
  { value: 'all', label: 'All Formats' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Series' },
  { value: 'anime', label: 'Anime' },
  { value: 'manga', label: 'Manga' },
  { value: 'manhwa', label: 'Manhwa' },
];

const FORMAT_SHORT: Record<MediaType, string> = {
  movie: 'Film',
  tv: 'Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

export function ShelfClient({ coverOverrides = {} }: { coverOverrides?: Record<string, string> } = {}) {
  const {
    entries,
    customLists,
    mounted,
    updateStatus,
    incrementProgress,
    decrementProgress,
    setRating,
    setNote,
    removeEntry,
    createCustomList,
    deleteCustomList,
    toggleItemInList,
    exportShelfJson,
    importShelfJson,
  } = useShelf();

  const [statusFilter, setStatusFilter] = useState<ShelfStatus | 'all'>('all');
  const [mediaFilter, setMediaFilter] = useState<MediaType | 'all'>('all');
  const [listFilter, setListFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [newListName, setNewListName] = useState('');
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const countsByStatus = useMemo(() => {
    const counts: Record<string, number> = {
      all: entries.length,
      in_progress: 0,
      plan_to: 0,
      completed: 0,
      paused: 0,
      dropped: 0,
    };
    let logged = 0;
    for (const e of entries) {
      counts[e.status] = (counts[e.status] ?? 0) + 1;
      if (e.unitLabel !== 'min') logged += e.progress;
    }
    return { counts, logged };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (mediaFilter !== 'all' && e.mediaType !== mediaFilter) return false;
      if (listFilter !== 'all' && !e.customListIds.includes(listFilter)) return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.note.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [entries, statusFilter, mediaFilter, listFilter, searchQuery]);

  const handleExport = () => {
    const json = exportShelfJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pokayori-shelf-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importShelfJson(text);
    if (!res.ok) {
      setImportError(res.error ?? 'Could not import backup file.');
    }
    e.target.value = '';
  };

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    createCustomList(newListName);
    setNewListName('');
  };

  if (!mounted) {
    return (
      <div className="py-16 text-center text-sm text-muted">Loading your shelf...</div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Slim editorial header bar — no KPI dashboard cards */}
      <div className="flex flex-col justify-between gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            My Shelf
          </h1>
          <p className="mt-1 text-xs text-muted">
            {entries.length} {entries.length === 1 ? 'title' : 'titles'} ·{' '}
            {countsByStatus.counts.completed} completed · {countsByStatus.logged} eps &amp; chapters
            logged
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            aria-label="Import Pokayori shelf JSON backup"
            className="hidden"
          />
        </div>
      </div>

      {importError && (
        <div
          role="alert"
          className="rounded-lg border border-rose/40 bg-rose/10 px-4 py-2.5 text-xs text-rose"
        >
          {importError}
        </div>
      )}

      {/* AniList / Letterboxd 2-column library layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Sidebar: Clean borderless navigation */}
        <aside className="space-y-5 lg:col-span-3">
          {/* Status List */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-muted">
              Lists
            </p>
            <div role="tablist" aria-label="Filter by shelf status" className="space-y-0.5">
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.value && listFilter === 'all';
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setStatusFilter(tab.value);
                      setListFilter('all');
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-sm transition-all duration-150 active:scale-[0.98] ${
                      active
                        ? 'bg-surface font-medium text-accent'
                        : 'text-muted hover:bg-surface/60 hover:text-ink'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="text-xs opacity-70">{countsByStatus.counts[tab.value]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format Filter */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-muted">
              Format
            </p>
            <div className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-0.5">
              {MEDIA_FILTERS.map((opt) => {
                const active = mediaFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMediaFilter(opt.value)}
                    className={`rounded-lg px-3 py-1.5 text-left text-sm transition-all duration-150 active:scale-[0.98] ${
                      active
                        ? 'bg-surface font-medium text-ink'
                        : 'text-muted hover:bg-surface/60 hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Shelves */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-muted">
              Custom Lists
            </p>
            {customLists.length > 0 && (
              <div className="mb-2.5 space-y-0.5">
                {customLists.map((list) => {
                  const active = listFilter === list.id;
                  return (
                    <div
                      key={list.id}
                      className={`group flex items-center justify-between rounded-lg px-3 py-1.5 text-sm ${
                        active
                          ? 'bg-surface font-medium text-accent'
                          : 'text-muted hover:bg-surface/60 hover:text-ink'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setListFilter(list.id);
                          setStatusFilter('all');
                        }}
                        className="flex-1 truncate text-left"
                      >
                        {list.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (listFilter === list.id) setListFilter('all');
                          deleteCustomList(list.id);
                        }}
                        aria-label={`Delete list ${list.name}`}
                        className="ml-2 text-xs opacity-0 transition-opacity hover:text-rose group-hover:opacity-100"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleCreateList} className="flex gap-1.5">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="New custom list..."
                aria-label="New custom list name"
                className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent"
              >
                Create
              </button>
            </form>
          </div>
        </aside>

        {/* Right Main Library Area */}
        <div className="space-y-4 lg:col-span-9">
          {/* Toolbar: Search + Grid/List toggle */}
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title or note..."
                aria-label="Filter shelf entries"
                className="w-full appearance-none rounded-lg border border-border bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                style={{ backgroundColor: 'var(--surface)', color: 'var(--text-primary)' }}
              />
            </div>

            <div className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                className={`rounded-md p-1.5 transition-colors ${
                  viewMode === 'list' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <ListIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Poster grid view"
                aria-pressed={viewMode === 'grid'}
                className={`rounded-md p-1.5 transition-colors ${
                  viewMode === 'grid' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Empty states */}
          {entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-16 text-center">
              <Bookmark className="mx-auto h-7 w-7 text-muted/60" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-semibold text-ink">
                Your cozy shelf is empty
              </h2>
              <p className="mt-1 text-xs text-muted">
                Browse movies, anime, manga, and manhwa to start tracking.
              </p>
              <div className="mt-4">
                <Link href="/explore">
                  <Button size="sm">Explore Catalog</Button>
                </Link>
              </div>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-12 text-center">
              <p className="text-sm font-medium text-ink">No matching titles in this list</p>
              <p className="mt-1 text-xs text-muted">
                Try switching lists or clearing your filter.
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            /* Letterboxd-style Poster Shelf Grid */
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {filteredEntries.map((entry) => (
                <div key={entry.storyId} className="group space-y-2">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-surface ring-1 ring-white/5 transition-all group-hover:ring-accent/60">
                    <Link
                      href={`/story/${entry.storyId}`}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="block h-full w-full"
                    >
                      <SafeCoverImage
                        src={coverOverrides[entry.storyId] || entry.coverImage}
                        alt={entry.title}
                        mediaType={entry.mediaType}
                        className="h-full w-full"
                      />
                    </Link>
                    <button
                      type="button"
                      onClick={() => incrementProgress(entry.storyId)}
                      aria-label={`Increase progress for ${entry.title}`}
                      className="absolute bottom-2 right-2 rounded-md bg-black/80 px-2 py-1 text-[11px] font-semibold text-accent backdrop-blur-sm hover:bg-accent hover:text-[#110f0d]"
                    >
                      +1 {entry.unitLabel}
                    </button>
                  </div>
                  <div>
                    <Link
                      href={`/story/${entry.storyId}`}
                      className="line-clamp-1 font-display text-sm font-semibold text-ink hover:text-accent"
                    >
                      {entry.title}
                    </Link>
                    <p className="text-[11px] text-muted">
                      {entry.progress}
                      {entry.totalUnits ? ` / ${entry.totalUnits}` : ''} {entry.unitLabel}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Clean AniList-style Hairline Table (zero nested cards) */
            <div className="overflow-hidden rounded-xl border border-border/70 bg-surface/50">
              <div className="hidden grid-cols-12 gap-3 border-b border-border/70 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted md:grid">
                <span className="col-span-5">Title</span>
                <span className="col-span-2">Score</span>
                <span className="col-span-2">Progress</span>
                <span className="col-span-2">Status</span>
                <span className="col-span-1 text-right">Actions</span>
              </div>

              <div className="divide-y divide-border/50">
                {filteredEntries.map((entry) => {
                  const noteOpen = expandedNoteId === entry.storyId;
                  return (
                    <div key={entry.storyId} className="px-4 py-3 transition-colors hover:bg-surface">
                      <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
                        {/* Title + tiny poster */}
                        <div className="flex items-center gap-3 md:col-span-5">
                          <Link
                            href={`/story/${entry.storyId}`}
                            tabIndex={-1}
                            aria-hidden="true"
                            className="h-12 w-9 shrink-0 overflow-hidden rounded bg-elevated"
                          >
                            <SafeCoverImage
                              src={coverOverrides[entry.storyId] || entry.coverImage}
                              alt={entry.title}
                              mediaType={entry.mediaType}
                              className="h-full w-full"
                            />
                          </Link>
                          <div className="min-w-0">
                            <Link
                              href={`/story/${entry.storyId}`}
                              className="block truncate font-display text-sm font-semibold text-ink hover:text-accent"
                            >
                              {entry.title}
                            </Link>
                            <span className="text-[11px] text-muted">
                              {FORMAT_SHORT[entry.mediaType]}
                            </span>
                          </div>
                        </div>

                        {/* Rating */}
                        <div
                          className="flex items-center gap-0.5 md:col-span-2"
                          role="group"
                          aria-label={`Rating for ${entry.title}`}
                        >
                          {[1, 2, 3, 4, 5].map((star) => {
                            const filled = (entry.rating ?? 0) >= star;
                            return (
                              <button
                                key={star}
                                type="button"
                                onClick={() =>
                                  setRating(entry.storyId, entry.rating === star ? null : star)
                                }
                                aria-label={`Rate ${entry.title} ${star} out of 5`}
                                className="p-0.5"
                              >
                                <Star
                                  className={`h-3.5 w-3.5 ${
                                    filled ? 'fill-accent text-accent' : 'text-muted/35 hover:text-muted'
                                  }`}
                                  aria-hidden="true"
                                />
                              </button>
                            );
                          })}
                        </div>

                        {/* Progress */}
                        <div className="flex items-center gap-1.5 md:col-span-2">
                          <button
                            type="button"
                            onClick={() => decrementProgress(entry.storyId)}
                            aria-label={`Decrease progress for ${entry.title}`}
                            className="rounded p-1 text-muted hover:bg-elevated hover:text-ink"
                          >
                            <Minus className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <span className="min-w-[3.75rem] text-center text-xs font-medium text-ink">
                            {entry.progress}
                            {entry.totalUnits ? `/${entry.totalUnits}` : ''} {entry.unitLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => incrementProgress(entry.storyId)}
                            aria-label={`Increase progress for ${entry.title}`}
                            className="rounded p-1 text-accent hover:bg-elevated"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>

                        {/* Status */}
                        <div className="md:col-span-2">
                          <select
                            aria-label={`Status for ${entry.title}`}
                            value={entry.status}
                            onChange={(e) =>
                              updateStatus(entry.storyId, e.target.value as ShelfStatus)
                            }
                            className="w-full rounded-md border border-border/80 bg-bg px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                          >
                            {STATUS_TABS.filter((t) => t.value !== 'all').map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center justify-end gap-1 md:col-span-1">
                          <button
                            type="button"
                            onClick={() => setExpandedNoteId(noteOpen ? null : entry.storyId)}
                            aria-label={`Edit note for ${entry.title}`}
                            title={entry.note ? 'Edit note' : 'Add note'}
                            className={`rounded p-1.5 transition-colors ${
                              entry.note
                                ? 'text-accent hover:bg-elevated'
                                : 'text-muted hover:bg-elevated hover:text-ink'
                            }`}
                          >
                            <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeEntry(entry.storyId)}
                            aria-label={`Remove ${entry.title} from shelf`}
                            title="Remove"
                            className="rounded p-1.5 text-muted hover:bg-rose/15 hover:text-rose"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Expandable Note & Custom Lists */}
                      {noteOpen && (
                        <div className="mt-3 space-y-2 border-t border-border/40 pt-3">
                          <textarea
                            rows={2}
                            value={entry.note}
                            onChange={(e) => setNote(entry.storyId, e.target.value)}
                            placeholder="Write a quiet thought or bookmark note..."
                            aria-label={`Personal note for ${entry.title}`}
                            className="w-full rounded-lg border border-border bg-bg p-2.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                          />
                          {customLists.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-muted">Assign list:</span>
                              {customLists.map((list) => {
                                const assigned = entry.customListIds.includes(list.id);
                                return (
                                  <button
                                    key={list.id}
                                    type="button"
                                    onClick={() => toggleItemInList(entry.storyId, list.id)}
                                    className={`rounded-md border px-2 py-0.5 text-[11px] ${
                                      assigned
                                        ? 'border-sage/50 bg-sage/15 text-sage'
                                        : 'border-border bg-bg text-muted hover:text-ink'
                                    }`}
                                  >
                                    {assigned ? '✓ ' : '+ '}
                                    {list.name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
