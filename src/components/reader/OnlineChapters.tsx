'use client';

import Link from 'next/link';
import {
  ArrowDownUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  LocateFixed,
  RotateCw,
  Search,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDeduplicatedRefresher } from '@/lib/manga/imageQueue';
import {
  buildImageCacheKey,
  setPerfTiming,
  sharedChapterPrefetchCache,
  sharedReaderImageCache,
} from '@/lib/manga/imageCache';
import type { ExternalLink as StoryExternalLink } from '@/types/story';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';
import { ReaderModal } from './ReaderModal';

export type ChapterAlternativeItem = {
  id: string;
  scanlationGroup: string | null;
  scanlationGroupUrl: string | null;
  pageCount: number;
  externalUrl: string | null;
  label: string;
};

export type OnlineChapterItem = {
  id: string;
  label: string;
  chapter?: string | null;
  volume?: string | null;
  title?: string | null;
  scanlationGroup?: string | null;
  scanlationGroupUrl?: string | null;
  pageCount?: number;
  externalUrl?: string | null;
  alternatives?: ChapterAlternativeItem[];
};

export interface ChapterNavAction {
  label: string;
  chapterNumber?: string | null;
  title?: string | null;
  load: () => void;
  prefetch?: () => void;
}

export interface ChapterOpenMetadata {
  chapterNumber?: string | null;
  chapterTitle?: string | null;
  dataSaverUrls?: string[];
  expiresAt?: number;
  scanlationGroup?: string | null;
  scanlationGroupUrl?: string | null;
  providerLabel?: string;
  attributionUrl?: string;
  hasMoreChapters?: boolean;
  resetToTop?: boolean;
  prevChapter?: ChapterNavAction | null;
  alternateEdition?: ChapterNavAction | null;
  switchProvider?: ChapterNavAction | null;
  refreshPages?: () => Promise<{
    pages: string[];
    dataSaverPages?: string[];
    expiresAt?: number;
  } | null>;
}

function hostLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'official platform';
  }
}

function bookmarkHash(identity: string): number {
  let hash = 0;
  for (const char of identity) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
  return hash;
}

function getSavedPageForChapter(storyId: string, chapterId: string): number {
  try {
    const raw = Number(localStorage.getItem(`pokayori:reader:${storyId}:${bookmarkHash(chapterId)}`));
    return Number.isInteger(raw) && raw > 0 ? raw : 0;
  } catch {
    return 0;
  }
}

function isChapterCompletedSaved(storyId: string, chapterId: string): boolean {
  try {
    return localStorage.getItem(`pokayori:reader:done:${storyId}:${bookmarkHash(chapterId)}`) === '1';
  } catch {
    return false;
  }
}

