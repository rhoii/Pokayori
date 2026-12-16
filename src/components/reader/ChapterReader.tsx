'use client';

import { ArrowRight, ChevronLeft, ChevronRight, Maximize, Minimize, SlidersHorizontal, X } from 'lucide-react';
import { OnlineChapters } from './OnlineChapters';
import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';

type Chapter = {
  urls: string[];
  bookmark: string;
  label?: string;
  nextChapter?: { label: string; load: () => void } | null;
};
type ReaderWidth = 'compact' | 'standard' | 'wide';

const WIDTH_CLASSES: Record<ReaderWidth, string> = {
  compact: 'max-w-xl',
  standard: 'max-w-3xl',
  wide: 'max-w-5xl',
};

const READER_WIDTH_KEY = 'pokayori:reader:width';

function Pages({ chapter }: { chapter: Chapter }) {
  const viewport = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState<Record<number, number>>({});
  const [retryToken, setRetryToken] = useState<Record<number, number>>({});
  const [atChapterEnd, setAtChapterEnd] = useState(false);
  const [upNextDismissed, setUpNextDismissed] = useState(false);
  const endSentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAtChapterEnd(false);
    setUpNextDismissed(false);
  }, [chapter.bookmark]);

  useEffect(() => {
    const sentinel = endSentinelRef.current;
    const root = viewport.current;
    if (!sentinel || !root || !chapter.nextChapter || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setAtChapterEnd(entries.some((e) => e.isIntersecting));
      },
      { root, threshold: 0.1 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [chapter.bookmark, chapter.nextChapter]);
  const [width, setWidth] = useState<ReaderWidth>(() => {
    try {
      const saved = localStorage.getItem(READER_WIDTH_KEY);
      if (saved === 'compact' || saved === 'standard' || saved === 'wide') return saved;
    } catch {}
    return 'standard';
  });
  const [immersive, setImmersive] = useState(false);
  const [autoScrollSpeed, setAutoScrollSpeed] = useState<0 | 1 | 2 | 3>(0);
  const count = chapter.urls.length;

  function changeWidth(next: ReaderWidth) {
    setWidth(next);
    try {
      localStorage.setItem(READER_WIDTH_KEY, next);
    } catch {}
  }

  function jump(number: number) {
    const box = viewport.current;
    const target = box?.children[number - 1];
    if (box && target) {
      box.scrollTop =
        target.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    }
  }

  function retryPage(i: number) {
    setFailed((prev) => {
      const next = { ...prev };
      delete next[i];
      return next;
    });
    setRetryToken((prev) => ({ ...prev, [i]: (prev[i] ?? 0) + 1 }));
  }

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(chapter.bookmark));
      if (saved > 1 && saved <= chapter.urls.length) jump(saved);
    } catch {
      /* Storage can be disabled. */
    }
  }, [chapter]);

  // Preload next 2 upcoming pages for smooth vertical reading
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') return;
    for (let offset = 1; offset <= 2; offset += 1) {
      const targetUrl = chapter.urls[page - 1 + offset];
      if (targetUrl && !targetUrl.startsWith('blob:')) {
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = targetUrl;
      }
    }
  }, [page, chapter.urls]);

  // Optional smooth auto-scroll for hands-free manhwa/manga reading
  useEffect(() => {
    if (autoScrollSpeed === 0) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setAutoScrollSpeed(0);
      return;
    }
    const pxPerFrame = autoScrollSpeed === 1 ? 0.8 : autoScrollSpeed === 2 ? 1.6 : 2.8;
    let rafId = 0;
    const step = () => {
      const box = viewport.current;
      if (!box) return;
      const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 2;
      if (atBottom) {
        setAutoScrollSpeed(0);
        return;
      }
      box.scrollTop += pxPerFrame;
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [autoScrollSpeed]);

  const progressPct = count > 0 ? Math.min(100, Math.round((page / count) * 100)) : 0;

  const [settings, setSettings] = useState(false);
  useEffect(() => {
    if (!immersive) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const exit = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setImmersive(false);
    };
    document.addEventListener('keydown', exit);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', exit);
    };
  }, [immersive]);

  return (
    <div ref={shellRef} className={immersive ? 'fixed inset-0 z-[100] flex flex-col bg-bg text-ink' : 'space-y-2'}>
      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center">
          <button aria-label="Previous page" className="grid h-11 w-11 place-items-center disabled:opacity-40" disabled={page === 1} onClick={() => jump(page - 1)}>
            <ChevronLeft size={18} />
          </button>
          <span className="tabular-nums">{page} / {count}</span>
          <button aria-label="Next page" className="grid h-11 w-11 place-items-center disabled:opacity-40" disabled={page === count} onClick={() => jump(page + 1)}>
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="flex items-center">
          <button aria-label="Reading settings" aria-expanded={settings} onClick={() => setSettings(!settings)}
            className="grid h-11 w-11 place-items-center aria-expanded:text-accent">
            <SlidersHorizontal size={17} />
          </button>
          <button aria-label={immersive ? 'Exit fullscreen' : 'Immersive'} aria-pressed={immersive}
            onClick={() => setImmersive(!immersive)} className="grid h-11 w-11 place-items-center">
            {immersive ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        </div>
      </div>
      {settings && (
        <div className="grid grid-cols-2 gap-3 px-2 pb-2 text-xs text-muted sm:max-w-md">
          <label>Page width
            <select value={width} onChange={e => changeWidth(e.target.value as ReaderWidth)}
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-surface px-2 text-sm text-ink">
              <option value="compact">Compact</option><option value="standard">Standard</option><option value="wide">Wide</option>
            </select>
          </label>
          <label>Auto-scroll
            <select value={autoScrollSpeed} onChange={e => setAutoScrollSpeed(Number(e.target.value) as 0 | 1 | 2 | 3)}
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-surface px-2 text-sm text-ink">
              <option value={0}>Off</option><option value={1}>Slow</option><option value={2}>Medium</option><option value={3}>Fast</option>
            </select>
          </label>
        </div>
      )}

      {/* Reading progress bar */}
      <div className="h-1 w-full shrink-0 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className={`relative ${immersive ? 'flex min-h-0 flex-1 flex-col' : ''}`}>
      <div
        ref={viewport}
        tabIndex={0}
        aria-label="Chapter pages"
        role="region"
        className={`${immersive ? 'min-h-0 flex-1' : 'h-[72dvh]'} overflow-y-auto rounded-xl bg-black`}
        onScroll={(event) => {
          const box = event.currentTarget;
          const line = box.getBoundingClientRect().top + 2;
          let index = 0;
          while (index < count - 1 && box.children[index].getBoundingClientRect().bottom <= line) {
            index++;
          }
          if (index + 1 === page) return;
          setPage(index + 1);
          try {
            localStorage.setItem(chapter.bookmark, String(index + 1));
          } catch {
            /* Session only */
          }
        }}
      >
        {chapter.urls.map((url, i) => (
          <div key={`${i}-${retryToken[i] ?? 0}`} className={`mx-auto ${WIDTH_CLASSES[width]} last:min-h-full`}>
            {failed[i] ? (
              <div className="flex flex-col items-center justify-center gap-2 p-8 text-center text-sm text-white">
                <p>Page {i + 1} could not load. Check the file or direct image link.</p>
                <Button variant="secondary" size="sm" onClick={() => retryPage(i)}>
                  Retry page {i + 1}
                </Button>
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={url}
                loading="lazy"
                referrerPolicy="no-referrer"
                alt={'Page ' + (i + 1)}
                className="block min-h-32 w-full text-white"
                onError={() => setFailed((previous) => ({ ...previous, [i]: 1 }))}
              />
            )}
          </div>
        ))}
        <div ref={endSentinelRef} aria-hidden="true" className="h-4 w-full" />
      </div>

      {/* Quiet "Up Next" corner card when reaching the end of a chapter */}
      {atChapterEnd && chapter.nextChapter && !upNextDismissed && (
        <div
          role="region"
          aria-label="Next chapter"
          className="animate-pk-popover-up absolute bottom-4 right-4 z-20 flex max-w-xs items-center gap-3 rounded-2xl border border-accent bg-surface px-4 py-3 shadow-cozy"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-accent">
              Up Next
            </p>
            <p className="truncate font-display text-xs font-semibold text-ink">
              {chapter.nextChapter.label}
            </p>
          </div>
          <button
            type="button"
            onClick={() => chapter.nextChapter?.load()}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 active:scale-95"
          >
            Read
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Dismiss next chapter prompt"
            onClick={() => setUpNextDismissed(true)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
      </div>
    </div>
  );
}

export function ChapterReader({
  storyId,
  title,
  alternative,
  onlineOnly = false,
}: {
  storyId: string;
  title?: string;
  alternative?: string;
  onlineOnly?: boolean;
}) {
  const [chapter, setChapter] = useState<Chapter>();
  const [error, setError] = useState('');
  const [localOpen, setLocalOpen] = useState(!title);
  const [links, setLinks] = useState('');

  useEffect(
    () => () => {
      chapter?.urls.forEach((url) => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      });
    },
    [chapter]
  );

  function open(
    urls: string[],
    identity: string,
    label?: string,
    nextChapter?: { label: string; load: () => void } | null
  ) {
    let hash = 0;
    for (const char of identity) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
    setError('');
    setLocalOpen(false);
    setChapter({ urls, bookmark: 'pokayori:reader:' + storyId + ':' + hash, label, nextChapter });
  }

  return (
    <section className="min-w-0 space-y-3 text-ink">
      {(!title || chapter?.label) && <div className="flex flex-wrap items-center justify-between gap-2">
        {!title && <h2 className="font-display text-xl font-semibold">Chapter reader</h2>}
        {chapter?.label && <span className="text-xs font-medium text-accent">{chapter.label}</span>}
      </div>}
      {title && <OnlineChapters title={title} alternative={alternative} storyId={storyId} open={open} />}
      {!onlineOnly && (
        <details open={localOpen} onToggle={e => setLocalOpen(e.currentTarget.open)} className="space-y-3 text-sm">
          <summary className="w-fit cursor-pointer py-2 text-accent">Open your own pages</summary>
          <p className="text-sm text-muted">
            Choose one chapter of images. Files stay on this device and open in filename order. Reopen the same set to resume.
          </p>
          <input
            type="file"
            multiple
            aria-label="Choose chapter images"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="w-full text-sm file:mr-3 file:rounded-xl file:bg-bg file:p-3 file:text-ink"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []).sort((a, b) =>
                a.name.localeCompare(b.name, undefined, { numeric: true })
              );
              event.target.value = '';
              if (files.length) {
                open(
                  files.map((file) => URL.createObjectURL(file)),
                  JSON.stringify(files.map((f) => [f.name, f.size, f.lastModified]))
                );
              }
            }}
          />
          <details>
            <summary className="cursor-pointer text-sm">Read from direct image links</summary>
            <textarea
              aria-label="Image links"
              className="my-3 w-full rounded-xl bg-bg p-3 text-sm"
              rows={3}
              placeholder="One HTTPS image link per line, in reading order"
              value={links}
              onChange={(e) => setLinks(e.target.value)}
            />
            <Button
              onClick={() => {
                const urls = links
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .filter(Boolean);
                if (
                  !urls.length ||
                  !urls.every((value) => {
                    try {
                      const url = new URL(value);
                      return url.protocol === 'https:' && !url.username && !url.password;
                    } catch {
                      return false;
                    }
                  })
                ) {
                  return setError('Enter one valid HTTPS image link per line.');
                }
                open(urls, urls.join('\n'));
              }}
            >
              Load pages
            </Button>
            {error && <p role="alert">{error}</p>}
          </details>
        </details>
      )}
      {chapter && <Pages key={chapter.bookmark} chapter={chapter} />}
    </section>
  );
}
