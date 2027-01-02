'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playbackTitle } from '@/lib/media/playbackTitle';
import { usePlaybackTitle } from '@/lib/media/usePlaybackTitle';
import { setAnimeRecoveryDismissed } from '@/lib/media/animeProgress';
import { notifyProgressChanged } from '@/lib/media/progressEvents';
import { saveReadingProgress } from '@/lib/media/readingProgress';
import { useOptionalShelf } from '@/lib/store/shelfStore';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  List,
  Maximize,
  Minimize,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { ExternalLink as StoryExternalLink, ReadingAdaptation, StoryItem, StoryReleaseStatus } from '@/types/story';
import { ReadingContinuation } from './ReadingContinuation';
import {
  OnlineChapters,
  type ChapterNavAction,
  type ChapterOpenMetadata,
} from './OnlineChapters';
import { ReaderSettingsDrawer } from './ReaderSettingsDrawer';
import {
  DEFAULT_READER_PREFS,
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
  sameChapterPages,
  selectNextPagesToLoad,
  type PageLoadEntry,
} from '@/lib/manga/imageQueue';
import {
  buildImageCacheKey,
  getNetworkProfile,
  READER_IMAGE_TIMEOUT_MS,
  recordPerfMetric,
  setPerfTiming,
  sharedReaderImageCache,
} from '@/lib/manga/imageCache';

type Chapter = {
  storyId: string;
  chapterId?: string;
  sourceId?: string;
  language?: string;
  urls: string[];
  dataSaverUrls?: string[];
  expiresAt?: number;
  scanlationGroup?: string | null;
  scanlationGroupUrl?: string | null;
  providerLabel?: string;
  attributionUrl?: string;
  chapterNumber?: string | null;
  chapterTitle?: string | null;
  initialPage?: number;
  hasMoreChapters?: boolean;
  resetToTop?: boolean;
  refreshPages?: (force?: boolean) => Promise<{
    pages: string[];
    dataSaverPages?: string[];
    expiresAt?: number;
  } | null>;
  bookmark: string;
  doneKey: string;
  label?: string;
  prevChapter?: ChapterNavAction | null;
  nextChapter?: ChapterNavAction | null;
  alternateEdition?: ChapterNavAction | null;
  switchProvider?: ChapterNavAction | null;
};

function unwrapProxyPageUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith('/api/chapters/page?')) {
    try {
      const parsed = new URL(rawUrl, 'https://pokayori.local');
      return parsed.searchParams.get('url');
    } catch {
      return null;
    }
  }
  return rawUrl;
}