export function OnlineChapters({
  title,
  alternative,
  alternativeTitles,
  mediaType,
  originalLanguage,
  year,
  author,
  anilistId,
  malId,
  storyId,
  externalLinks = [],
  detailsUrl,
  onOpenLocalOptions,
  openChaptersTick = 0,
  chromeHidden = false,
  toolbarRightSlot,
  open,
}: {
  title: string;
  alternative?: string;
  alternativeTitles?: string[];
  mediaType?: 'manga' | 'manhwa';
  originalLanguage?: string | null;
  year?: number | null;
  author?: string | null;
  anilistId?: number | null;
  malId?: number | null;
  storyId: string;
  externalLinks?: StoryExternalLink[];
  detailsUrl?: string;
  onOpenLocalOptions?: () => void;
  openChaptersTick?: number;
  chromeHidden?: boolean;
  toolbarRightSlot?: React.ReactNode;
  open: (
    pages: string[],
    id: string,
    label?: string,
    nextChapter?: ChapterNavAction | null,
    meta?: ChapterOpenMetadata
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
  const [list, setList] = useState<OnlineChapterItem[]>([]);
  const listRef = useRef<OnlineChapterItem[]>([]);
  listRef.current = list;
  const [totalChapters, setTotalChapters] = useState<number>(0);
  const [providerId, setProviderId] = useState<string>(() => {
    try {
      return localStorage.getItem(key + ':provider') || 'mangakatana';
    } catch {
      return 'mangakatana';
    }
  });
  const [availableProviders, setAvailableProviders] = useState<
    { id: string; displayName: string; sourceName: string; attributionUrl: string }[]
  >([]);
  const targetChapterNumberRef = useRef<string | null>(null);
  const availableProvidersRef = useRef<
    { id: string; displayName: string; sourceName: string; attributionUrl: string }[]
  >([]);
  availableProvidersRef.current = availableProviders;
  const [providerInfo, setProviderInfo] = useState<{
    displayName: string;
    sourceName: string;
    attributionUrl: string;
  }>({
    displayName: 'Kagura',
    sourceName: 'MangaKatana',
    attributionUrl: 'https://mangakatana.com',
  });
  const [more, setMore] = useState(false);
  const moreRef = useRef(false);
  moreRef.current = more;
  const [index, setIndex] = useState(0);
  const [activeReading, setActiveReading] = useState<{
    id: string;
    item: OnlineChapterItem;
    list: OnlineChapterItem[];
    index: number;
    offset: number;
  } | null>(null);
  const activeReadingRef = useRef(activeReading);
  activeReadingRef.current = activeReading;
  const loadedSeriesProviderRef = useRef<string | null>(null);
  const pendingScrollToCurrentRef = useRef(false);
  useEffect(() => () => readAbortRef.current?.abort(), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [sortDesc, setSortDesc] = useState(false);
  const [filter, setFilter] = useState('');
  const [status, setStatus] = useState('Finding English chapters…');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingTarget, setLoadingTarget] = useState<{
    chapter: string | null;
    title: string | null;
    label: string;
  } | null>(null);
  const [unavailableEmpty, setUnavailableEmpty] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const readAbortRef = useRef<AbortController | null>(null);
  const catalogReqIdRef = useRef(0);
  const chapterReqIdRef = useRef(0);
  const activeRowRef = useRef<HTMLButtonElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const altKey = (alternativeTitles ?? []).slice(0, 4).join('|');

  useEffect(() => {
    if (openChaptersTick > 0) {
      setModalOpen(true);
    }
  }, [openChaptersTick]);

  // Auto-scroll chapter list to the currently active chapter when modal opens
  useEffect(() => {
    if (!modalOpen) return;
    const raf = requestAnimationFrame(() => {
      activeRowRef.current?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(raf);
  }, [modalOpen]);

  const safeExternalLinks = useMemo(
    () =>
      externalLinks
        .map((link) => {
          const safe = sanitizeExternalUrl(link.url);
          return safe ? { ...link, url: safe } : null;
        })
        .filter((l): l is NonNullable<typeof l> => l !== null),
    [externalLinks]
  );

  const fetchFreshPages = useCallback(
    async (
      chapterId: string,
      activeProviderId: string,
      signal?: AbortSignal,
      options?: { bypassCache?: boolean }
    ) => {
      if (!options?.bypassCache) {
        const cached = sharedChapterPrefetchCache.get(activeProviderId, chapterId);
        if (cached) {
          setPerfTiming('manifestResolutionMs', 0);
          return {
            pages: cached.pages,
            dataSaverPages: cached.dataSaverPages,
            expiresAt: cached.expiresAt,
          };
        }
        const inFlight = sharedChapterPrefetchCache.getInFlight(activeProviderId, chapterId);
        if (inFlight) {
          const waited = await inFlight;
          if (waited) {
            return {
              pages: waited.pages,
              dataSaverPages: waited.dataSaverPages,
              expiresAt: waited.expiresAt,
            };
          }
        }
      }

      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      const qs = new URLSearchParams({ chapter: chapterId });
      if (activeProviderId !== 'mangakatana') qs.set('provider', activeProviderId);
      const response = await fetch('/api/chapters?' + qs.toString(), {
        signal,
      });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.pages) || !data.pages.length) {
        throw new Error(data?.error || 'Could not load this chapter.');
      }
      if (typeof performance !== 'undefined') {
        setPerfTiming('manifestResolutionMs', performance.now() - t0);
      }
      const result = {
        pages: data.pages as string[],
        dataSaverPages: Array.isArray(data.dataSaverPages)
          ? (data.dataSaverPages as string[])
          : undefined,
        expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : undefined,
      };
      sharedChapterPrefetchCache.set(activeProviderId, chapterId, {
        ...result,
        fetchedAt: Date.now(),
      });
      return result;
    },
    []
  );

  const readChapterAt = useCallback(
    async (
      targetList: OnlineChapterItem[],
      i: number,
      activeProvider: { displayName: string; sourceName: string; attributionUrl: string },
      options?: {
        chapterIdOverride?: string;
        groupOverride?: string | null;
        explicitNavigation?: boolean;
        hasMore?: boolean;
        batchOffset?: number;
      }
    ) => {
      const item = targetList[i];
      if (!item) return;

      const explicit = options?.explicitNavigation ?? true;

      if (item.externalUrl && !options?.chapterIdOverride) {
        setIndex(i);
        setModalOpen(false);
        setStatus('');
        setLoadError(null);
        setLoadingTarget(null);
        return;
      }

      readAbortRef.current?.abort();
      const controller = new AbortController();
      readAbortRef.current = controller;
      const reqId = ++chapterReqIdRef.current;

      // Immediately acknowledge navigation & reset scroll to top on explicit chapter changes
      if (explicit && typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }

      setBusy(true);
      setIndex(i);
      setModalOpen(false);
      setLoadError(null);
      setStatus('');
      setLoadingTarget({
        chapter: item.chapter ?? null,
        title: item.title ?? null,
        label: item.label,
      });

      try {
        const activeChapterId = options?.chapterIdOverride ?? item.id;
        const resolved = await fetchFreshPages(activeChapterId, providerId, controller.signal);
        if (controller.signal.aborted || reqId !== chapterReqIdRef.current) return;

        let nextIdx = i + 1;
        while (nextIdx < targetList.length && targetList[nextIdx]?.externalUrl) {
          nextIdx += 1;
        }
        const nextItem = nextIdx < targetList.length ? targetList[nextIdx] : null;

        let prevIdx = i - 1;
        while (prevIdx >= 0 && targetList[prevIdx]?.externalUrl) {
          prevIdx -= 1;
        }
        const prevItem = prevIdx >= 0 ? targetList[prevIdx] : null;

        const nativeAlt = item.alternatives?.find(
          (alt) => !alt.externalUrl && alt.id !== activeChapterId
        );
        const altIdx =
          !nativeAlt && item.chapter
            ? targetList.findIndex(
                (other, idx) => idx !== i && !other.externalUrl && other.chapter === item.chapter
              )
            : -1;
        const altItem = altIdx >= 0 ? targetList[altIdx] : null;

        const nextProviderCandidate = availableProvidersRef.current.find(
          (p) => p.id !== providerId
        );

        const activeGroup =
          options?.groupOverride !== undefined ? options.groupOverride : item.scanlationGroup;

        const deduplicatedRefresh = createDeduplicatedRefresher(
          () =>
            fetchFreshPages(activeChapterId, providerId, undefined, { bypassCache: true }).catch(
              () => null
            ),
          4000
        );

        openRef.current(
          resolved.pages,
          activeChapterId,
          item.label,
          nextItem
            ? {
                label: nextItem.label,
                chapterNumber: nextItem.chapter ?? null,
                title: nextItem.title ?? null,
                load: () =>
                  void readChapterAt(targetList, nextIdx, activeProvider, {
                    explicitNavigation: true,
                    hasMore: options?.hasMore,
                  }),
                prefetch: () => {
                  if (nextItem.externalUrl) return;
                  if (
                    sharedChapterPrefetchCache.get(providerId, nextItem.id) ||
                    sharedChapterPrefetchCache.getInFlight(providerId, nextItem.id)
                  ) {
                    return;
                  }
                  const p = fetchFreshPages(nextItem.id, providerId)
                    .then((prefetched) => {
                      const manifest = { ...prefetched, fetchedAt: Date.now() };
                      // Preload only the first 2 pages at low priority
                      const firstPages = prefetched.pages.slice(0, 2);
                      firstPages.forEach((url, pIdx) => {
                        void sharedReaderImageCache.preload({
                          key: buildImageCacheKey({
                            provider: activeProvider.displayName,
                            series: storyId,
                            chapter: nextItem.id,
                            edition: nextItem.scanlationGroup || 'default',
                            page: pIdx,
                            quality: 'original',
                          }),
                          url,
                          expiresAt: prefetched.expiresAt,
                          priority: 'low',
                          decode: true,
                        });
                      });
                      return manifest;
                    })
                    .catch(() => null);
                  sharedChapterPrefetchCache.setInFlight(providerId, nextItem.id, p);
                },
              }
            : null,
          {
            chapterNumber: item.chapter ?? null,
            chapterTitle: item.title ?? null,
            dataSaverUrls: resolved.dataSaverPages,
            expiresAt: resolved.expiresAt,
            scanlationGroup: activeGroup,
            scanlationGroupUrl: options?.chapterIdOverride ? null : item.scanlationGroupUrl,
            providerLabel: activeProvider.displayName,
            attributionUrl: activeProvider.attributionUrl,
            hasMoreChapters: options?.hasMore ?? moreRef.current,
            resetToTop: explicit,
            prevChapter: prevItem
              ? {
                  label: prevItem.label,
                  chapterNumber: prevItem.chapter ?? null,
                  title: prevItem.title ?? null,
                  load: () =>
                    void readChapterAt(targetList, prevIdx, activeProvider, {
                      explicitNavigation: true,
                      hasMore: options?.hasMore,
                    }),
                }
              : null,
            alternateEdition: nativeAlt
              ? {
                  label: nativeAlt.scanlationGroup
                    ? `Try ${nativeAlt.scanlationGroup} edition`
                    : 'Try alternate edition',
                  load: () =>
                    void readChapterAt(targetList, i, activeProvider, {
                      chapterIdOverride: nativeAlt.id,
                      groupOverride: nativeAlt.scanlationGroup,
                      explicitNavigation: true,
                      hasMore: options?.hasMore,
                    }),
                }
              : altItem
                ? {
                    label: altItem.scanlationGroup
                      ? `Try ${altItem.scanlationGroup} edition`
                      : 'Try alternate edition',
                    load: () =>
                      void readChapterAt(targetList, altIdx, activeProvider, {
                        explicitNavigation: true,
                        hasMore: options?.hasMore,
                      }),
                  }
                : null,
            switchProvider: nextProviderCandidate
              ? {
                  label: `Switch to ${nextProviderCandidate.displayName}`,
                  load: () => {
                    targetChapterNumberRef.current = item.chapter ?? null;
                    setOffset(0);
                    setProviderId(nextProviderCandidate.id);
                    try {
                      localStorage.setItem(key + ':provider', nextProviderCandidate.id);
                    } catch {}
                  },
                }
              : null,
            refreshPages: deduplicatedRefresh,
          }
        );

        const resolvedOffset = options?.batchOffset ?? offset;
        setActiveReading({
          id: activeChapterId,
          item,
          list: targetList,
          index: i,
          offset: resolvedOffset,
        });
        setLoadingTarget(null);
        setLoadError(null);
        try {
          localStorage.setItem(key, activeChapterId);
          localStorage.setItem(key + ':offset', String(resolvedOffset));
        } catch {}
      } catch (err) {
        if ((err instanceof Error && err.name === 'AbortError') || reqId !== chapterReqIdRef.current) {
          return;
        }
        setLoadingTarget(null);
        setLoadError(
          err instanceof Error && err.message
            ? err.message
            : 'Could not load this chapter. Try another entry.'
        );
      } finally {
        if (readAbortRef.current === controller) {
          setBusy(false);
        }
      }
    },
    [fetchFreshPages, key, offset, providerId]
  );

  const readChapterAtRef = useRef(readChapterAt);
  readChapterAtRef.current = readChapterAt;

  useEffect(() => {
    const controller = new AbortController();
    const reqId = ++catalogReqIdRef.current;
    setCatalogLoading(true);
    setBusy(false);
    setUnavailableEmpty(false);
    setLoadError(null);
    setLoadingTarget(null);
    setStatus((prev) => (listRef.current.length === 0 ? 'Finding English chapters…' : prev));

    const params = new URLSearchParams({ title, offset: String(offset) });
    if (providerId !== 'mangakatana') params.set('provider', providerId);
    if (alternative) params.set('alternative', alternative);
    if (altKey) params.set('alternatives', altKey);
    if (mediaType) params.set('mediaType', mediaType);
    if (originalLanguage) params.set('originalLanguage', originalLanguage);
    if (year) params.set('year', String(year));
    if (author) params.set('author', author);
    if (anilistId) params.set('anilistId', String(anilistId));
    if (malId) params.set('malId', String(malId));

    fetch('/api/chapters?' + params.toString(), { signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          throw new Error(data?.error || 'Could not reach chapter source.');
        }
        return data;
      })
      .then((data) => {
        if (controller.signal.aborted || reqId !== catalogReqIdRef.current) return;
        if (!Array.isArray(data.list)) throw new Error('Could not reach chapter source.');
        const nextProvider = data.provider?.displayName
          ? data.provider
          : {
              displayName: 'Kagura',
              sourceName: 'MangaKatana',
              attributionUrl: 'https://mangakatana.com',
            };
        setProviderInfo(nextProvider);
        if (Array.isArray(data.availableProviders)) {
          setAvailableProviders(data.availableProviders);
          const enabledIds = new Set(data.availableProviders.map((p: { id: string }) => p.id));
          if (!enabledIds.has(providerId) && providerId !== 'mangakatana') {
            setProviderId('mangakatana');
            try {
              localStorage.removeItem(key + ':provider');
            } catch {}
            return;
          }
        }

        const hasMore = Boolean(data.more);
        if (!data.list.length) {
          // Never wipe valid chapter data if pagination (offset > 0) returns empty
          if (offset > 0 && listRef.current.length > 0) {
            setMore(false);
            setCatalogLoading(false);
            setStatus('');
            return;
          }
          setList([]);
          setTotalChapters(0);
          setMore(false);
          setUnavailableEmpty(true);
          setCatalogLoading(false);
          setStatus('');
          return;
        }

        setList(data.list);
        setTotalChapters(typeof data.total === 'number' ? data.total : data.list.length);
        setMore(hasMore);
        setCatalogLoading(false);

        const seriesProviderKey = `${key}::${providerId}`;
        const isInitialLoadForProvider = loadedSeriesProviderRef.current !== seriesProviderKey;

        if (!isInitialLoadForProvider && activeReadingRef.current) {
          // Modal pagination only: keep active reading chapter untouched
          setStatus('');
          if (pendingScrollToCurrentRef.current) {
            pendingScrollToCurrentRef.current = false;
            requestAnimationFrame(() => {
              activeRowRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            });
          } else if (listScrollRef.current) {
            listScrollRef.current.scrollTop = 0;
          }
          return;
        }

        loadedSeriesProviderRef.current = seriesProviderKey;

        let saved = '';
        try {
          saved = localStorage.getItem(key) || '';
        } catch {}

        const targetCh = targetChapterNumberRef.current;
        targetChapterNumberRef.current = null;
        const matchedChIdx = targetCh
          ? data.list.findIndex((item: OnlineChapterItem) => item.chapter === targetCh)
          : -1;
        const savedIdx = data.list.findIndex((item: OnlineChapterItem) => item.id === saved);
        const initialIdx =
          matchedChIdx >= 0
            ? matchedChIdx
            : savedIdx >= 0
              ? savedIdx
              : Math.max(
                  0,
                  data.list.findIndex((item: OnlineChapterItem) => !item.externalUrl)
                );

        setIndex(initialIdx);
        if (!data.list[initialIdx]?.externalUrl) {
          // Initial load / Continue Reading restores saved page unless switching providers
          void readChapterAtRef.current(data.list, initialIdx, nextProvider, {
            explicitNavigation: matchedChIdx >= 0,
            hasMore,
            batchOffset: offset,
          });
        } else {
          setStatus('');
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && reqId === catalogReqIdRef.current) {
          setCatalogLoading(false);
          setStatus('');
          setLoadError(
            err instanceof Error && err.message ? err.message : 'Could not reach chapter source.'
          );
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    title,
    alternative,
    altKey,
    mediaType,
    originalLanguage,
    year,
    author,
    anilistId,
    malId,
    offset,
    key,
    retry,
    providerId,
  ]);

  const trimmedFilter = filter.trim();
  const displayedIndices = useMemo(() => {
    const q = trimmedFilter.toLowerCase();
    const base = list
      .map((item, i) => ({ item, i }))
      .filter(({ item }) => {
        if (!q) return true;
        return (
          (item.label?.toLowerCase().includes(q) ?? false) ||
          (item.title?.toLowerCase().includes(q) ?? false) ||
          (item.chapter?.toLowerCase().includes(q) ?? false) ||
          (item.scanlationGroup?.toLowerCase().includes(q) ?? false)
        );
      })
      .map(({ i }) => i);
    return sortDesc ? [...base].reverse() : base;
  }, [list, trimmedFilter, sortDesc]);

  const selectedItem = activeReading?.item ?? list[index];
  const navList = activeReading?.list ?? list;
  const navIndex = activeReading?.index ?? index;
  const navOffset = activeReading?.offset ?? offset;
  const meaningfulGroup =
    selectedItem?.scanlationGroup &&
    selectedItem.scanlationGroup.toLowerCase() !== providerInfo.sourceName.toLowerCase()
      ? selectedItem.scanlationGroup
      : null;

  return (
    <div className="space-y-3">
      {/* Consolidated Sticky Reader Toolbar */}
      <div
        className={`sticky top-0 z-30 border-b border-border bg-bg/95 py-2.5 backdrop-blur-sm transition-all duration-200 ${
          chromeHidden
            ? 'pointer-events-none -translate-y-full opacity-0'
            : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Primary Navigation: Prev · Chapter Selector · Next */}
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {navList.length > 0 ? (
              <>
                <button
                  type="button"
                  aria-label="Previous chapter"
                  title="Previous chapter"
                  disabled={busy || navIndex <= 0}
                  onClick={() =>
                    void readChapterAt(navList, navIndex - 1, providerInfo, {
                      explicitNavigation: true,
                      batchOffset: navOffset,
                    })
                  }
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={modalOpen}
                  aria-label="Select chapter"
                  disabled={busy}
                  onClick={() => setModalOpen(true)}
                  className="inline-flex min-h-9 min-w-[10rem] flex-1 items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-left text-xs text-ink transition-colors duration-150 hover:border-accent sm:max-w-[21rem] sm:flex-initial"
                >
                  <span className="flex min-w-0 items-baseline gap-1.5 truncate">
                    <span className="shrink-0 font-semibold text-ink">
                      {selectedItem?.chapter ? `Ch. ${selectedItem.chapter}` : 'Chapter'}
                    </span>
                    {selectedItem?.title && (
                      <span className="truncate text-muted">{selectedItem.title}</span>
                    )}
                  </span>
                  <ChevronDown size={13} className="shrink-0 text-muted" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  aria-label="Next chapter"
                  title="Next chapter"
                  disabled={busy || navIndex + 1 >= navList.length}
                  onClick={() =>
                    void readChapterAt(navList, navIndex + 1, providerInfo, {
                      explicitNavigation: true,
                      batchOffset: navOffset,
                    })
                  }
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </>
            ) : (
              <span className="text-xs font-medium text-muted">{providerInfo.displayName}</span>
            )}
          </div>

          {/* Secondary Controls: Single Source Name / Selector + Preferences + Immersive */}
          <div className="flex shrink-0 items-center gap-2">
            {meaningfulGroup && (
              <span className="hidden max-w-[9rem] truncate text-[11px] text-muted sm:inline">
                {meaningfulGroup}
              </span>
            )}

            {availableProviders.length > 1 ? (
              <select
                aria-label="Chapter provider"
                value={providerId}
                disabled={busy}
                onChange={(e) => {
                  targetChapterNumberRef.current = selectedItem?.chapter ?? null;
                  setOffset(0);
                  setProviderId(e.target.value);
                  try {
                    localStorage.setItem(key + ':provider', e.target.value);
                  } catch {}
                }}
                className="min-h-9 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent focus:border-accent focus:outline-none"
              >
                {availableProviders.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            ) : (
              <span className="hidden text-[11px] text-muted sm:inline">
                {providerInfo.displayName}
              </span>
            )}

            {toolbarRightSlot}
          </div>
        </div>
      </div>

      {/* Immediate Chapter Transition Loading Feedback */}
      {loadingTarget && (
        <div
          role="status"
          aria-live="polite"
          className="mx-auto max-w-md space-y-2.5 py-10 text-center"
        >
          <div
            aria-hidden="true"
            className="mx-auto h-[2px] w-28 overflow-hidden rounded-full bg-border"
          >
            <span className="animate-pk-bookmark-sweep block h-full w-12 rounded-full bg-accent" />
          </div>
          <p className="font-display text-base font-semibold text-ink">
            {loadingTarget.chapter
              ? `Loading Chapter ${loadingTarget.chapter}`
              : `Loading ${loadingTarget.label}`}
          </p>
          {loadingTarget.title && (
            <p className="text-xs text-muted">{loadingTarget.title}</p>
          )}
        </div>
      )}

      {/* Chapter Transition Error State */}
      {loadError && !loadingTarget && (
        <div
          role="alert"
          className="mx-auto my-6 max-w-md space-y-3 border-y border-border py-6 text-center"
        >
          <p className="text-xs font-medium text-ink">{loadError}</p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => {
                if (list.length > 0) {
                  void readChapterAt(list, index, providerInfo, { explicitNavigation: true });
                } else {
                  setRetry((n) => n + 1);
                }
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-4 py-1.5 font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <RotateCw size={12} aria-hidden="true" />
              <span>Retry</span>
            </button>
            {index > 0 && list.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void readChapterAt(list, index - 1, providerInfo, { explicitNavigation: true })
                }
                className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-3.5 py-1.5 font-medium text-muted transition-colors hover:border-accent hover:text-ink"
              >
                Previous chapter
              </button>
            )}
          </div>
        </div>
      )}

      {/* Official Externally-Hosted Chapter State */}
      {selectedItem?.externalUrl && !loadingTarget && (
        <section
          aria-label="Official chapter release"
          className="mx-auto my-6 max-w-xl border-y border-border py-8 text-center"
        >
          <p className="text-[11px] font-medium tracking-wide text-accent">
            Official publisher release
          </p>
          <h2 className="mt-1.5 font-display text-lg font-semibold text-ink">
            {selectedItem.label}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted">
            This chapter is published directly on{' '}
            <span className="font-medium text-ink">{hostLabel(selectedItem.externalUrl)}</span>{' '}
            and is not hosted natively on {providerInfo.sourceName}.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={selectedItem.externalUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent px-5 py-2 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <span>Read official chapter</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
            {onOpenLocalOptions && (
              <button
                type="button"
                onClick={onOpenLocalOptions}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-ink"
              >
                <FolderOpen size={13} aria-hidden="true" />
                <span>Open local pages</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Unavailable-Chapters Empty State */}
      {unavailableEmpty && !loadingTarget && (
        <section
          aria-label="Chapters unavailable"
          className="mx-auto my-8 max-w-xl space-y-5 border-y border-border py-8 text-center"
        >
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <BookOpen size={13} className="text-accent" aria-hidden="true" />
              <span>{providerInfo.displayName}</span>
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Chapters aren&apos;t hosted here
            </h2>
            <p className="mx-auto max-w-md text-xs leading-relaxed text-muted">
              English chapters for <span className="text-ink">{title}</span> are not currently
              available on {providerInfo.sourceName}. You can switch sources, read on an official
              platform, or open local images.
            </p>
          </div>

          {safeExternalLinks.length > 0 && (
            <div className="mx-auto max-w-sm divide-y divide-border rounded-lg border border-border bg-surface text-left text-xs">
              {safeExternalLinks.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-ink transition-colors hover:bg-elevated hover:text-accent"
                >
                  <span className="font-medium">{link.label}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                    <span>Open</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </span>
                </a>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs">
            {availableProviders.find((p) => p.id !== providerId) &&
              (() => {
                const altProv = availableProviders.find((p) => p.id !== providerId)!;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      targetChapterNumberRef.current = selectedItem?.chapter ?? null;
                      setOffset(0);
                      setProviderId(altProv.id);
                      try {
                        localStorage.setItem(key + ':provider', altProv.id);
                      } catch {}
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-4 py-1.5 font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                  >
                    <span>Try {altProv.displayName}</span>
                  </button>
                );
              })()}
            <button
              type="button"
              onClick={() => setRetry((n) => n + 1)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-1.5 font-medium text-ink transition-colors hover:border-accent hover:text-accent"
            >
              <RotateCw size={12} aria-hidden="true" />
              <span>Retry {providerInfo.displayName}</span>
            </button>
            {onOpenLocalOptions && (
              <button
                type="button"
                onClick={onOpenLocalOptions}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-1.5 font-medium text-muted transition-colors hover:border-accent hover:text-ink"
              >
                <FolderOpen size={13} aria-hidden="true" />
                <span>Open local pages</span>
              </button>
            )}
            {detailsUrl && (
              <Link
                href={detailsUrl}
                className="inline-flex min-h-9 items-center px-2.5 py-1.5 font-medium text-muted transition-colors hover:text-accent"
              >
                Back to details
              </Link>
            )}
          </div>
        </section>
      )}

      {/* Initial Catalog Status */}
      {status && !unavailableEmpty && !loadingTarget && !loadError && (
        <div className="flex items-center justify-center gap-2 py-8 text-center text-xs text-muted">
          <p role="status">{status}</p>
        </div>
      )}

      {/* Centered Chapter Selection Modal */}
      <ReaderModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        ariaLabel="Chapters"
        maxWidthClass="max-w-[560px]"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-display text-lg font-semibold tracking-tight text-ink">
                Chapters
              </h2>
              <span className="text-xs tabular-nums text-muted">
                {totalChapters || list.length}
              </span>
            </div>
            <p className="truncate text-xs text-muted">{title}</p>
          </div>
          <button
            type="button"
            aria-label="Close chapters"
            onClick={() => setModalOpen(false)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-elevated hover:text-ink"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Search + Sort + Jump to Current */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 text-muted"
            />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Find chapter number or title…"
              aria-label="Filter chapters"
              className="min-h-9 w-full rounded-lg border border-border bg-bg pl-9 pr-3 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setSortDesc((v) => !v)}
            aria-label={sortDesc ? 'Sort ascending' : 'Sort descending'}
            title={sortDesc ? 'Oldest first' : 'Newest first'}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-ink"
          >
            <ArrowDownUp size={13} aria-hidden="true" />
            <span>{sortDesc ? 'Newest' : 'Oldest'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeReading && activeReading.offset !== offset) {
                pendingScrollToCurrentRef.current = true;
                setOffset(activeReading.offset);
                return;
              }
              activeRowRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            }}
            title="Jump to current chapter"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-ink"
          >
            <LocateFixed size={13} aria-hidden="true" />
            <span className="hidden sm:inline">Current</span>
          </button>
        </div>

        {/* Scrollable Chapter Rows */}
        <div ref={listScrollRef} className="flex-1 space-y-1 overflow-y-auto px-3 py-2.5">
          {catalogLoading && list.length === 0 ? (
            <p role="status" className="px-4 py-10 text-center text-xs text-muted">
              Finding English chapters…
            </p>
          ) : loadError && list.length === 0 ? (
            <p role="status" className="px-4 py-10 text-center text-xs text-muted">
              {loadError}
            </p>
          ) : list.length === 0 ? (
            <p role="status" className="px-4 py-10 text-center text-xs text-muted">
              No chapters available from this source.
            </p>
          ) : displayedIndices.length === 0 && trimmedFilter.length > 0 ? (
            <p role="status" className="px-4 py-10 text-center text-xs text-muted">
              No chapters match &ldquo;{trimmedFilter}&rdquo;.
            </p>
          ) : (
            displayedIndices.map((i) => {
              const item = list[i];
              const active = activeReading ? item.id === activeReading.id : i === index;
              const savedPage = getSavedPageForChapter(storyId, item.id);
              const done = !active && isChapterCompletedSaved(storyId, item.id);
              const rowGroup =
                item.scanlationGroup &&
                item.scanlationGroup.toLowerCase() !== providerInfo.sourceName.toLowerCase()
                  ? item.scanlationGroup
                  : null;
              const chLabel = item.chapter
                ? item.volume
                  ? `Vol. ${item.volume} · Ch. ${item.chapter}`
                  : `Ch. ${item.chapter}`
                : 'Special';

              return (
                <button
                  key={item.id}
                  ref={active ? activeRowRef : undefined}
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() =>
                    void readChapterAt(list, i, providerInfo, { explicitNavigation: true })
                  }
                  className={`relative flex w-full items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 text-left transition-colors duration-150 ${
                    active ? 'bg-elevated text-ink' : 'text-ink hover:bg-elevated/60'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-2 left-0 w-[2.5px] rounded-r-full bg-accent"
                    />
                  )}
                  <div className="flex min-w-0 flex-1 items-baseline gap-3">
                    <span
                      className={`shrink-0 text-xs tabular-nums ${
                        active ? 'font-semibold text-accent' : 'font-medium text-muted'
                      }`}
                    >
                      {chLabel}
                    </span>
                    <span
                      className={`min-w-0 flex-1 truncate text-xs ${
                        active ? 'font-semibold text-ink' : 'font-normal text-ink'
                      }`}
                    >
                      {item.title || (item.chapter ? `Chapter ${item.chapter}` : item.label)}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted">
                    {rowGroup && <span className="hidden max-w-[7rem] truncate sm:inline">{rowGroup}</span>}
                    {active ? (
                      <span className="font-medium text-accent">Reading</span>
                    ) : done ? (
                      <Check size={13} className="text-accent" aria-label="Completed" />
                    ) : savedPage > 1 ? (
                      <span className="tabular-nums">p.{savedPage}</span>
                    ) : null}
                    {item.externalUrl && (
                      <ExternalLink size={12} aria-hidden="true" className="text-muted" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {(more || offset > 0) && (
          <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3 text-xs">
            <button
              type="button"
              disabled={catalogLoading || offset <= 0}
              onClick={() => setOffset(Math.max(0, offset - 100))}
              className="font-medium text-accent transition-colors hover:text-ink disabled:opacity-35"
            >
              Earlier chapters
            </button>
            <span className="tabular-nums text-[11px] text-muted">
              {list.length > 0
                ? `${offset + 1}–${offset + list.length} of ${totalChapters || offset + list.length}`
                : `0 of ${totalChapters}`}
            </span>
            <button
              type="button"
              disabled={catalogLoading || !more}
              onClick={() => setOffset(offset + 100)}
              className="font-medium text-accent transition-colors hover:text-ink disabled:opacity-35"
            >
              More chapters
            </button>
          </div>
        )}
      </ReaderModal>
    </div>
  );
}
