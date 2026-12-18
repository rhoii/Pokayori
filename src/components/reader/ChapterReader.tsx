'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { ExternalLink as StoryExternalLink } from '@/types/story';
import {
  OnlineChapters,
  type ChapterNavAction,
  type ChapterOpenMetadata,
} from './OnlineChapters';
import { ReaderSettingsDrawer } from './ReaderSettingsDrawer';
import {
  loadReaderPrefs,
  resetReaderPrefs,
  resolveEffectiveDirection,
  resolveEffectiveMode,
  saveReaderPrefs,
  type ReaderBackground,
  type ReaderPrefs,
  type ReaderWidth,
} from '@/lib/manga/readerPrefs';
import {
  reportAtHomeDelivery,
  selectNextPagesToLoad,
  type PageLoadEntry,
} from '@/lib/manga/imageQueue';

type Chapter = {
  urls: string[];
  dataSaverUrls?: string[];
  expiresAt?: number;
  scanlationGroup?: string | null;
  scanlationGroupUrl?: string | null;
  providerLabel?: string;
  attributionUrl?: string;
  refreshPages?: () => Promise<{
    pages: string[];
    dataSaverPages?: string[];
    expiresAt?: number;
  } | null>;
  bookmark: string;
  label?: string;
  prevChapter?: ChapterNavAction | null;
  nextChapter?: ChapterNavAction | null;
  alternateEdition?: ChapterNavAction | null;
  switchProvider?: ChapterNavAction | null;
};

const WIDTH_CLASSES: Record<ReaderWidth, string> = {
  compact: 'max-w-[640px]',
  standard: 'max-w-[760px]',
  wide: 'max-w-[960px]',
  full: 'max-w-none',
};

const BG_CLASSES: Record<ReaderBackground, string> = {
  espresso: 'bg-[#171310]',
  obsidian: 'bg-[#0b0a09]',
  sepia: 'bg-[#221b15]',
  paper: 'bg-[#ece4d8]',
};

const MAX_CONCURRENT_IMAGES = 4;

