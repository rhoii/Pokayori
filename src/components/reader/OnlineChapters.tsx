import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../ui/Button';

type Item = { id: string; label: string; chapter?: string | null };

export function OnlineChapters({
  title,
  alternative,
  storyId,
  open,
}: {
  title: string;
  alternative?: string;
  storyId: string;
  open: (
    pages: string[],
    id: string,
    label?: string,
    nextChapter?: { label: string; load: () => void } | null
  ) => void;
}) {
  const key = 'pokayori:chapter:' + storyId;
  const [offset, setOffset] = useState(() => {
    try {
      return Number(localStorage.getItem(key + ':offset')) || 0;
    } catch {
      return 0;
    }
  });
  const [list, setList] = useState<Item[]>([]);
  const [more, setMore] = useState(false);
  const [index, setIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState('');
  const [status, setStatus] = useState('Finding English chapters…');
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const readAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setList([]);
    setFilter('');
    setBusy(false);
    setMore(false);
    setStatus('Finding English chapters…');
    const params = new URLSearchParams({ title, offset: String(offset) });
    if (alternative) params.set('alternative', alternative);

    fetch('/api/chapters?' + params.toString(), { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!data.list) throw new Error();
        setList(data.list);
        setMore(Boolean(data.more));
        let saved = '';
        try {
          saved = localStorage.getItem(key) || '';
        } catch {}
        setIndex(Math.max(0, data.list.findIndex((item: Item) => item.id === saved)));
        setStatus(data.list.length ? '' : 'No English chapters available here.');
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('Could not reach MangaDex.');
      });

    return () => {
      controller.abort();
      readAbortRef.current?.abort();
    };
  }, [title, alternative, offset, key, retry]);

  const filteredIndices = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return list.map((_, i) => i);
    return list
      .map((item, i) => ({ item, i }))
      .filter(({ item }) => item.label.toLowerCase().includes(q))
      .map(({ i }) => i);
  }, [list, filter]);

  const selected = filteredIndices.includes(index) ? index : filteredIndices[0] ?? -1;

  async function read(i: number) {
    const item = list[i];
    if (!item) return;
    readAbortRef.current?.abort();
    const controller = new AbortController();
    readAbortRef.current = controller;

    setBusy(true);
    setStatus(`Loading ${item.label}…`);
    try {
      const response = await fetch('/api/chapters?chapter=' + encodeURIComponent(item.id), {
        signal: controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!data.pages?.length) throw new Error();
      setIndex(i);
      const nextItem = list[i + 1];
      open(
        data.pages,
        item.id,
        item.label,
        nextItem ? { label: nextItem.label, load: () => void read(i + 1) } : null
      );
      setStatus('');
      try {
        localStorage.setItem(key, item.id);
        localStorage.setItem(key + ':offset', String(offset));
      } catch {}
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setStatus('Could not load this chapter. Try another entry.');
    } finally {
      if (readAbortRef.current === controller) {
        setBusy(false);
      }
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <a href="https://mangadex.org" target="_blank" rel="noreferrer" className="text-muted hover:text-accent">
          MangaDex &middot; English
        </a>
        {list.length > 8 && (
          <button aria-expanded={searching} onClick={() => { setSearching(!searching); setFilter(''); }}
            className="flex min-h-11 items-center gap-2 text-accent">
            <Search size={15} />{searching ? 'Close search' : 'Find chapter'}
          </button>
        )}
      </div>
      {searching && list.length > 8 && (
        <input type="search" value={filter} onChange={e => setFilter(e.target.value)}
          placeholder="Chapter number or title" aria-label="Filter chapters"
          className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-ink placeholder:text-muted sm:max-w-md" />
      )}
      {list.length > 0 && (selected < 0 ? (
        <p role="status" className="py-3 text-sm text-muted">No matching chapters on this page.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <select className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-base text-ink sm:flex-1 sm:text-sm"
            aria-label="Chapter" disabled={busy} value={selected} onChange={e => setIndex(+e.target.value)}>
            {filteredIndices.map(i => <option key={list[i].id} value={i}>{list[i].label}</option>)}
          </select>
          <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
            <button aria-label="Previous entry" className="grid h-11 w-11 place-items-center text-ink disabled:opacity-40"
              disabled={busy || selected <= 0} onClick={() => { setFilter(''); read(selected - 1); }}><ChevronLeft size={18} /></button>
            <Button className="min-h-11 flex-1 whitespace-nowrap" disabled={busy}
              onClick={() => { setFilter(''); setSearching(false); read(selected); }}>Read chapter</Button>
            <button aria-label="Next entry" className="grid h-11 w-11 place-items-center text-ink disabled:opacity-40"
              disabled={busy || selected + 1 >= list.length} onClick={() => { setFilter(''); read(selected + 1); }}><ChevronRight size={18} /></button>
          </div>
        </div>
      ))}
      {(more || offset > 0) && (
        <div className="flex gap-5 text-xs text-accent">
          {offset > 0 && <button className="min-h-10" disabled={busy} onClick={() => setOffset(offset - 100)}>Earlier results</button>}
          {more && <button className="min-h-10" disabled={busy} onClick={() => setOffset(offset + 100)}>More results</button>}
        </div>
      )}

      {status && (
        <div className="space-y-4">
          <p role="status" className="py-2 text-sm text-muted">
            {status}{' '}
            {(status.startsWith('Could') || status.startsWith('No English')) && (
              <button
                type="button"
                className="ml-1 text-accent underline"
                onClick={() => setRetry((n) => n + 1)}
              >
                Retry
              </button>
            )}
          </p>
          {(status.startsWith('Finding') || status.startsWith('Loading')) && (
            <div
              aria-hidden="true"
              className="mx-auto max-w-2xl space-y-3 rounded-2xl border border-border bg-surface p-4"
            >
              <div className="pk-shimmer h-64 w-full rounded-xl bg-elevated sm:h-80" />
              <div className="pk-shimmer h-40 w-full rounded-xl bg-elevated" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