function buildProxyPageUrl(
  rawUrl: string | null | undefined,
  sourceId?: string,
  retryNonce?: number
): string | null {
  const unwrapped = unwrapProxyPageUrl(rawUrl);
  if (!unwrapped || !/^https:\/\//i.test(unwrapped)) return null;
  const qs = new URLSearchParams({ url: unwrapped });
  if (sourceId) qs.set('provider', sourceId);
  if (retryNonce) qs.set('retry', String(retryNonce));
  return `/api/chapters/page?${qs.toString()}`;
}

function withSameOriginRetryNonce(rawUrl: string, retryNonce: number): string {
  if (!rawUrl.startsWith('/api/chapters/')) return rawUrl;
  try {
    const parsed = new URL(rawUrl, 'https://pokayori.local');
    parsed.searchParams.set('retry', String(retryNonce));
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

function isProxiedPageUrl(url: string | null | undefined): boolean {
  return Boolean(url && url.startsWith('/api/chapters/page?'));
}

function providerRequiresRefererProxy(sourceId?: string): boolean {
  return sourceId === 'mangakatana' || sourceId === 'atsumaru';
}

function getColumnWidthClass(width: ReaderWidth, mediaType?: 'manga' | 'manhwa'): string {
  if (width === 'compact') return 'max-w-[580px]';
  if (width === 'wide') return 'max-w-[900px]';
  if (width === 'full') return 'max-w-none';
  return mediaType === 'manga' ? 'max-w-[700px]' : 'max-w-[780px]';
}

const BG_CLASSES: Record<ReaderBackground, string> = {
  theme: 'bg-bg',
  espresso: 'bg-[#171310]',
  obsidian: 'bg-[#0b0a09]',
  sepia: 'bg-[#221b15]',
  paper: 'bg-[#ece4d8]',
};


function ReadingCanvas({
  chapter,
  prefs,
  mediaType,
  seriesStatus,
  immersive,
  detailsUrl,
  onChromeVisibilityChange,
  onOpenChapters,
  onUpdateUrls,
}: {
  chapter: Chapter;
  prefs: ReaderPrefs;
  mediaType?: 'manga' | 'manhwa';
  seriesStatus?: StoryReleaseStatus;
  immersive: boolean;
  detailsUrl?: string;
  onChromeVisibilityChange?: (visible: boolean) => void;
  onOpenChapters?: () => void;
  onUpdateUrls: (nextUrls: string[], dataSaverUrls?: string[], expiresAt?: number) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const requestedRef = useRef<Set<number>>(new Set());
  const retryTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const transientRetriesRef = useRef<Record<number, number>>({});
  const lastScrollTopRef = useRef(0);
  const scrollDirectionRef = useRef<1 | -1>(1);
  const prefetchedNextRef = useRef(false);
  const preloadAbortRef = useRef<AbortController | null>(null);
  const chapterRef = useRef(chapter);
  chapterRef.current = chapter;

  const network = useMemo(() => getNetworkProfile(), []);
  const effectiveMode = resolveEffectiveMode(prefs, mediaType);
  const effectiveDirection = resolveEffectiveDirection(prefs, mediaType);
  const count = chapter.urls.length;

  const [page, setPage] = useState(1);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [chromeFocused, setChromeFocused] = useState(false);
  const [entries, setEntries] = useState<Record<number, PageLoadEntry>>({});
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const loadTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const getUrlsForPage = useCallback(
    (idx: number, source: Chapter = chapterRef.current) => {
      const rawOriginal = source.urls[idx] ?? null;
      const rawSaver = source.dataSaverUrls?.[idx] ?? null;
      const wrap = (u: string | null) =>
        u && providerRequiresRefererProxy(source.sourceId)
          ? (buildProxyPageUrl(u, source.sourceId) ?? u)
          : u;
      const original = wrap(rawOriginal);
      const saver = wrap(rawSaver);
      if (prefs.quality === 'data-saver' && saver) {
        return { primary: saver, fallback: original !== saver ? original : null };
      }
      return { primary: original, fallback: saver && saver !== original ? saver : null };
    },
    [prefs.quality]
  );

  // Reset per-chapter state ONLY on chapter or quality change (never on immersive/width/modal toggles)
  useEffect(() => {
    Object.values(retryTimersRef.current).forEach(clearTimeout);
    retryTimersRef.current = {};
    transientRetriesRef.current = {};
    Object.values(loadTimersRef.current).forEach(clearTimeout);
    loadTimersRef.current = {};
    preloadAbortRef.current?.abort();
    preloadAbortRef.current = new AbortController();
    prefetchedNextRef.current = false;
    scrollDirectionRef.current = 1;
    // Prioritize page 0 immediately alongside initial lookahead without waiting for observers
    requestedRef.current = new Set([0, 1, 2, 3]);
    setEntries({});
    setPage(1);
    setChromeVisible(true);
    lastScrollTopRef.current = 0;

    return () => {
      Object.values(retryTimersRef.current).forEach(clearTimeout);
      retryTimersRef.current = {};
      Object.values(loadTimersRef.current).forEach(clearTimeout);
      loadTimersRef.current = {};
      preloadAbortRef.current?.abort();
    };
  }, [chapter.bookmark, prefs.quality]);

  // Reset scroll to top on explicit chapter navigation without clearing loaded page state
  useEffect(() => {
    if (!chapter.resetToTop) return;
    try {
      localStorage.setItem(chapter.bookmark, '1');
    } catch {}
    if (immersive && viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [chapter.bookmark, chapter.resetToTop, immersive]);

  // Restore saved reading position (or target page when switching providers from a failed page)
  useEffect(() => {
    if (chapter.resetToTop && !chapter.initialPage) return;
    try {
      const requested =
        chapter.initialPage && chapter.initialPage >= 1
          ? Math.min(chapter.initialPage, count)
          : Number(localStorage.getItem(chapter.bookmark));
      if (requested > 1 && requested <= count) {
        setPage(requested);
        requestedRef.current.add(requested - 1);
        if (effectiveMode === 'vertical') {
          requestAnimationFrame(() => {
            const target = pageRefs.current[requested - 1];
            if (!target) return;
            if (immersive && viewportRef.current) {
              const box = viewportRef.current;
              box.scrollTop =
                target.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
            } else {
              target.scrollIntoView({ block: 'start' });
            }
          });
        }
      }
    } catch {
      /* Storage may be disabled */
    }
  }, [chapter.bookmark, chapter.initialPage, chapter.resetToTop, count, effectiveMode, immersive]);

  // Bounded-concurrency scheduler: promote idle/queued pages up to adaptive maxConcurrent
  useEffect(() => {
    if (effectiveMode !== 'vertical') return;
    const radius = Math.max(network.manhwaAhead, network.mangaAhead) + 4;
    const distant: number[] = [];
    for (const [key, entry] of Object.entries(entriesRef.current)) {
      const idx = Number(key);
      if (Math.abs(idx - (page - 1)) <= radius || entry.status === 'loaded' || entry.status === 'failed') continue;
      clearTimeout(loadTimersRef.current[idx]);
      clearTimeout(retryTimersRef.current[idx]);
      delete loadTimersRef.current[idx];
      delete retryTimersRef.current[idx];
      delete transientRetriesRef.current[idx];
      requestedRef.current.delete(idx);
      distant.push(idx);
    }
    if (distant.length) setEntries(prev => {
      const next = { ...prev };
      for (const idx of distant) if (next[idx]?.status !== 'loaded') delete next[idx];
      return next;
    });
  }, [page, effectiveMode, network]);

  useEffect(() => {
    if (count === 0) return;
    const lookahead = effectiveMode === 'vertical' ? network.manhwaAhead : network.mangaAhead;
    const lookbehind = effectiveMode === 'vertical' ? network.manhwaBehind : network.mangaBehind;
    const toStart = selectNextPagesToLoad({
      totalPages: count,
      currentPageIndex: page - 1,
      entries,
      requestedIndices: requestedRef.current,
      maxConcurrent: network.maxConcurrent,
      lookahead,
      lookbehind,
      scrollDirection: scrollDirectionRef.current,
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
  }, [count, page, entries, effectiveMode, getUrlsForPage, network]);

  // Sliding-window background preloading & decoding for Single & Double page modes
  // (Vertical mode already mounts prioritized <img> elements directly, avoiding duplicate requests)
  useEffect(() => {
    if (count === 0 || effectiveMode === 'vertical') return;
    const signal = preloadAbortRef.current?.signal;
    const currentIdx = page - 1;
    const windowStart = Math.max(0, currentIdx - network.mangaBehind);
    const windowEnd = Math.min(count - 1, currentIdx + network.mangaAhead);

    const targets: number[] = [];
    for (let i = currentIdx; i <= windowEnd; i++) targets.push(i);
    for (let i = currentIdx - 1; i >= windowStart; i--) targets.push(i);

    let cancelled = false;
    const runWindow = async () => {
      const queue = [...targets];
      const workers = Array.from({ length: Math.min(network.maxConcurrent, queue.length) }, async () => {
        while (queue.length > 0 && !cancelled && !signal?.aborted) {
          const idx = queue.shift();
          if (idx === undefined) break;
          if (entriesRef.current[idx]?.status === 'loaded') continue;
          const { primary } = getUrlsForPage(idx);
          if (!primary) continue;
          const cacheKey = buildImageCacheKey({
            provider: chapterRef.current.providerLabel || 'local',
            series: chapterRef.current.bookmark,
            chapter: chapterRef.current.doneKey,
            edition: chapterRef.current.scanlationGroup || 'default',
            page: idx,
            quality: prefs.quality,
          });
          await sharedReaderImageCache.preload({
            key: cacheKey,
            url: primary,
            expiresAt: chapterRef.current.expiresAt,
            decode: true,
            priority: idx === currentIdx || idx === currentIdx + 1 ? 'high' : 'low',
            signal,
            onFirstDecodeMs: idx === 0 ? (ms) => setPerfTiming('firstImageDecodeMs', ms) : undefined,
          });
        }
      });
      await Promise.all(workers);
    };

    void runWindow();
    return () => {
      cancelled = true;
    };
  }, [count, page, effectiveMode, getUrlsForPage, network, prefs.quality, chapter.bookmark]);

  // Observe pages approaching viewport in vertical mode (1–2 viewport heights ahead)
  useEffect(() => {
    if (effectiveMode !== 'vertical' || typeof IntersectionObserver === 'undefined') return;
    const root = immersive ? viewportRef.current : null;
    if (immersive && !root) return;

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
          setEntries((prev) => ({ ...prev }));
        }
      },
      { root, rootMargin: `${network.preloadMarginPx}px 0px`, threshold: 0.01 }
    );

    for (let i = 0; i < count; i++) {
      const el = pageRefs.current[i];
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [count, effectiveMode, chapter.bookmark, immersive, network.preloadMarginPx]);

  const persistPage = useCallback(
    (nextPage: number) => {
      setPage(nextPage);
      try {
        localStorage.setItem(chapter.bookmark, String(nextPage));
        if (chapter.chapterId) {
          setAnimeRecoveryDismissed(chapter.storyId, false);
          saveReadingProgress(localStorage, chapter.storyId, {
            chapterId: chapter.chapterId,
            chapterNumber: chapter.chapterNumber ?? null,
            page: nextPage,
            pageCount: count,
            source: chapter.sourceId ?? null,
            language: chapter.language ?? null,
            updatedAt: Date.now(),
          });
          notifyProgressChanged(chapter.storyId);
        }
      } catch {
        /* Private session */
      }
    },
    [chapter, count]
  );

  const visiblePageIndices = useMemo(() => {
    if (effectiveMode === 'vertical') {
      return Array.from({ length: count }, (_, i) => i);
    }
    const idx = Math.max(0, Math.min(count - 1, page - 1));
    if (effectiveMode === 'single') return [idx];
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
        const el = pageRefs.current[target - 1];
        if (el) {
          if (immersive && viewportRef.current) {
            const box = viewportRef.current;
            box.scrollTop =
              el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
          } else {
            el.scrollIntoView({ block: 'start', behavior: 'smooth' });
          }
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
      if (immersive && viewportRef.current) {
        viewportRef.current.scrollTop = 0;
      } else if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [effectiveMode, count, page, visiblePageIndices.length, persistPage, immersive]
  );

  // Keyboard navigation in single/double mode (respecting RTL vs LTR)
  useEffect(() => {
    if (effectiveMode === 'vertical') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.defaultPrevented || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
        (e.target as HTMLElement | null)?.closest?.('[role="dialog"], [role="listbox"], .reading-room-toolbar')) return;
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

  useEffect(() => {
    const reveal = (event: KeyboardEvent) => {
      if (event.key === 'Tab' || event.key === 'Escape') setChromeVisible(true);
    };
    const revealAtTop = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.clientY <= 48) setChromeVisible(true);
    };
    window.addEventListener('keydown', reveal);
    window.addEventListener('pointermove', revealAtTop, { passive: true });
    return () => {
      window.removeEventListener('keydown', reveal);
      window.removeEventListener('pointermove', revealAtTop);
    };
  }, []);

  // Window scroll tracking for natural vertical portrait flow (RAF-throttled)
  useEffect(() => {
    if (immersive || effectiveMode !== 'vertical') return;
    let rafId = 0;
    const updateOnScroll = () => {
      rafId = 0;
      const y = window.scrollY;
      const delta = y - lastScrollTopRef.current;
      lastScrollTopRef.current = y;
      if (delta > 2) scrollDirectionRef.current = 1;
      else if (delta < -2) scrollDirectionRef.current = -1;

      if (prefs.autoHideChrome) {
        if (delta > 16 && y > 140) setChromeVisible(false);
        else if (delta < -12 || y <= 40) setChromeVisible(true);
      }
      const line = 120;
      let visibleIdx = 0;
      for (let i = 0; i < count; i++) {
        const el = pageRefs.current[i];
        if (!el) continue;
        if (el.getBoundingClientRect().top <= line) visibleIdx = i;
        else break;
      }
      const last = pageRefs.current[count - 1];
      if (last && last.getBoundingClientRect().bottom <= window.innerHeight + 1) visibleIdx = count - 1;
      if (visibleIdx + 1 !== page) persistPage(visibleIdx + 1);
    };
    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateOnScroll);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [immersive, effectiveMode, prefs.autoHideChrome, count, page, persistPage]);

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
      if (immersive && viewportRef.current) {
        const box = viewportRef.current;
        if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) return;
        box.scrollTop += pxPerFrame;
      } else {
        if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) return;
        window.scrollBy(0, pxPerFrame);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [effectiveMode, prefs.autoScroll, immersive]);

  const handleImageLoad = useCallback((idx: number, imgEl: HTMLImageElement) => {
    clearTimeout(loadTimersRef.current[idx]);
    delete loadTimersRef.current[idx];
    const hasDims = imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0;
    if (!hasDims) {
      // Treat 0x0 images (empty/corrupted payloads) as load errors so Retry recovery can run
      return false;
    }
    const cur = entriesRef.current[idx];
    if (cur?.status === 'loaded' && cur.aspectRatio) return true;
    if (cur?.src) {
      const durationMs = Date.now() - cur.startedAt;
      if (idx === 0) {
        setPerfTiming('firstImageLoadMs', durationMs);
      }
      setPerfTiming('networkResponseMs', durationMs);
      reportAtHomeDelivery({
        url: cur.src,
        success: true,
        durationMs,
      });
    }
    const isLandscape = imgEl.naturalWidth > imgEl.naturalHeight * 1.15;
    const aspectRatio = imgEl.naturalWidth / imgEl.naturalHeight;

    setEntries((prev) => {
      if (prev[idx]?.status === 'loaded' && prev[idx]?.aspectRatio === aspectRatio) {
        return prev;
      }
      return {
        ...prev,
        [idx]: {
          status: 'loaded',
          attempt: prev[idx]?.attempt ?? 1,
          src: prev[idx]?.src ?? imgEl.src,
          errorReason: null,
          startedAt: prev[idx]?.startedAt ?? Date.now(),
          isLandscape,
          aspectRatio,
        },
      };
    });
    return true;
  }, []);

  const handleImageError = useCallback(
    (idx: number, reasonOverride?: string) => {
      clearTimeout(loadTimersRef.current[idx]);
      delete loadTimersRef.current[idx];
      const cur = entriesRef.current[idx];
      if (!cur?.src || cur.status === 'loaded' || cur.status === 'failed') return;
      const attempt = cur?.attempt ?? 1;
      if (cur?.src) {
        reportAtHomeDelivery({
          url: cur.src,
          success: false,
          durationMs: Date.now() - cur.startedAt,
        });
      }

      const { primary, fallback } = getUrlsForPage(idx);
      const sourceId = chapterRef.current.sourceId;
      const proxyPrimary = buildProxyPageUrl(primary, sourceId);
      const proxyFallback = fallback ? buildProxyPageUrl(fallback, sourceId) : null;

      // Stage 1: One fast retry for transient network hiccups (with retry nonce on same-origin proxy URLs)
      const retries = transientRetriesRef.current[idx] ?? 0;
      if (attempt === 1 && retries < 1) {
        transientRetriesRef.current[idx] = retries + 1;
        const bookmark = chapterRef.current.bookmark;
        const retrySrc = withSameOriginRetryNonce(cur.src, Date.now());
        recordPerfMetric('retryCount', 1);
        setEntries(prev => ({ ...prev, [idx]: { ...prev[idx], status: 'retrying', src: null,
          errorReason: 'Retrying page…', startedAt: Date.now() } }));
        clearTimeout(retryTimersRef.current[idx]);
        retryTimersRef.current[idx] = setTimeout(() => {
          if (chapterRef.current.bookmark !== bookmark) return;
          setEntries(prev => ({ ...prev, [idx]: { ...prev[idx], status: 'retrying', src: retrySrc,
            errorReason: null, startedAt: Date.now() } }));
        }, 650);
        return;
      }

      // Stage 2: Try secondary mirror / alternate quality URL (aligned to exact page index)
      if (attempt === 1 && fallback && unwrapProxyPageUrl(fallback) !== unwrapProxyPageUrl(cur.src)) {
        const bookmark = chapterRef.current.bookmark;
        recordPerfMetric('retryCount', 1);
        setEntries((prev) => ({
          ...prev,
          [idx]: {
            status: 'retrying',
            attempt: 2,
            src: null,
            errorReason: reasonOverride || 'Trying alternate mirror…',
            startedAt: Date.now(),
          },
        }));
        clearTimeout(retryTimersRef.current[idx]);
        retryTimersRef.current[idx] = setTimeout(() => {
          if (chapterRef.current.bookmark !== bookmark) return;
          setEntries((prev) => ({
            ...prev,
            [idx]: {
              status: 'retrying',
              attempt: 2,
              src: fallback,
              errorReason: 'Loading from alternate mirror…',
              startedAt: Date.now(),
            },
          }));
        }, 450);
        return;
      }

      // Stage 3: Force-refresh chapter manifest (e.g. rotated MangaKatana tokens or expired MangaDex@Home nodes)
      if (attempt <= 2 && chapterRef.current.refreshPages) {
        const bookmark = chapterRef.current.bookmark;
        recordPerfMetric('retryCount', 1);
        setEntries((prev) => ({
          ...prev,
          [idx]: {
            status: 'retrying',
            attempt: 3,
            src: null,
            errorReason: reasonOverride || 'Refreshing chapter source…',
            startedAt: Date.now(),
          },
        }));
        clearTimeout(retryTimersRef.current[idx]);
        retryTimersRef.current[idx] = setTimeout(() => {
          void chapterRef.current.refreshPages?.(true).catch(() => null).then((fresh) => {
            if (chapterRef.current.bookmark !== bookmark) return;
            let resolvedFreshRaw: string | null = null;
            if (fresh?.pages?.length && sameChapterPages(chapterRef.current.urls, fresh.pages)) {
              onUpdateUrls(fresh.pages, fresh.dataSaverPages, fresh.expiresAt);
              resolvedFreshRaw =
                prefs.quality === 'data-saver' && fresh.dataSaverPages?.[idx]
                  ? fresh.dataSaverPages[idx]
                  : (fresh.pages[idx] ?? null);
            }
            if (resolvedFreshRaw) {
              const wrappedFresh = providerRequiresRefererProxy(sourceId)
                ? (buildProxyPageUrl(resolvedFreshRaw, sourceId, Date.now()) ?? resolvedFreshRaw)
                : resolvedFreshRaw;
              if (wrappedFresh !== cur.src) {
                setEntries((prev) => ({
                  ...prev,
                  [idx]: {
                    status: 'retrying',
                    attempt: 3,
                    src: wrappedFresh,
                    errorReason: 'Loading from refreshed source…',
                    startedAt: Date.now(),
                  },
                }));
                return;
              }
            }
            const nextProxy = buildProxyPageUrl(resolvedFreshRaw ?? primary, sourceId, Date.now());
            if (nextProxy && !isProxiedPageUrl(cur.src)) {
              setEntries((prev) => ({
                ...prev,
                [idx]: {
                  status: 'retrying',
                  attempt: 4,
                  src: nextProxy,
                  errorReason: 'Loading via proxy fallback…',
                  startedAt: Date.now(),
                },
              }));
              return;
            }
            recordPerfMetric('failedCount', 1);
            setEntries((prev) => ({
              ...prev,
              [idx]: {
                status: 'failed',
                attempt: 4,
                src: resolvedFreshRaw
                  ? (providerRequiresRefererProxy(sourceId)
                      ? (buildProxyPageUrl(resolvedFreshRaw, sourceId) ?? resolvedFreshRaw)
                      : resolvedFreshRaw)
                  : primary,
                errorReason: reasonOverride || 'Page image could not be retrieved from the source',
                startedAt: Date.now(),
              },
            }));
          });
        }, 650);
        return;
      }

      // Stage 4: Server proxy fallback for external images blocked by Referer/CORS/node issues
      if (attempt <= 3 && proxyPrimary && !isProxiedPageUrl(cur.src)) {
        const bookmark = chapterRef.current.bookmark;
        const freshProxy = buildProxyPageUrl(primary, sourceId, Date.now()) ?? proxyPrimary;
        recordPerfMetric('retryCount', 1);
        setEntries((prev) => ({
          ...prev,
          [idx]: {
            status: 'retrying',
            attempt: 4,
            src: null,
            errorReason: 'Loading via proxy fallback…',
            startedAt: Date.now(),
          },
        }));
        clearTimeout(retryTimersRef.current[idx]);
        retryTimersRef.current[idx] = setTimeout(() => {
          if (chapterRef.current.bookmark !== bookmark) return;
          setEntries((prev) => ({
            ...prev,
            [idx]: {
              status: 'retrying',
              attempt: 4,
              src: freshProxy,
              errorReason: 'Loading via proxy fallback…',
              startedAt: Date.now(),
            },
          }));
        }, 400);
        return;
      }

      // Stage 5: If primary proxy failed and a distinct mirror exists, try mirror via proxy once
      if (attempt === 4 && proxyFallback && unwrapProxyPageUrl(proxyFallback) !== unwrapProxyPageUrl(cur.src)) {
        const bookmark = chapterRef.current.bookmark;
        const freshMirrorProxy = buildProxyPageUrl(fallback, sourceId, Date.now()) ?? proxyFallback;
        recordPerfMetric('retryCount', 1);
        setEntries((prev) => ({
          ...prev,
          [idx]: {
            status: 'retrying',
            attempt: 5,
            src: null,
            errorReason: 'Trying alternate mirror via proxy…',
            startedAt: Date.now(),
          },
        }));
        clearTimeout(retryTimersRef.current[idx]);
        retryTimersRef.current[idx] = setTimeout(() => {
          if (chapterRef.current.bookmark !== bookmark) return;
          setEntries((prev) => ({
            ...prev,
            [idx]: {
              status: 'retrying',
              attempt: 5,
              src: freshMirrorProxy,
              errorReason: 'Trying alternate mirror via proxy…',
              startedAt: Date.now(),
            },
          }));
        }, 400);
        return;
      }

      recordPerfMetric('failedCount', 1);
      setEntries((prev) => ({
        ...prev,
        [idx]: {
          status: 'failed',
          attempt,
          src: primary,
          errorReason:
            reasonOverride ||
            (isProxiedPageUrl(cur.src)
              ? 'Page image could not be retrieved from the source'
              : 'Image unavailable from source node'),
          startedAt: Date.now(),
        },
      }));
    },
    [getUrlsForPage, onUpdateUrls, prefs.quality]
  );

  // Bounded per-image request timeout so a single stalled image never blocks subsequent pages
  useEffect(() => {
    for (let i = 0; i < count; i++) {
      const entry = entries[i];
      const isLoadingWithSrc =
        (entry?.status === 'loading' || entry?.status === 'retrying') && Boolean(entry.src);
      if (isLoadingWithSrc && !loadTimersRef.current[i]) {
        loadTimersRef.current[i] = setTimeout(() => {
          delete loadTimersRef.current[i];
          handleImageError(i, 'Image request timed out');
        }, READER_IMAGE_TIMEOUT_MS);
      } else if (!isLoadingWithSrc && loadTimersRef.current[i]) {
        clearTimeout(loadTimersRef.current[i]);
        delete loadTimersRef.current[i];
      }
    }
  }, [count, entries, handleImageError]);

  const retrySinglePage = useCallback(
    async (idx: number) => {
      const bookmark = chapterRef.current.bookmark;
      const sourceId = chapterRef.current.sourceId;
      const prevFailedUrl = entriesRef.current[idx]?.src ?? getUrlsForPage(idx).primary;
      const nonce = Date.now();
      transientRetriesRef.current[idx] = 0;
      clearTimeout(retryTimersRef.current[idx]);
      delete retryTimersRef.current[idx];
      clearTimeout(loadTimersRef.current[idx]);
      delete loadTimersRef.current[idx];
      if (prevFailedUrl) sharedReaderImageCache.invalidateUrl(prevFailedUrl);

      setEntries((prev) => ({
        ...prev,
        [idx]: {
          status: 'retrying',
          attempt: 1,
          src: null,
          errorReason: 'Refreshing image…',
          startedAt: nonce,
        },
      }));

      if (chapterRef.current.refreshPages) {
        const fresh = await chapterRef.current.refreshPages(true).catch(() => null);
        if (chapterRef.current.bookmark !== bookmark) return;
        if (fresh?.pages?.length && sameChapterPages(chapterRef.current.urls, fresh.pages)) {
          onUpdateUrls(fresh.pages, fresh.dataSaverPages, fresh.expiresAt);
          const freshRaw =
            prefs.quality === 'data-saver' && fresh.dataSaverPages?.[idx]
              ? fresh.dataSaverPages[idx]
              : fresh.pages[idx];
          if (freshRaw) {
            sharedReaderImageCache.invalidateUrl(freshRaw);
            const mustProxy =
              providerRequiresRefererProxy(sourceId) ||
              unwrapProxyPageUrl(freshRaw) === unwrapProxyPageUrl(prevFailedUrl);
            const proxiedFresh = buildProxyPageUrl(freshRaw, sourceId, nonce);
            const retrySrc =
              mustProxy && proxiedFresh ? proxiedFresh : withSameOriginRetryNonce(freshRaw, nonce);
            setEntries((prev) => ({
              ...prev,
              [idx]: {
                status: 'loading',
                attempt: mustProxy && !providerRequiresRefererProxy(sourceId) ? 4 : 1,
                src: retrySrc,
                errorReason: null,
                startedAt: Date.now(),
              },
            }));
            return;
          }
        }
      }

      const { primary } = getUrlsForPage(idx);
      const proxied = buildProxyPageUrl(primary, sourceId, nonce);
      const retrySrc =
        proxied &&
        (providerRequiresRefererProxy(sourceId) ||
          unwrapProxyPageUrl(primary) === unwrapProxyPageUrl(prevFailedUrl))
          ? proxied
          : primary
            ? withSameOriginRetryNonce(primary, nonce)
            : null;
      setEntries((prev) => ({
        ...prev,
        [idx]: {
          status: 'loading',
          attempt: retrySrc === proxied && !providerRequiresRefererProxy(sourceId) ? 4 : 1,
          src: retrySrc,
          errorReason: null,
          startedAt: Date.now(),
        },
      }));
    },
    [getUrlsForPage, onUpdateUrls, prefs.quality]
  );

  const failedIndices = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      if (entries[i]?.status === 'failed') out.push(i);
    }
    return out;
  }, [count, entries]);

  const finalPageStatus = count > 0 ? entries[count - 1]?.status ?? 'idle' : 'idle';
  const isChapterComplete =
    count > 0 && finalPageStatus === 'loaded' && failedIndices.length === 0;
  const isOnFinalPage =
    count > 0 &&
    (effectiveMode === 'vertical'
      ? page >= count
      : visiblePageIndices[visiblePageIndices.length - 1] === count - 1);

  // Persist chapter completion ONLY when final page loaded cleanly and no failed pages remain
  useEffect(() => {
    if (!isChapterComplete || !isOnFinalPage) return;
    try {
      localStorage.setItem(chapter.doneKey, '1');
    } catch {}
  }, [isChapterComplete, isOnFinalPage, chapter.doneKey]);

  const progressPct = count > 0 ? Math.min(100, Math.round((page / count) * 100)) : 0;

  // Next chapter prefetching at ~85% when visible images are loaded & network/prefs permit
  useEffect(() => {
    if (
      prefetchedNextRef.current ||
      progressPct < 85 ||
      !chapter.nextChapter?.prefetch ||
      !network.allowNextChapterPrefetch ||
      prefs.quality === 'data-saver'
    ) {
      return;
    }
    const currentIdx = Math.max(0, Math.min(count - 1, page - 1));
    if (entries[currentIdx]?.status !== 'loaded') return;
    prefetchedNextRef.current = true;
    chapter.nextChapter.prefetch();
  }, [progressPct, chapter.nextChapter, network.allowNextChapterPrefetch, prefs.quality, count, page, entries]);
  const showChrome = !prefs.autoHideChrome || chromeVisible || chromeFocused;
  useEffect(() => {
    onChromeVisibilityChange?.(showChrome);
  }, [showChrome, onChromeVisibilityChange]);

  const orderedSpreadIndices =
    effectiveMode === 'double' && visiblePageIndices.length === 2 && effectiveDirection === 'rtl'
      ? [visiblePageIndices[1], visiblePageIndices[0]]
      : visiblePageIndices;

  const progressLabel = useMemo(() => {
    if (count === 0) return '0 of 0';
    if (effectiveMode === 'double' && visiblePageIndices.length === 2) {
      const a = visiblePageIndices[0] + 1;
      const b = visiblePageIndices[1] + 1;
      if (b === count) {
        return finalPageStatus === 'loaded'
          ? `Pages ${a}–${b} of ${count} · Final page`
          : `Pages ${a}–${b} of ${count}`;
      }
      return `Pages ${a}–${b} of ${count}`;
    }
    if (isOnFinalPage) {
      if (finalPageStatus === 'loaded') return `Page ${count} of ${count} · Final page`;
      if (finalPageStatus === 'failed') return `Page ${count} of ${count} · Final page unavailable`;
      return `Page ${count} of ${count} · Loading final page…`;
    }
    return `Page ${page} of ${count}`;
  }, [count, effectiveMode, visiblePageIndices, isOnFinalPage, finalPageStatus, page]);

  const renderPageSlot = (idx: number) => {
    const entry = entries[idx];
    const status = entry?.status ?? 'idle';
    const isFinal = idx === count - 1;
    const slotKey = `${chapter.doneKey}::${prefs.quality}::${idx}`;

    if (status === 'failed') {
      return (
        <div
          key={slotKey}
          ref={(el) => {
            pageRefs.current[idx] = el;
          }}
          data-page-index={idx}
          style={effectiveMode === 'vertical' ? { aspectRatio: String(entry?.aspectRatio || (mediaType === 'manhwa' ? 0.75 : 2 / 3)) } : undefined}
          className="flex flex-wrap content-center items-center justify-between gap-3 border-y border-border bg-surface px-4 py-3 text-xs text-ink"
        >
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium text-ink">
              {isFinal ? `Final page (${idx + 1}) unavailable` : `Page ${idx + 1} unavailable`}
            </p>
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
                onClick={() => chapter.switchProvider?.load(idx + 1)}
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
    const isHighPriority = idx === page - 1 || idx === page || idx === 0;
    const showSpinner =
      status === 'loading' || status === 'retrying' || Math.abs(idx - (page - 1)) <= 2;

    return (
      <div
        key={slotKey}
        ref={(el) => {
          pageRefs.current[idx] = el;
        }}
        data-page-index={idx}
        style={effectiveMode === 'vertical' && status !== 'loaded'
          ? { aspectRatio: String(entry?.aspectRatio || (mediaType === 'manhwa' ? 0.75 : 2 / 3)) }
          : undefined}
        className="relative flex w-full min-w-0 flex-col items-center"
      >
        {activeSrc ? (
          <>
            {status !== 'loaded' && (
              <div role="status" aria-label={`Loading page ${idx + 1}`}
                className="pk-shimmer pointer-events-none absolute inset-0 bg-elevated" />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={(imgEl) => {
                if (imgEl && imgEl.complete && imgEl.naturalWidth > 0 && status !== 'loaded') {
                  handleImageLoad(idx, imgEl);
                }
              }}
              src={activeSrc}
              alt={'Page ' + (idx + 1)}
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              fetchPriority={isHighPriority ? 'high' : 'auto'}
              onLoad={(e) => {
                if (entriesRef.current[idx]?.src === e.currentTarget.getAttribute('src')) {
                  const ok = handleImageLoad(idx, e.currentTarget);
                  if (!ok) handleImageError(idx, 'Image response was empty or invalid');
                }
              }}
              onError={(e) => {
                if (entriesRef.current[idx]?.src === e.currentTarget.getAttribute('src')) handleImageError(idx);
              }}
              className={`block select-none ${status !== 'loaded' ? 'opacity-0' : ''} ${effectiveMode !== 'vertical' && prefs.fit === 'screen'
                ? 'h-auto max-h-[75dvh] w-auto max-w-full object-contain' : 'h-auto w-full'}`}
            />
            {status === 'retrying' && (
              <div className="flex items-center justify-center gap-2 bg-surface px-4 py-2 text-[11px] text-muted">
                <RefreshCw size={12} className="animate-spin text-accent" aria-hidden="true" />
                <span>
                  Page {idx + 1}: {entry?.errorReason || 'Retrying…'}
                </span>
              </div>
            )}
          </>
        ) : (
          <div
            aria-label={
              status === 'retrying'
                ? `Retrying page ${idx + 1}`
                : isFinal
                  ? `Loading final page`
                  : `Loading page ${idx + 1}`
            }
            className={`flex w-full flex-col items-center justify-center gap-2 bg-surface/40 px-4 py-8 text-[11px] text-muted ${effectiveMode === 'vertical' ? 'absolute inset-0 pk-shimmer' : 'min-h-[12rem]'}`}
          >
            {showSpinner && (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-accent" />
            )}
            <span>
              {status === 'retrying'
                ? `Page ${idx + 1} · ${entry?.errorReason || 'Retrying…'}`
                : isFinal
                  ? `Loading final page (${idx + 1} of ${count})…`
                  : `Page ${idx + 1}`}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderChapterEnding = () => {
    // 1. Final page still loading: never show "End of Chapter" prematurely
    if (finalPageStatus !== 'loaded' && finalPageStatus !== 'failed') {
      return (
        <div
          role="status"
          className="mx-auto my-6 max-w-md py-4 text-center text-xs text-muted"
        >
          Loading final page ({count} of {count})…
        </div>
      );
    }

    // 2. Incomplete due to failed pages: show clear recovery state
    if (failedIndices.length > 0) {
      return (
        <div
          role="alert"
          className="mx-auto my-6 max-w-md space-y-3 border-t border-border px-4 py-6 text-center"
        >
          <p className="text-xs font-medium text-ink">
            Chapter incomplete — {failedIndices.length}{' '}
            {failedIndices.length === 1 ? 'page' : 'pages'} failed to load
          </p>
          <button
            type="button"
            onClick={() => {
              failedIndices.forEach((idx) => void retrySinglePage(idx));
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry failed pages</span>
          </button>
        </div>
      );
    }

    // 3. Complete Chapter Conclusion
    const endHeading = chapter.chapterNumber
      ? `End of Chapter ${chapter.chapterNumber}`
      : 'End of Chapter';
    const nextHeading = chapter.nextChapter
      ? chapter.nextChapter.chapterNumber
        ? `Next Chapter ${chapter.nextChapter.chapterNumber}`
        : chapter.nextChapter.label
      : null;

    return (
      <footer
        aria-label="Chapter complete"
        onClick={(e) => e.stopPropagation()}
        className="mx-auto mt-6 mb-0 max-w-lg border-t border-border px-5 pt-6 pb-2 text-center sm:pb-4"
      >
        <p className="text-[11px] tabular-nums text-muted">
          {count} / {count} pages
        </p>
        <h3 className="mt-1 font-display text-lg font-semibold tracking-tight text-ink">
          {endHeading}
        </h3>
        {chapter.chapterTitle && (
          <p className="mt-0.5 text-xs text-muted">{chapter.chapterTitle}</p>
        )}

        <div className="mx-auto mt-5 flex w-full max-w-xs flex-col items-center gap-3">
          {chapter.nextChapter ? (
            <button
              type="button"
              onClick={() => chapter.nextChapter?.load()}
              className="inline-flex min-h-11 w-full flex-col items-center justify-center rounded-lg bg-accent px-5 py-2 text-accent-ink transition-colors duration-150 hover:bg-accent-hover"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <span>{nextHeading}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </span>
              {chapter.nextChapter.title && (
                <span className="mt-0.5 max-w-full truncate text-[11px] opacity-85">
                  {chapter.nextChapter.title}
                </span>
              )}
            </button>
          ) : seriesStatus === 'completed' && !chapter.hasMoreChapters ? (
            <div className="space-y-0.5 py-1">
              <p className="font-display text-sm font-medium text-ink">End of series.</p>
              <p className="text-[11px] text-muted">You have reached the final chapter.</p>
            </div>
          ) : (
            <div className="space-y-0.5 py-1">
              <p className="font-display text-sm font-medium text-ink">You&apos;re caught up.</p>
              <p className="text-[11px] text-muted">This is the latest available chapter.</p>
            </div>
          )}

          {(chapter.prevChapter || onOpenChapters) && (
            <div className="flex w-full items-center gap-3 text-xs">
              {chapter.prevChapter && (
                <button
                  type="button"
                  onClick={() => chapter.prevChapter?.load()}
                  className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 font-medium text-muted transition-colors hover:border-accent hover:text-ink"
                >
                  <ArrowLeft size={12} aria-hidden="true" />
                  <span className="truncate">Previous chapter</span>
                </button>
              )}
              {onOpenChapters && (
                <button
                  type="button"
                  onClick={onOpenChapters}
                  className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 font-medium text-muted transition-colors hover:border-accent hover:text-ink"
                >
                  <List size={12} aria-hidden="true" />
                  <span className="truncate">All chapters</span>
                </button>
              )}
            </div>
          )}

          {detailsUrl && (
            <Link
              href={detailsUrl}
              className="inline-flex min-h-8 items-center text-xs font-medium text-muted transition-colors hover:text-accent"
            >
              Back to story
            </Link>
          )}
        </div>
      </footer>
    );
  };

  return (
    <div
      data-reader-surface={prefs.background}
      className={
        immersive
          ? `reader-canvas min-h-0 flex-1 flex flex-col ${BG_CLASSES[prefs.background]} text-ink`
          : `reader-canvas relative ${BG_CLASSES[prefs.background]} text-ink`
      }
    >
      {/* Discreet 2.5px Amber Reading Progress Hairline */}
      {prefs.showProgress && <div className="h-[2px] w-full shrink-0 overflow-hidden bg-border" aria-hidden="true">
        <div
          className="h-full bg-accent transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>}

      {/* Main Reading Viewport */}
      <div
        ref={viewportRef}
        tabIndex={0}
        aria-label="Chapter pages"
        role="region"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('button, a, [role="button"]')) return;
          if (!showChrome) {
            setChromeVisible(true);
            return;
          }
          if (effectiveMode === 'vertical') {
            if (prefs.autoHideChrome) setChromeVisible((v) => !v);
            return;
          }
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
          if (!immersive || effectiveMode !== 'vertical') return;
          const box = event.currentTarget;
          const currentScrollTop = box.scrollTop;
          const delta = currentScrollTop - lastScrollTopRef.current;
          lastScrollTopRef.current = currentScrollTop;

          if (prefs.autoHideChrome) {
            if (delta > 16 && currentScrollTop > 120) setChromeVisible(false);
            else if (delta < -12 || currentScrollTop <= 40) setChromeVisible(true);
          }

          const line = box.getBoundingClientRect().top + 80;
          let visibleIdx = 0;
          for (let i = 0; i < count; i++) {
            const el = pageRefs.current[i];
            if (!el) continue;
            if (el.getBoundingClientRect().top <= line) visibleIdx = i;
            else break;
          }
          const last = pageRefs.current[count - 1];
          if (last && last.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom + 1) visibleIdx = count - 1;
          if (visibleIdx + 1 !== page) persistPage(visibleIdx + 1);
        }}
        className={`${
          immersive ? `min-h-0 flex-1 overflow-y-auto ${BG_CLASSES[prefs.background]}` : ''
        } focus:outline-none`}
      >
        <div className="relative">
          {effectiveMode === 'vertical' ? (
            <div
              className={`mx-auto flex w-full flex-col ${prefs.spacing === 'small' ? 'gap-2' : prefs.spacing === 'comfortable' ? 'gap-5' : 'gap-0'} ${getColumnWidthClass(prefs.width, mediaType)}`}
            >
              {visiblePageIndices.map((idx) => renderPageSlot(idx))}
            </div>
          ) : (
            <div
              className={`mx-auto w-full ${
                effectiveMode === 'double' && orderedSpreadIndices.length === 2
                  ? 'max-w-[1200px]'
                  : getColumnWidthClass(prefs.width, mediaType)
              }`}
            >
              <div
                className={
                  effectiveMode === 'double' && orderedSpreadIndices.length === 2
                    ? `grid w-full grid-cols-2 items-center ${prefs.spacing === 'small' ? 'gap-2' : prefs.spacing === 'comfortable' ? 'gap-5' : 'gap-0'}`
                    : 'w-full'
                }
              >
                {orderedSpreadIndices.map((idx) => renderPageSlot(idx))}
              </div>
            </div>
          )}

          {/* Floating page controls — stops at the bottom of the last page */}
          <div
            inert={!showChrome}
            onFocus={() => setChromeFocused(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setChromeFocused(false);
              }
            }}
            className={`pointer-events-none sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mt-3 flex justify-center px-3 transition-opacity duration-200 ${
              showChrome ? 'opacity-100' : 'invisible opacity-0'
            }`}
          >
            <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-xs text-ink shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
              <button
                type="button"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => stepPage(-1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-35"
              >
                <ChevronLeft size={15} aria-hidden="true" />
              </button>

              <span className="px-1.5 text-center text-xs font-medium tabular-nums text-ink">
                {progressLabel}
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
            </div>
          </div>
        </div>

        {/* Chapter Conclusion (strictly guarded on final page load) */}
        {(effectiveMode === 'vertical' || isOnFinalPage) && renderChapterEnding()}
      </div>
    </div>
  );
}

export function ChapterReader({
  initialChapter,
  story,
  storyId,
  title,
  alternative,
  alternativeTitles,
  mediaType,
  seriesStatus,
  originalLanguage,
  year,
  author,
  anilistId,
  malId,
  externalLinks = [],
  detailsUrl,
  onlineOnly = false,
  readingAdaptations = [],
}: {
  initialChapter?: string;
  story?: StoryItem;
  storyId: string;
  title?: string;
  alternative?: string;
  alternativeTitles?: string[];
  mediaType?: 'manga' | 'manhwa';
  seriesStatus?: StoryReleaseStatus;
  originalLanguage?: string | null;
  year?: number | null;
  author?: string | null;
  anilistId?: number | null;
  malId?: number | null;
  externalLinks?: StoryExternalLink[];
  detailsUrl?: string;
  onlineOnly?: boolean;
  readingAdaptations?: ReadingAdaptation[];
}) {
  const shelf = useOptionalShelf();
  const shelfRef = useRef(shelf);
  shelfRef.current = shelf;
  const [chapter, setChapter] = useState<Chapter>();
  usePlaybackTitle(playbackTitle(title || 'Reader', chapter?.chapterNumber ?? initialChapter ? 'chapter' : undefined,
    chapter?.chapterNumber ?? initialChapter));
  const [prefs, setPrefs] = useState<ReaderPrefs>(DEFAULT_READER_PREFS);
  useEffect(() => {
    setPrefs(loadReaderPrefs());
  }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openChaptersTick, setOpenChaptersTick] = useState(0);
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
    if (typeof document === 'undefined') return;
    if (chapter) {
      document.body.dataset.pokayoriReading = 'true';
    } else {
      delete document.body.dataset.pokayoriReading;
    }
    return () => {
      delete document.body.dataset.pokayoriReading;
    };
  }, [chapter]);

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

  // Sync active reading sessions onto My Shelf (in_progress) so Continue stays reliable even offline or under API rate limits.
  useEffect(() => {
    if (!chapter?.chapterId || !story || !shelf?.mounted) return;
    setAnimeRecoveryDismissed(story.id, false);
    const currentShelf = shelfRef.current;
    if (!currentShelf) return;
    const existing = currentShelf.getEntry(story.id);
    if (!existing || existing.status === 'plan_to' || existing.status === 'completed') {
      currentShelf.upsertFromStory(story, 'in_progress', { silent: true });
    }
    const parsedChapter = chapter.chapterNumber ? Math.floor(Number(chapter.chapterNumber)) : NaN;
    if (
      Number.isFinite(parsedChapter) &&
      parsedChapter > 0 &&
      (!existing ||
        (existing.status !== 'dropped' &&
          existing.status !== 'paused' &&
          parsedChapter > existing.progress))
    ) {
      currentShelf.setProgress(story.id, parsedChapter);
    }
    notifyProgressChanged(story.id);
  }, [chapter?.chapterId, chapter?.chapterNumber, story, shelf?.mounted]);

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
      const bookmark = 'pokayori:reader:' + storyId + ':' + hash;
      const chapterId = meta?.chapterId ?? identity;
      const page = (() => {
        try { return Number(localStorage.getItem(bookmark)) || 1; } catch { return 1; }
      })();
      if (typeof window !== 'undefined') {
        setAnimeRecoveryDismissed(storyId, false);
        saveReadingProgress(window.localStorage, storyId, {
          chapterId, chapterNumber: meta?.chapterNumber ?? null, page, pageCount: urls.length,
          source: meta?.sourceId ?? null, language: meta?.language ?? null, updatedAt: Date.now(),
        });
        notifyProgressChanged(storyId);
      }
      setChapter({
        storyId,
        chapterId,
        sourceId: meta?.sourceId,
        language: meta?.language,
        urls,
        dataSaverUrls: meta?.dataSaverUrls,
        expiresAt: meta?.expiresAt,
        scanlationGroup: meta?.scanlationGroup,
        scanlationGroupUrl: meta?.scanlationGroupUrl,
        providerLabel: meta?.providerLabel,
        attributionUrl: meta?.attributionUrl,
        chapterNumber: meta?.chapterNumber ?? null,
        chapterTitle: meta?.chapterTitle ?? null,
        initialPage: meta?.initialPage,
        hasMoreChapters: meta?.hasMoreChapters,
        resetToTop: meta?.resetToTop ?? false,
        prevChapter: meta?.prevChapter ?? null,
        alternateEdition: meta?.alternateEdition ?? null,
        switchProvider: meta?.switchProvider ?? null,
        refreshPages: meta?.refreshPages,
        bookmark,
        doneKey: 'pokayori:reader:done:' + storyId + ':' + hash,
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
        'Local chapter',
        null,
        { resetToTop: true }
      );
    },
    [open]
  );

  const handleDirectLinks = useCallback(
    (urls: string[]) => {
      open(urls, urls.join('\n'), 'Direct image chapter', null, { resetToTop: true });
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
        className="pk-touch-target inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-ink"
      >
        <SlidersHorizontal size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={immersive ? 'Exit fullscreen' : 'Immersive'}
        aria-pressed={immersive}
        onClick={() => setImmersive((v) => !v)}
        className="pk-touch-target inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-ink"
      >
        {immersive ? <Minimize size={15} aria-hidden="true" /> : <Maximize size={15} aria-hidden="true" />}
      </button>
    </div>
  );

  return (
    <section
      className={`reading-room min-w-0 w-full text-ink ${immersive
        ? 'fixed inset-0 z-[100] flex flex-col overflow-hidden bg-bg' : 'mx-auto space-y-5'}`}
    >
      {title ? (
        <OnlineChapters
          initialChapter={initialChapter}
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
          openChaptersTick={openChaptersTick}
          chromeHidden={Boolean(chapter) && !chromeVisible && !settingsOpen}
          readerActive
          toolbarRightSlot={toolbarRightSlot}
          open={open}
        />
      ) : (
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
                {error && (
                  <p role="alert" className="text-xs text-accent">
                    {error}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {chapter && (
        <ReadingCanvas
          key={chapter.bookmark}
          chapter={chapter}
          prefs={prefs}
          mediaType={mediaType}
          seriesStatus={seriesStatus}
          immersive={immersive}
          detailsUrl={detailsUrl}
          onChromeVisibilityChange={setChromeVisible}
          onOpenChapters={title ? () => setOpenChaptersTick((t) => t + 1) : undefined}
          onUpdateUrls={(nextUrls, dataSaverUrls, expiresAt) =>
            setChapter((prev) =>
              prev ? { ...prev, urls: nextUrls, dataSaverUrls, expiresAt } : prev
            )
          }
        />
      )}

      {chapter && !immersive && <ReadingContinuation entries={readingAdaptations} chapter={chapter.chapterNumber} />}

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