function ReadingCanvas({
  chapter,
  prefs,
  mediaType,
  immersive,
  detailsUrl,
  onChromeVisibilityChange,
  onToggleImmersive,
  onOpenSettings,
  onUpdateUrls,
}: {
  chapter: Chapter;
  prefs: ReaderPrefs;
  mediaType?: 'manga' | 'manhwa';
  immersive: boolean;
  detailsUrl?: string;
  onChromeVisibilityChange?: (visible: boolean) => void;
  onToggleImmersive: () => void;
  onOpenSettings: () => void;
  onUpdateUrls: (nextUrls: string[], dataSaverUrls?: string[], expiresAt?: number) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const requestedRef = useRef<Set<number>>(new Set());
  const retryTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const lastScrollTopRef = useRef(0);
  const chapterRef = useRef(chapter);
  chapterRef.current = chapter;

  const effectiveMode = resolveEffectiveMode(prefs, mediaType);
  const effectiveDirection = resolveEffectiveDirection(prefs, mediaType);
  const count = chapter.urls.length;

  const [page, setPage] = useState(1);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [chromeFocused, setChromeFocused] = useState(false);
  const [entries, setEntries] = useState<Record<number, PageLoadEntry>>({});

  // Resolve primary and fallback URLs for a given page index based on quality pref
  const getUrlsForPage = useCallback(
    (idx: number, source: Chapter = chapterRef.current) => {
      const original = source.urls[idx] ?? null;
      const saver = source.dataSaverUrls?.[idx] ?? null;
      if (prefs.quality === 'data-saver' && saver) {
        return { primary: saver, fallback: original !== saver ? original : null };
      }
      return { primary: original, fallback: saver && saver !== original ? saver : null };
    },
    [prefs.quality]
  );

  // Reset entries when bookmark (chapter) or quality preference changes
  useEffect(() => {
    Object.values(retryTimersRef.current).forEach(clearTimeout);
    retryTimersRef.current = {};
    requestedRef.current = new Set([0, 1, 2, 3]);
    setEntries({});
    setPage(1);
    setChromeVisible(true);
    return () => {
      Object.values(retryTimersRef.current).forEach(clearTimeout);
      retryTimersRef.current = {};
    };
  }, [chapter.bookmark, prefs.quality]);

  // Restore saved page bookmark when opening chapter
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(chapter.bookmark));
      if (saved > 1 && saved <= count) {
        setPage(saved);
        requestedRef.current.add(saved - 1);
        if (effectiveMode === 'vertical') {
          requestAnimationFrame(() => {
            const box = viewportRef.current;
            const target = pageRefs.current[saved - 1];
            if (box && target) {
              box.scrollTop =
                target.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
            }
          });
        }
      }
    } catch {
      /* Storage may be disabled */
    }
  }, [chapter.bookmark, count, effectiveMode]);

  // Bounded-concurrency scheduler: promote idle/queued pages up to MAX_CONCURRENT_IMAGES
  useEffect(() => {
    if (count === 0) return;
    const toStart = selectNextPagesToLoad({
      totalPages: count,
      currentPageIndex: page - 1,
      entries,
      requestedIndices: requestedRef.current,
      maxConcurrent: MAX_CONCURRENT_IMAGES,
      lookahead: effectiveMode === 'vertical' ? 4 : 3,
    });
    if (toStart.length === 0) return;

    setEntries((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const idx of toStart) {
        const cur = next[idx];
        if (cur && cur.status !== 'idle' && cur.status !== 'queued') continue;
        const { primary } = getUrlsForPage(idx);
        if (!primary) continue;
        next[idx] = {
          status: 'loading',
          attempt: 1,
          src: primary,
          errorReason: null,
          startedAt: Date.now(),
        };
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [count, page, entries, effectiveMode, getUrlsForPage]);

  // Observe pages approaching viewport in vertical mode to feed the priority queue
  useEffect(() => {
    if (effectiveMode !== 'vertical' || typeof IntersectionObserver === 'undefined') return;
    const root = viewportRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (obsEntries) => {
        let added = false;
        for (const entry of obsEntries) {
          if (!entry.isIntersecting) continue;
          const idx = Number((entry.target as HTMLElement).dataset.pageIndex);
          if (Number.isInteger(idx) && !requestedRef.current.has(idx)) {
            requestedRef.current.add(idx);
            added = true;
          }
        }
        if (added) {
          // Trigger scheduler evaluation
          setEntries((prev) => ({ ...prev }));
        }
      },
      { root, rootMargin: '900px 0px', threshold: 0.01 }
    );

    for (let i = 0; i < count; i++) {
      const el = pageRefs.current[i];
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [count, effectiveMode, chapter.bookmark]);

  // Save reading position bookmark
  const persistPage = useCallback(
    (nextPage: number) => {
      setPage(nextPage);
      try {
        localStorage.setItem(chapter.bookmark, String(nextPage));
      } catch {
        /* Private session */
      }
    },
    [chapter.bookmark]
  );

  // Double-page spread calculation: wide landscape pages render solo
  const visiblePageIndices = useMemo(() => {
    if (effectiveMode === 'vertical') {
      return Array.from({ length: count }, (_, i) => i);
    }
    const idx = Math.max(0, Math.min(count - 1, page - 1));
    if (effectiveMode === 'single') return [idx];
    // Double page: show 1 page if it's cover (page 1), last page, or detected landscape spread
    if (idx === 0 || idx + 1 >= count || entries[idx]?.isLandscape || entries[idx + 1]?.isLandscape) {
      return [idx];
    }
    return [idx, idx + 1];
  }, [effectiveMode, count, page, entries]);

  const stepPage = useCallback(
    (delta: number) => {
      if (effectiveMode === 'vertical') {
        const target = Math.max(1, Math.min(count, page + delta));
        persistPage(target);
        const box = viewportRef.current;
        const el = pageRefs.current[target - 1];
        if (box && el) {
          box.scrollTop =
            el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
        }
        return;
      }
      const stride =
        effectiveMode === 'double' && visiblePageIndices.length === 2 && delta > 0
          ? 2
          : effectiveMode === 'double' && delta < 0 && page > 2
            ? 2
            : 1;
      const target = Math.max(1, Math.min(count, page + (delta > 0 ? stride : -stride)));
      persistPage(target);
      if (viewportRef.current) viewportRef.current.scrollTop = 0;
    },
    [effectiveMode, count, page, visiblePageIndices.length, persistPage]
  );

  // Keyboard navigation in single/double mode (respecting RTL vs LTR)
  useEffect(() => {
    if (effectiveMode === 'vertical') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepPage(effectiveDirection === 'rtl' ? -1 : 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPage(effectiveDirection === 'rtl' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [effectiveMode, effectiveDirection, stepPage]);

  // Smooth auto-scroll in vertical mode
  useEffect(() => {
    if (effectiveMode !== 'vertical' || prefs.autoScroll === 0) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const pxPerFrame = prefs.autoScroll === 1 ? 0.75 : prefs.autoScroll === 2 ? 1.5 : 2.6;
    let rafId = 0;
    const tick = () => {
      const box = viewportRef.current;
      if (!box) return;
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) return;
      box.scrollTop += pxPerFrame;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [effectiveMode, prefs.autoScroll]);

  // Handle successful page load + MangaDex@Home telemetry + landscape detection
  const handleImageLoad = useCallback(
    (idx: number, imgEl: HTMLImageElement) => {
      const cur = entries[idx];
      if (cur?.src) {
        reportAtHomeDelivery({
          url: cur.src,
          success: true,
          durationMs: Date.now() - cur.startedAt,
        });
      }
      const isLandscape =
        imgEl.naturalWidth > 0 &&
        imgEl.naturalHeight > 0 &&
        imgEl.naturalWidth > imgEl.naturalHeight * 1.15;

      setEntries((prev) => ({
        ...prev,
        [idx]: {
          status: 'loaded',
          attempt: prev[idx]?.attempt ?? 1,
          src: prev[idx]?.src ?? imgEl.src,
          errorReason: null,
          startedAt: prev[idx]?.startedAt ?? Date.now(),
          isLandscape,
        },
      }));
    },
    [entries]
  );

  // Automatic 3-step recovery on individual page failure (never reloads whole chapter)
  const handleImageError = useCallback(
    (idx: number) => {
      const cur = entries[idx];
      const attempt = cur?.attempt ?? 1;
      if (cur?.src) {
        reportAtHomeDelivery({
          url: cur.src,
          success: false,
          durationMs: Date.now() - cur.startedAt,
        });
      }

      const { primary, fallback } = getUrlsForPage(idx);

      // Step 2: Retry with alternate quality (e.g., data-saver) after 600ms backoff
      if (attempt === 1 && fallback && fallback !== cur?.src) {
        setEntries((prev) => ({
          ...prev,
          [idx]: {
            status: 'retrying',
            attempt: 2,
            src: null,
            errorReason: 'Switching to backup image quality…',
            startedAt: Date.now(),
          },
        }));
        clearTimeout(retryTimersRef.current[idx]);
        retryTimersRef.current[idx] = setTimeout(() => {
          setEntries((prev) => ({
            ...prev,
            [idx]: {
              status: 'retrying',
              attempt: 2,
              src: fallback,
              errorReason: 'Retrying page…',
              startedAt: Date.now(),
            },
          }));
        }, 600);
        return;
      }

      // Step 3: Deduplicated At-Home manifest refresh (strictly follows MangaDex@Home routing)
      if (attempt <= 2 && chapterRef.current.refreshPages) {
        setEntries((prev) => ({
          ...prev,
          [idx]: {
            status: 'retrying',
            attempt: 3,
            src: null,
            errorReason: 'Refreshing chapter source…',
            startedAt: Date.now(),
          },
        }));
        clearTimeout(retryTimersRef.current[idx]);
        retryTimersRef.current[idx] = setTimeout(() => {
          void chapterRef.current.refreshPages?.().then((fresh) => {
            if (fresh?.pages?.length) {
              onUpdateUrls(fresh.pages, fresh.dataSaverPages, fresh.expiresAt);
              const freshUrl =
                prefs.quality === 'data-saver' && fresh.dataSaverPages?.[idx]
                  ? fresh.dataSaverPages[idx]
                  : fresh.pages[idx];
              if (freshUrl && freshUrl !== cur?.src) {
                setEntries((prev) => ({
                  ...prev,
                  [idx]: {
                    status: 'retrying',
                    attempt: 3,
                    src: freshUrl,
                    errorReason: 'Loading from refreshed node…',
                    startedAt: Date.now(),
                  },
                }));
                return;
              }
            }
            setEntries((prev) => ({
              ...prev,
              [idx]: {
                status: 'failed',
                attempt: 3,
                src: primary,
                errorReason: 'Image server did not respond',
                startedAt: Date.now(),
              },
            }));
          });
        }, 1200);
        return;
      }

      // Terminal failure after bounded retries
      setEntries((prev) => ({
        ...prev,
        [idx]: {
          status: 'failed',
          attempt,
          src: primary,
          errorReason: 'Image unavailable from source node',
          startedAt: Date.now(),
        },
      }));
    },
    [entries, getUrlsForPage, onUpdateUrls, prefs.quality]
  );

  // Manual single-page retry (freshens manifest if available)
  const retrySinglePage = useCallback(
    async (idx: number) => {
      setEntries((prev) => ({
        ...prev,
        [idx]: {
          status: 'retrying',
          attempt: 1,
          src: null,
          errorReason: 'Refreshing image…',
          startedAt: Date.now(),
        },
      }));

      if (chapterRef.current.refreshPages) {
        const fresh = await chapterRef.current.refreshPages();
        if (fresh?.pages?.length) {
          onUpdateUrls(fresh.pages, fresh.dataSaverPages, fresh.expiresAt);
          const freshUrl =
            prefs.quality === 'data-saver' && fresh.dataSaverPages?.[idx]
              ? fresh.dataSaverPages[idx]
              : fresh.pages[idx];
          if (freshUrl) {
            setEntries((prev) => ({
              ...prev,
              [idx]: {
                status: 'loading',
                attempt: 1,
                src: freshUrl,
                errorReason: null,
                startedAt: Date.now(),
              },
            }));
            return;
          }
        }
      }

      const { primary } = getUrlsForPage(idx);
      setEntries((prev) => ({
        ...prev,
        [idx]: {
          status: 'loading',
          attempt: 1,
          src: primary ? `${primary}${primary.includes('?') ? '&' : '?'}retry=${Date.now()}` : null,
          errorReason: null,
          startedAt: Date.now(),
        },
      }));
    },
    [getUrlsForPage, onUpdateUrls, prefs.quality]
  );

  const progressPct = count > 0 ? Math.min(100, Math.round((page / count) * 100)) : 0;
  const showChrome = !prefs.autoHideChrome || chromeVisible || chromeFocused;
  useEffect(() => {
    onChromeVisibilityChange?.(showChrome);
  }, [showChrome, onChromeVisibilityChange]);
  const isAtFinalPage = effectiveMode !== 'vertical' && visiblePageIndices[visiblePageIndices.length - 1] === count - 1;

  // Order pages for double-page spread according to reading direction
  const orderedSpreadIndices =
    effectiveMode === 'double' && visiblePageIndices.length === 2 && effectiveDirection === 'rtl'
      ? [visiblePageIndices[1], visiblePageIndices[0]]
      : visiblePageIndices;

  const renderPageSlot = (idx: number) => {
    const entry = entries[idx];
    const status = entry?.status ?? 'idle';
    const isVertical = effectiveMode === 'vertical';

    if (status === 'failed') {
      return (
        <div
          key={idx}
          ref={(el) => {
            pageRefs.current[idx] = el;
          }}
          data-page-index={idx}
          className="flex items-center justify-between gap-4 border-y border-border bg-surface px-4 py-3 text-xs text-ink"
        >
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium text-ink">Page {idx + 1} unavailable</p>
            <p className="text-[11px] text-muted">
              {entry?.errorReason || 'Could not load image from source.'}
            </p>
          </div>
          <div className="flex flex-wrap shrink-0 items-center gap-2">
            {chapter.alternateEdition && (
              <button
                type="button"
                onClick={() => chapter.alternateEdition?.load()}
                className="inline-flex min-h-8 items-center rounded-md border border-accent bg-surface px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-elevated"
              >
                {chapter.alternateEdition.label}
              </button>
            )}
            {chapter.switchProvider && (
              <button
                type="button"
                onClick={() => chapter.switchProvider?.load()}
                className="inline-flex min-h-8 items-center rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent"
              >
                {chapter.switchProvider.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => void retrySinglePage(idx)}
              className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent"
            >
              <RefreshCw size={12} aria-hidden="true" />
              <span>Retry page {idx + 1}</span>
            </button>
          </div>
        </div>
      );
    }

    const activeSrc = entry?.src;

    return (
      <div
        key={idx}
        ref={(el) => {
          pageRefs.current[idx] = el;
        }}
        data-page-index={idx}
        className={
          isVertical
            ? 'relative w-full'
            : 'relative flex min-h-[55dvh] w-full items-center justify-center'
        }
      >
        {activeSrc ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeSrc}
              alt={'Page ' + (idx + 1)}
              referrerPolicy="no-referrer"
              decoding="async"
              onLoad={(e) => handleImageLoad(idx, e.currentTarget)}
              onError={() => handleImageError(idx)}
              className={
                isVertical
                  ? 'block h-auto w-full select-none'
                  : 'block max-h-[82dvh] w-auto max-w-full select-none object-contain'
              }
            />
            {status === 'retrying' && (
              <div className="flex items-center justify-center gap-2 bg-surface px-4 py-2.5 text-[11px] text-muted">
                <RefreshCw size={12} className="animate-spin text-accent" aria-hidden="true" />
                <span>
                  Page {idx + 1}: {entry?.errorReason || 'Retrying…'}
                </span>
              </div>
            )}
          </>
        ) : (
          <div
            aria-label={status === 'retrying' ? `Retrying page ${idx + 1}` : `Loading page ${idx + 1}`}
            className="flex min-h-[14rem] w-full flex-col items-center justify-center gap-2 bg-surface/40 px-4 py-8 text-[11px] text-muted"
          >
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-accent" />
            <span>
              {status === 'retrying'
                ? `Page ${idx + 1} · ${entry?.errorReason || 'Retrying…'}`
                : `Page ${idx + 1}`}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={
        immersive
          ? `fixed inset-0 z-[100] flex flex-col ${BG_CLASSES[prefs.background]} text-ink`
          : 'relative space-y-0'
      }
    >
      {/* Discreet 2.5px Amber Reading Progress Hairline */}
      <div className="h-[2.5px] w-full shrink-0 overflow-hidden bg-border" aria-hidden="true">
        <div
          className="h-full bg-accent transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Reading Viewport */}
      <div
        ref={viewportRef}
        tabIndex={0}
        aria-label="Chapter pages"
        role="region"
        onClick={(e) => {
          if (effectiveMode === 'vertical') {
            if (prefs.autoHideChrome) setChromeVisible((v) => !v);
            return;
          }
          // Tap/click left or right third in single/double mode to turn pages
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / rect.width;
          if (relX < 0.3) {
            stepPage(effectiveDirection === 'rtl' ? 1 : -1);
          } else if (relX > 0.7) {
            stepPage(effectiveDirection === 'rtl' ? -1 : 1);
          } else if (prefs.autoHideChrome) {
            setChromeVisible((v) => !v);
          }
        }}
        onScroll={(event) => {
          if (effectiveMode !== 'vertical') return;
          const box = event.currentTarget;
          const currentScrollTop = box.scrollTop;
          const delta = currentScrollTop - lastScrollTopRef.current;
          lastScrollTopRef.current = currentScrollTop;

          if (prefs.autoHideChrome) {
            if (delta > 16 && currentScrollTop > 120) {
              setChromeVisible(false);
            } else if (delta < -12 || currentScrollTop <= 40) {
              setChromeVisible(true);
            }
          }

          const line = box.getBoundingClientRect().top + 80;
          let visibleIdx = 0;
          for (let i = 0; i < count; i++) {
            const el = pageRefs.current[i];
            if (!el) continue;
            if (el.getBoundingClientRect().top <= line) {
              visibleIdx = i;
            } else {
              break;
            }
          }
          if (visibleIdx + 1 !== page) {
            persistPage(visibleIdx + 1);
          }
        }}
        className={`${
          immersive ? 'min-h-0 flex-1' : 'h-[78dvh]'
        } overflow-y-auto ${BG_CLASSES[prefs.background]} focus:outline-none`}
      >
        {effectiveMode === 'vertical' ? (
          /* Manhwa / Continuous Vertical Canvas: Zero gaps, zero borders, zero rounded corners */
          <div className={`mx-auto w-full ${WIDTH_CLASSES[prefs.width]}`}>
            {visiblePageIndices.map((idx) => renderPageSlot(idx))}
          </div>
        ) : (
          /* Manga Single / Double Page Canvas */
          <div
            className={`mx-auto flex min-h-full w-full items-center justify-center px-2 py-4 ${
              effectiveMode === 'double' && orderedSpreadIndices.length === 2
                ? 'max-w-[1280px]'
                : WIDTH_CLASSES[prefs.width]
            }`}
          >
            <div
              className={
                effectiveMode === 'double' && orderedSpreadIndices.length === 2
                  ? 'grid w-full grid-cols-2 items-center gap-0'
                  : 'w-full'
              }
            >
              {orderedSpreadIndices.map((idx) => renderPageSlot(idx))}
            </div>
          </div>
        )}

        {/* Clean End-of-Chapter Transition */}
        {(effectiveMode === 'vertical' || isAtFinalPage) && (
          <footer
            aria-label="Chapter complete"
            onClick={(e) => e.stopPropagation()}
            className="mx-auto my-8 max-w-xl border-t border-border px-5 pt-6 pb-16 text-center"
          >
            <p className="text-[11px] font-medium text-muted">Finished reading</p>
            <h3 className="mt-1 font-display text-base font-semibold text-ink">
              {chapter.label || 'Chapter complete'}
            </h3>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {chapter.prevChapter && (
                <button
                  type="button"
                  onClick={() => chapter.prevChapter?.load()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-ink"
                >
                  <ArrowLeft size={13} aria-hidden="true" />
                  <span>Previous chapter</span>
                </button>
              )}

              {chapter.nextChapter ? (
                <button
                  type="button"
                  onClick={() => chapter.nextChapter?.load()}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent px-5 py-2 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  <span className="max-w-[16rem] truncate">Next: {chapter.nextChapter.label}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              ) : (
                <span className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-4 py-2 text-xs text-muted">
                  You&apos;re caught up
                </span>
              )}

              {detailsUrl && (
                <Link
                  href={detailsUrl}
                  className="inline-flex min-h-10 items-center px-3 py-2 text-xs font-medium text-muted transition-colors hover:text-accent"
                >
                  Back to details
                </Link>
              )}
            </div>
          </footer>
        )}
      </div>

      {/* Unified Discreet Bottom Reading Progress Pill (auto-hides smoothly on downward scroll) */}
      <div
        onFocus={() => setChromeFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setChromeFocused(false);
          }
        }}
        className={`pointer-events-none sticky bottom-3 z-20 -mt-12 flex justify-center px-3 pb-[env(safe-area-inset-bottom)] transition-opacity duration-200 ${
          showChrome ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-border bg-surface/95 px-2 py-1 text-xs text-ink shadow-cozy">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => stepPage(-1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-35"
          >
            <ChevronLeft size={15} aria-hidden="true" />
          </button>

          <span className="min-w-[4.25rem] text-center text-xs font-medium tabular-nums text-ink">
            {page} / {count}
          </span>

          <button
            type="button"
            aria-label="Next page"
            disabled={page >= count}
            onClick={() => stepPage(1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-35"
          >
            <ChevronRight size={15} aria-hidden="true" />
          </button>

          {immersive && (
            <>
              <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
              <button
                type="button"
                aria-label="Reading settings"
                onClick={onOpenSettings}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-elevated hover:text-ink"
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Exit fullscreen"
                onClick={onToggleImmersive}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-elevated hover:text-ink"
              >
                <Minimize size={14} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ChapterReader({
  storyId,
  title,
  alternative,
  alternativeTitles,
  mediaType,
  originalLanguage,
  year,
  author,
  anilistId,
  malId,
  externalLinks = [],
  detailsUrl,
  onlineOnly = false,
}: {
  storyId: string;
  title?: string;
  alternative?: string;
  alternativeTitles?: string[];
  mediaType?: 'manga' | 'manhwa';
  originalLanguage?: string | null;
  year?: number | null;
  author?: string | null;
  anilistId?: number | null;
  malId?: number | null;
  externalLinks?: StoryExternalLink[];
  detailsUrl?: string;
  onlineOnly?: boolean;
}) {
  const [chapter, setChapter] = useState<Chapter>();
  const [prefs, setPrefs] = useState<ReaderPrefs>(() => loadReaderPrefs());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [error, setError] = useState('');
  const [links, setLinks] = useState('');

  const effectiveMode = resolveEffectiveMode(prefs, mediaType);
  const effectiveDirection = resolveEffectiveDirection(prefs, mediaType);

  const updatePrefs = useCallback((patch: Partial<ReaderPrefs>) => {
    setPrefs(saveReaderPrefs(patch));
  }, []);

  const handleResetPrefs = useCallback(() => {
    setPrefs(resetReaderPrefs());
  }, []);

  useEffect(() => {
    if (!immersive) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setImmersive(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [immersive]);

  useEffect(
    () => () => {
      chapter?.urls.forEach((url) => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      });
    },
    [chapter]
  );

  const open = useCallback(
    (
      urls: string[],
      identity: string,
      label?: string,
      nextChapter?: ChapterNavAction | null,
      meta?: ChapterOpenMetadata
    ) => {
      let hash = 0;
      for (const char of identity) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
      setError('');
      setChapter({
        urls,
        dataSaverUrls: meta?.dataSaverUrls,
        expiresAt: meta?.expiresAt,
        scanlationGroup: meta?.scanlationGroup,
        scanlationGroupUrl: meta?.scanlationGroupUrl,
        providerLabel: meta?.providerLabel,
        attributionUrl: meta?.attributionUrl,
        prevChapter: meta?.prevChapter ?? null,
        alternateEdition: meta?.alternateEdition ?? null,
        switchProvider: meta?.switchProvider ?? null,
        refreshPages: meta?.refreshPages,
        bookmark: 'pokayori:reader:' + storyId + ':' + hash,
        label,
        nextChapter,
      });
    },
    [storyId]
  );

  const handleLocalFiles = useCallback(
    (files: File[]) => {
      open(
        files.map((file) => URL.createObjectURL(file)),
        JSON.stringify(files.map((f) => [f.name, f.size, f.lastModified])),
        'Local chapter'
      );
    },
    [open]
  );

  const handleDirectLinks = useCallback(
    (urls: string[]) => {
      open(urls, urls.join('\n'), 'Direct image chapter');
    },
    [open]
  );

  const toolbarRightSlot = (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Reading settings"
        aria-expanded={settingsOpen}
        onClick={() => setSettingsOpen(true)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-ink"
      >
        <SlidersHorizontal size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={immersive ? 'Exit fullscreen' : 'Immersive'}
        aria-pressed={immersive}
        onClick={() => setImmersive((v) => !v)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-ink"
      >
        {immersive ? <Minimize size={15} aria-hidden="true" /> : <Maximize size={15} aria-hidden="true" />}
      </button>
    </div>
  );

  return (
    <section className="min-w-0 space-y-3 text-ink">
      {/* Primary Online Manga/Manhwa Toolbar */}
      {title ? (
        <OnlineChapters
          title={title}
          alternative={alternative}
          alternativeTitles={alternativeTitles}
          mediaType={mediaType}
          originalLanguage={originalLanguage}
          year={year}
          author={author}
          anilistId={anilistId}
          malId={malId}
          storyId={storyId}
          externalLinks={externalLinks}
          detailsUrl={detailsUrl}
          onOpenLocalOptions={() => setSettingsOpen(true)}
          chromeHidden={Boolean(chapter) && !chromeVisible && !settingsOpen}
          toolbarRightSlot={toolbarRightSlot}
          open={open}
        />
      ) : (
        /* Standalone Local Reader Mode (when no online title is supplied) */
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">Chapter reader</h2>
            {toolbarRightSlot}
          </div>
          {!onlineOnly && (
            <div className="space-y-3 rounded-xl border border-border bg-surface p-4 text-sm">
              <p className="text-xs text-muted">
                Choose one chapter of images. Files stay on this device and open in filename order.
              </p>
              <input
                type="file"
                multiple
                aria-label="Choose chapter images"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-ink"
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []).sort((a, b) =>
                    a.name.localeCompare(b.name, undefined, { numeric: true })
                  );
                  event.target.value = '';
                  if (files.length) handleLocalFiles(files);
                }}
              />
              <div className="space-y-2 border-t border-border pt-3">
                <label className="block text-xs font-medium text-muted">
                  Read from direct image links
                </label>
                <textarea
                  aria-label="Image links"
                  className="w-full rounded-lg border border-border bg-bg p-2.5 text-xs text-ink"
                  rows={3}
                  placeholder="One HTTPS image link per line, in reading order"
                  value={links}
                  onChange={(e) => setLinks(e.target.value)}
                />
                <Button
                  size="sm"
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
                    handleDirectLinks(urls);
                  }}
                >
                  Load pages
                </Button>
                {error && <p role="alert" className="text-xs text-accent">{error}</p>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active Reading Canvas */}
      {chapter && (
        <ReadingCanvas
          key={chapter.bookmark}
          chapter={chapter}
          prefs={prefs}
          mediaType={mediaType}
          immersive={immersive}
          detailsUrl={detailsUrl}
          onChromeVisibilityChange={setChromeVisible}
          onToggleImmersive={() => setImmersive((v) => !v)}
          onOpenSettings={() => setSettingsOpen(true)}
          onUpdateUrls={(nextUrls, dataSaverUrls, expiresAt) =>
            setChapter((prev) =>
              prev ? { ...prev, urls: nextUrls, dataSaverUrls, expiresAt } : prev
            )
          }
        />
      )}

      {/* Organized Reading Preferences Drawer (includes secondary local file options) */}
      <ReaderSettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        effectiveMode={effectiveMode}
        effectiveDirection={effectiveDirection}
        onUpdate={updatePrefs}
        onReset={handleResetPrefs}
        onLocalFiles={!onlineOnly ? handleLocalFiles : undefined}
        onDirectLinks={!onlineOnly ? handleDirectLinks : undefined}
        showLocalOptions={!onlineOnly && Boolean(title)}
      />
    </section>
  );
}
