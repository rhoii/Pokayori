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
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { CatalogTabs } from '../catalog/CatalogTabs';
import { matchesTab, MEDIA_OPTIONS, TABS, type CatalogTab } from '../catalog/formats';
import { buttonClasses } from '@/components/ui/Button';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useShelf } from '@/lib/store/shelfStore';
import type { MediaType, ShelfStatus } from '@/types/story';

const STATUSES: { value: ShelfStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'plan_to', label: 'Planned' },
  { value: 'completed', label: 'Completed' },
  { value: 'paused', label: 'Paused' },
  { value: 'dropped', label: 'Dropped' },
];

const FORMAT_SHORT: Record<MediaType, string> = {
  movie: 'Film',
  tv: 'Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

export function ShelfClient({ coverOverrides = {}, totals }: { totals?: Record<string, { totalUnits: number | null; finalTotal: boolean }>; coverOverrides?: Record<string, string> } = {}) {
  const {
    entries,
    customLists,
    mounted,
    syncTotals,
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

  React.useEffect(() => {
    if (mounted && totals) syncTotals(totals);
  }, [mounted, totals, syncTotals]);

  const [statusFilter, setStatusFilter] = useState<ShelfStatus | 'all'>('all');
  const [mediaFilter, setMediaFilter] = useState<MediaType | 'all'>('all');
  const [listFilter, setListFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [newListName, setNewListName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<CatalogTab>('all');
  const [panel, setPanel] = useState<'manage' | 'filters' | null>(null);
  const clearFilters = () => {
    setStatusFilter('all');
    setMediaFilter('all');
    setListFilter('all');
    setSearchQuery('');
  };
  const summary = [
    statusFilter !== 'all' && STATUSES.find(s => s.value === statusFilter)?.label,
    mediaFilter !== 'all' && FORMAT_SHORT[mediaFilter],
    customLists.find(list => list.id === listFilter)?.name,
  ].filter(Boolean).join(' / ');

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (!matchesTab(tab, e.mediaType)) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (mediaFilter !== 'all' && e.mediaType !== mediaFilter) return false;
      if (listFilter !== 'all' && !e.customListIds.includes(listFilter)) return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.note.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [entries, tab, statusFilter, mediaFilter, listFilter, searchQuery]);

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
    else {
      clearFilters();
      setTab('all');
      setEditing(null);
      setPanel(null);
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

  const field = 'min-h-11 min-w-0 rounded-lg border border-border bg-surface px-3 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm';
  const grid = viewMode === 'grid';
  const hasFilters = Boolean(summary || searchQuery);
  const ViewIcon = grid ? ListIcon : LayoutGrid;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-semibold text-ink">My Shelf</h1>
        <button type="button" aria-expanded={panel === 'manage'} aria-controls="manage-shelf"
          onClick={() => setPanel(panel === 'manage' ? null : 'manage')}
          className="min-h-11 text-sm font-medium text-accent">
          {panel === 'manage' ? 'Done' : 'Manage'}
        </button>
      </div>

      <div hidden={panel !== 'manage'} id="manage-shelf">
        <div className="grid gap-5 border-b border-border pb-5 sm:grid-cols-2 sm:gap-10">
          <div className="min-w-0">
            <h2 className="mb-2 font-display text-lg font-semibold text-ink">Custom lists</h2>
            <form onSubmit={handleCreateList} className="flex gap-3">
              <input value={newListName} onChange={e => setNewListName(e.target.value)}
                placeholder="List name" aria-label="New custom list name" className={field + ' flex-1'} />
              <button className="text-sm font-medium text-accent disabled:text-muted" disabled={!newListName.trim()}>Create</button>
            </form>
            {customLists.map(list => (
              <div key={list.id} className="flex items-center gap-2 border-b border-border last:border-0">
                <button className="min-h-11 flex-1 truncate text-left text-sm text-ink hover:text-accent"
                  onClick={() => {
                    clearFilters();
                    setTab('all');
                    setListFilter(list.id);
                    setPanel(null);
                  }}>{list.name}</button>
                <button aria-label={'Delete list ' + list.name} className="p-3 text-muted hover:text-rose"
                  onClick={() => {
                    if (listFilter === list.id) setListFilter('all');
                    deleteCustomList(list.id);
                  }}><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">Shelf backup</h2>
            <p className="mt-1 text-sm text-muted">{entries.length} saved, {entries.filter(e => e.status === 'completed').length} completed</p>
            <p className="text-sm text-muted">{entries.reduce((sum, e) => sum + (e.unitLabel === 'min' ? 0 : e.progress), 0)} episodes and chapters logged</p>
            <div className="flex gap-6 text-sm text-accent">
              <button onClick={handleExport} className="flex min-h-11 items-center gap-2"><Download size={16} /> Export</button>
              <button onClick={() => fileInputRef.current?.click()} className="flex min-h-11 items-center gap-2"><Upload size={16} /> Import</button>
              <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={handleImportFile}
                aria-label="Import Pokayori shelf JSON backup" className="hidden" />
            </div>
            {importError && <p role="alert" className="text-sm text-rose">{importError}</p>}
          </div>
        </div>
      </div>

      {!entries.length ? (
        <div className="mx-auto max-w-sm py-16 text-center">
          <Bookmark size={28} className="mx-auto text-accent" aria-hidden="true" />
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">Your cozy shelf is empty</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">Save a story in Explore to keep track of where you left off.</p>
          <Link href="/explore" className={buttonClasses({ size: 'md' }) + ' mt-6 min-h-11'}>Explore stories</Link>
        </div>
      ) : (
        <>
          <CatalogTabs label="Shelf type" panelId="shelf-panel" tabs={TABS}
            active={TABS.findIndex(t => t.id === tab)}
            onSelect={index => {
              if (TABS[index].id === tab) return;
              setTab(TABS[index].id);
              setMediaFilter('all');
              setEditing(null);
            }} />
          <div id="shelf-panel" role="tabpanel" aria-labelledby={'shelf-panel-' + tab} className="space-y-3">
            <div className="flex items-center gap-3 sm:gap-5">
              <div className="relative min-w-0 flex-1 sm:max-w-lg">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={16} />
                <input type="search" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search shelf" aria-label="Filter shelf entries"
                  className="min-h-11 w-full rounded-xl border border-border bg-surface pl-9 pr-2 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm" />
              </div>
              <button aria-expanded={panel === 'filters'} aria-controls="shelf-filters"
                onClick={() => setPanel(panel === 'filters' ? null : 'filters')}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink hover:text-accent aria-expanded:text-accent">
                <SlidersHorizontal size={16} /> Filters
              </button>
            </div>
            <div hidden={panel !== 'filters'} id="shelf-filters">
              <div className="grid grid-cols-2 gap-3 text-xs text-muted sm:max-w-3xl sm:grid-cols-3">
                <label>Status
                  <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as ShelfStatus | 'all')} className={field + ' mt-1 w-full'}>
                    {STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </label>
                <label>Format
                  <select value={mediaFilter} onChange={e => setMediaFilter(e.target.value as MediaType | 'all')} className={field + ' mt-1 w-full'}>
                    {MEDIA_OPTIONS.filter(m => matchesTab(tab, m.value)).map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </label>
                {!!customLists.length && <label className="col-span-2 sm:col-span-1">Custom list
                  <select value={listFilter} onChange={e => setListFilter(e.target.value)} className={field + ' mt-1 w-full'}>
                    <option value="all">All lists</option>
                    {customLists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </label>}
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted">
              <span role="status" className="min-w-0 flex-1 break-words">{filteredEntries.length} {filteredEntries.length === 1 ? 'title' : 'titles'}
                {panel !== 'filters' && summary && <span className="ml-2 text-ink">{summary}</span>}
              </span>
              {hasFilters && <button onClick={clearFilters} className="min-h-11 text-accent">Clear all</button>}
              <button aria-label={grid ? 'List view' : 'Poster grid view'} onClick={() => setViewMode(grid ? 'list' : 'grid')}
                className="flex min-h-11 items-center gap-2 hover:text-accent"><ViewIcon size={16} />{grid ? 'List' : 'Grid'}</button>
            </div>
            {!filteredEntries.length && <div className="py-10 text-center">
              <p className="text-sm text-muted">{hasFilters ? 'No titles match these filters.' : 'No saved titles here yet.'}</p>
              {!hasFilters && <Link href={'/explore?tab=' + tab} className="inline-block py-3 text-sm text-accent">Explore stories</Link>}
            </div>}
            <div className={grid ? 'grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6' : 'divide-y divide-border'}>
              {filteredEntries.map(entry => {
                const open = editing === entry.storyId;
                const title = entry.title;
                const id = entry.storyId;
                const href = '/story/' + id;
                const progress = entry.progress + (entry.totalUnits ? ' / ' + entry.totalUnits : '') + ' ' + entry.unitLabel;
                const cover = <SafeCoverImage src={coverOverrides[id] || entry.coverImage} alt={title} mediaType={entry.mediaType} className="h-full w-full" />;
                const increase = (
                  <button onClick={() => incrementProgress(id)} aria-label={'Increase progress for ' + title}
                    disabled={entry.totalUnits !== null && entry.progress >= entry.totalUnits}
                    className="flex h-11 w-11 items-center justify-center rounded-full text-accent hover:bg-surface disabled:text-muted disabled:opacity-40">
                    <Plus size={17} />
                  </button>
                );
                if (grid) return (
                  <div key={id} className="min-w-0">
                    <Link href={href} className="group block">
                      <div className="aspect-[2/3] overflow-hidden rounded-xl bg-surface">{cover}</div>
                      <span className="mt-2 line-clamp-2 font-display text-sm font-semibold text-ink group-hover:text-accent">{title}</span>
                    </Link>
                    <div className="flex items-center justify-between text-xs text-muted">{progress}{increase}</div>
                  </div>
                );
                return (
                  <div key={id} className="py-3 first:pt-0">
                    <div className="flex items-center gap-3 sm:gap-5">
                      <Link href={href} tabIndex={-1} aria-hidden="true" className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-surface">{cover}</Link>
                      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <Link href={href} className="line-clamp-2 font-display text-base font-semibold text-ink hover:text-accent">{title}</Link>
                          <p className="mt-1 text-xs text-muted">{FORMAT_SHORT[entry.mediaType]} &middot; {STATUSES.find(s => s.value === entry.status)?.label}</p>
                        </div>
                        <div className="flex items-center justify-between gap-1 sm:gap-6">
                          <div className="-ml-3 flex items-center text-xs tabular-nums text-ink">
                            <button onClick={() => decrementProgress(id)} disabled={!entry.progress} aria-label={'Decrease progress for ' + title}
                              className="flex h-11 w-11 items-center justify-center text-muted hover:text-ink disabled:opacity-40"><Minus size={16} /></button>
                            <span className="text-center sm:min-w-24">{progress}</span>{increase}
                          </div>
                          <button aria-expanded={open} aria-label={(open ? 'Done editing ' : 'Edit ') + title}
                            onClick={() => setEditing(open ? null : id)} className="min-h-11 min-w-11 text-right text-sm text-accent">{open ? 'Done' : 'Edit'}</button>
                        </div>
                      </div>
                    </div>
                    {open && (
                      <div className="mt-3 space-y-3 sm:ml-20 sm:max-w-2xl">
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                          <select aria-label={'Status for ' + title} value={entry.status}
                            onChange={e => updateStatus(id, e.target.value as ShelfStatus)} className={field}>
                            {STATUSES.slice(1).map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                          </select>
                          <div className="flex" role="group" aria-label={'Rating for ' + title}>
                            {[1,2,3,4,5].map(star => (
                              <button key={star} onClick={() => setRating(id, entry.rating === star ? null : star)}
                                aria-label={'Rate ' + title + ' ' + star + ' out of 5'} aria-pressed={entry.rating === star} className="p-3">
                                <Star size={18} className={(entry.rating ?? 0) >= star ? 'fill-accent text-accent' : 'text-muted'} />
                              </button>
                            ))}
                          </div>
                        </div>
                        <textarea rows={2} value={entry.note} onChange={e => setNote(id, e.target.value)}
                          placeholder="Add a note" aria-label={'Personal note for ' + title} className={field + ' w-full py-2'} />
                        {!!customLists.length && <div className="flex flex-wrap gap-x-5">
                          {customLists.map(list => (
                            <label key={list.id} className="flex min-h-11 min-w-0 items-center gap-2 break-all text-sm text-ink">
                              <input type="checkbox" checked={entry.customListIds.includes(list.id)} onChange={() => toggleItemInList(id, list.id)} className="accent-accent" />
                              {list.name}
                            </label>
                          ))}
                        </div>}
                        <button onClick={() => { setEditing(null); removeEntry(id); }} aria-label={'Remove ' + title + ' from shelf'}
                          className="flex min-h-11 items-center gap-2 text-sm text-rose"><Trash2 size={15} /> Remove from shelf</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
