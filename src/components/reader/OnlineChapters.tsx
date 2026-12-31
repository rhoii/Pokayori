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
import { notifyProgressChanged } from '@/lib/media/progressEvents';
import { createDeduplicatedRefresher } from '@/lib/manga/imageQueue';
import {
  buildImageCacheKey,
  setPerfTiming,
  sharedChapterPrefetchCache,
  sharedReaderImageCache,
} from '@/lib/manga/imageCache';
import type { ExternalLink as StoryExternalLink } from '@/types/story';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';
import { Select } from '@/components/ui/Select';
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
  publishAt?: string | null;
  scanlationGroup?: string | null;
  scanlationGroupUrl?: string | null;
  pageCount?: number;
  externalUrl?: string | null;
  alternatives?: ChapterAlternativeItem[];
};

type ChapterCatalog = {
  list: OnlineChapterItem[];
  more?: boolean;
  total?: number;
  error?: string;
  provider?: { displayName: string; sourceName: string; attributionUrl: string };
  availableProviders?: { id: string; displayName: string; sourceName: string; attributionUrl: string }[];
};

export function findChapterIdentity(list: OnlineChapterItem[], chapter: string, volume?: string | null) {
  const matches = list.map((item, index) => ({ item, index }))
    .filter(({ item }) => item.chapter != null && Number(item.chapter) === Number(chapter));
  if (volume != null) {
    const exact = matches.filter(({ item }) => item.volume === volume);
    if (exact.length === 1) return exact[0].index;
    if (exact.length > 1 || matches.some(({ item }) => item.volume != null)) return -1;
  }
  return matches.length === 1 ? matches[0].index : -1;
}

const LANGUAGES = [
  { value: 'en', label: 'English' }, { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' }, { value: 'pt-br', label: 'Portuguese (Brazil)' },
  { value: 'id', label: 'Indonesian' }, { value: 'ja', label: 'Japanese' },
];

export interface ChapterNavAction {
  label: string;
  chapterNumber?: string | null;
  title?: string | null;
  load: (targetPage?: number) => void;
  prefetch?: () => void;
}

export interface ChapterOpenMetadata {
  chapterId?: string;
  chapterNumber?: string | null;
  chapterTitle?: string | null;
  sourceId?: string;
  language?: string;
  initialPage?: number;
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
  refreshPages?: (force?: boolean) => Promise<{
    pages: string[];
    dataSaverPages?: string[];
    expiresAt?: number;
  } | null>;
}

function formatModalChapterDate(iso?: string | null): { short: string; full: string } | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  const full = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const diffDays = Math.floor((Date.now() - ms) / 86_400_000);
  if (diffDays >= 0) {
    if (diffDays === 0) return { short: 'Today', full };
    if (diffDays === 1) return { short: 'Yesterday', full };
    if (diffDays < 7) return { short: `${diffDays}d ago`, full };
  }
  const sameYear = date.getUTCFullYear() === new Date().getUTCFullYear();
  const short = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
  return { short, full };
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
  initialChapter,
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
  readerActive = false,
  toolbarRightSlot,
  open,
}: {
  initialChapter?: string;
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
  readerActive?: boolean;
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
      const requested = new URLSearchParams(window.location.search).get('chapterOffset');
      if (requested && /^\d+$/.test(requested) && Number(requested) <= 9900 && Number(requested) % 100 === 0) return Number(requested);
      if (initialChapter) return 0;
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
      const requested = new URLSearchParams(window.location.search).get('chapterProvider');
      if (requested && ['mangakatana', 'mangadex', 'atsumaru', 'komga'].includes(requested)) return requested;
      return localStorage.getItem(key + ':provider') || 'mangakatana';
    } catch {
      return 'mangakatana';
    }
  });
  const [language, setLanguage] = useState(() => {
    try { const requested = new URLSearchParams(window.location.search).get('chapterLanguage');
      if (requested && LANGUAGES.some(item => item.value === requested)) return requested;
      return LANGUAGES.some((item) => item.value === localStorage.getItem(key + ':language'))
      ? localStorage.getItem(key + ':language')! : 'en'; } catch { return 'en'; }
  });
  const [availableProviders, setAvailableProviders] = useState<
    { id: string; displayName: string; sourceName: string; attributionUrl: string }[]
  >([]);
  const targetChapterNumberRef = useRef<string | null>(initialChapter ?? null);
  const targetChapterIdRef = useRef<string | null>(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('chapterId') : null);
  const targetVolumeRef = useRef<string | null>(null);
  const targetPageRef = useRef<number | null>(null);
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
  const lastAttemptRef = useRef<{
    targetList: OnlineChapterItem[];
    index: number;
    provider: { displayName: string; sourceName: string; attributionUrl: string };
    options?: {
      chapterIdOverride?: string;
      groupOverride?: string | null;
      hasMore?: boolean;
      batchOffset?: number;
    };
  } | null>(null);
  const catalogReqIdRef = useRef(0);
  const catalogCacheRef = useRef(new Map<string, ChapterCatalog>());
  const searchAbortRef = useRef<AbortController | null>(null);
  const [searchingAll, setSearchingAll] = useState(false);
  const [searchMessage, setSearchMessage] = useState('');
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarHeight, setToolbarHeight] = useState<number>();
  const [toolbarFocused, setToolbarFocused] = useState(false);

  useEffect(() => {
    if (!readerActive || !toolbarRef.current) return;
    const element = toolbarRef.current;
    const measure = () => {
      const height = element.offsetHeight;
      if (height) setToolbarHeight(height);
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [readerActive]);
  const chapterReqIdRef = useRef(0);
  const activeRowRef = useRef<HTMLButtonElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const altKey = (alternativeTitles ?? []).slice(0, 4).join('|');

  useEffect(() => {
    searchAbortRef.current?.abort();
    setSearchingAll(false);
    setSearchMessage('');
    return () => searchAbortRef.current?.abort();
  }, [filter, providerId, language, modalOpen]);

  async function searchAllChapters() {
    const term = filter.trim().toLowerCase();
    if (!term || searchingAll) return;
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearchingAll(true);
    setSearchMessage('');
    try {
      for (let start = 0; start <= 9900; start += 100) {
        if (start === offset) continue;
        const query = new URLSearchParams({ title, offset: String(start) });
        if (providerId !== 'mangakatana') query.set('provider', providerId);
        if (providerId === 'mangadex') query.set('language', language);
        if (alternative) query.set('alternative', alternative);
        if (altKey) query.set('alternatives', altKey);
        if (mediaType) query.set('mediaType', mediaType);
        if (originalLanguage) query.set('originalLanguage', originalLanguage);
        if (year) query.set('year', String(year));
        if (author) query.set('author', author);
        if (anilistId) query.set('anilistId', String(anilistId));
        if (malId) query.set('malId', String(malId));
        const response = await fetch('/api/chapters?' + query, { signal: controller.signal });
        if (!response.ok) throw new Error('Search failed. Try again.');
        const data: ChapterCatalog = await response.json();
        if (controller.signal.aborted) return;
        if (data.list.some((item) => [item.chapter, item.title, item.label].some((value) => value?.toLowerCase().includes(term)))) {
          catalogCacheRef.current.set(query.toString(), data);
          setOffset(start);
          setSearchMessage('Matching chapter page found.');
          return;
        }
        if (!data.more) break;
      }
      setSearchMessage('No matching chapters found in the available pages.');
    } catch {
      if (!controller.signal.aborted) setSearchMessage('Could not search chapters. Try again.');
    } finally {
      if (!controller.signal.aborted) setSearchingAll(false);
    }
  }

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
      if (options?.bypassCache) qs.set('refresh', '1');
      const request = new AbortController();
      const abort = () => request.abort();
      if (signal?.aborted) abort();
      else signal?.addEventListener('abort', abort, { once: true });
      const timeout = window.setTimeout(abort, 30000);
      let response: Response;
      let data;
      try {
        response = await fetch('/api/chapters?' + qs.toString(), { signal: request.signal });
        data = await response.json();
      } catch (error) {
        if (request.signal.aborted && !signal?.aborted) throw new Error('Chapter request timed out. Please try again.');
        throw error;
      } finally {
        window.clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
      }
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
        bypassCache?: boolean;
        targetPage?: number | null;
      }
    ) => {
      const item = targetList[i];
      if (!item) return;

      lastAttemptRef.current = {
        targetList,
        index: i,
        provider: activeProvider,
        options: {
          chapterIdOverride: options?.chapterIdOverride,
          groupOverride: options?.groupOverride,
          hasMore: options?.hasMore,
          batchOffset: options?.batchOffset,
        },
      };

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
        const resolved = await fetchFreshPages(activeChapterId, providerId, controller.signal, {
          bypassCache: options?.bypassCache,
        });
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
                      firstPages.forEach((rawUrl, pIdx) => {
                        const preloadUrl =
                          (providerId === 'mangakatana' || providerId === 'atsumaru') &&
                          /^https:\/\//i.test(rawUrl)
                            ? `/api/chapters/page?${new URLSearchParams({ url: rawUrl, provider: providerId }).toString()}`
                            : rawUrl;
                        void sharedReaderImageCache.preload({
                          key: buildImageCacheKey({
                            provider: activeProvider.displayName,
                            series: storyId,
                            chapter: nextItem.id,
                            edition: nextItem.scanlationGroup || 'default',
                            page: pIdx,
                            quality: 'original',
                          }),
                          url: preloadUrl,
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
            chapterId: activeChapterId,
            chapterNumber: item.chapter ?? null,
            chapterTitle: item.title ?? null,
            sourceId: providerId,
            language,
            initialPage: options?.targetPage ?? undefined,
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
                  load: (targetPage?: number) => {
                    targetChapterNumberRef.current = item.chapter ?? null;
                    targetVolumeRef.current = item.volume ?? null;
                    targetPageRef.current =
                      typeof targetPage === 'number' && targetPage >= 1 ? targetPage : null;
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
          if (item.chapter) localStorage.setItem(key + ':resume-number', item.chapter);
          else localStorage.removeItem(key + ':resume-number');
          notifyProgressChanged(storyId);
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
    [fetchFreshPages, key, language, offset, providerId, storyId]
  );

  const readChapterAtRef = useRef(readChapterAt);
  readChapterAtRef.current = readChapterAt;

  useEffect(() => {
    const controller = new AbortController();
    const reqId = ++catalogReqIdRef.current;
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 30000);
    setCatalogLoading(true);
    setBusy(false);
    setUnavailableEmpty(false);
    setLoadError(null);
    setLoadingTarget(null);
    setStatus((prev) => (listRef.current.length === 0 ? 'Finding English chapters…' : prev));

    const params = new URLSearchParams({ title, offset: String(offset) });
    if (providerId !== 'mangakatana') params.set('provider', providerId);
    if (providerId === 'mangadex') params.set('language', language);
    if (alternative) params.set('alternative', alternative);
    if (altKey) params.set('alternatives', altKey);
    if (mediaType) params.set('mediaType', mediaType);
    if (originalLanguage) params.set('originalLanguage', originalLanguage);
    if (year) params.set('year', String(year));
    if (author) params.set('author', author);
    if (anilistId) params.set('anilistId', String(anilistId));
    if (malId) params.set('malId', String(malId));

    const fetchCatalog = async (query: URLSearchParams): Promise<ChapterCatalog> => {
      const cacheKey = query.toString();
      const cached = catalogCacheRef.current.get(cacheKey);
      if (cached) {
        catalogCacheRef.current.delete(cacheKey);
        return cached;
      }
      const response = await fetch('/api/chapters?' + cacheKey, { signal: controller.signal });
      const data: ChapterCatalog = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Could not reach chapter source.');
      return data;
    };
    fetchCatalog(params)
      .then(async (data) => {
        if (controller.signal.aborted || reqId !== catalogReqIdRef.current) return;
        if (!Array.isArray(data.list)) throw new Error('Could not reach chapter source.');
        const target = targetChapterNumberRef.current;
        const requestedId = targetChapterIdRef.current;
        if (requestedId) {
          data.list = data.list.map(item => {
            const edition = item.alternatives?.find(alt => alt.id === requestedId);
            return edition ? { ...item, id: edition.id, externalUrl: edition.externalUrl, scanlationGroup: edition.scanlationGroup } : item;
          });
        }
        if (requestedId && !data.list.some(item => item.id === requestedId)) {
          if (data.more || offset > 0) {
            const query = new URLSearchParams(params);
            for (let step = 0; step <= 20; step++) {
              const nextOffset = step * 100;
              if (nextOffset === offset) continue;
              if (nextOffset > 9900) break;
              query.set('offset', String(nextOffset));
              const next = await fetchCatalog(query);
              if (controller.signal.aborted || reqId !== catalogReqIdRef.current) return;
              if (
                Array.isArray(next.list) &&
                next.list.some(
                  (item) =>
                    item.id === requestedId ||
                    Boolean(item.alternatives?.some((alt) => alt.id === requestedId))
                )
              ) {
                catalogCacheRef.current.set(query.toString(), next);
                setOffset(nextOffset);
                return;
              }
              if (!next.more) break;
            }
          }
          lastAttemptRef.current = null;
          setLoadError('The selected chapter is unavailable in this source. Choose another chapter or source.');
          setStatus('');
          setCatalogLoading(false);
          return;
        }
        if (!requestedId && target && (data.more || offset > 0) && findChapterIdentity(data.list, target, targetVolumeRef.current) < 0) {
          const query = new URLSearchParams(params);
          for (let step = 0; step <= 20; step++) {
            const nextOffset = step * 100;
            if (nextOffset === offset) continue;
            if (nextOffset > 9900) break;
            query.set('offset', String(nextOffset));
            const next = await fetchCatalog(query);
            if (controller.signal.aborted || reqId !== catalogReqIdRef.current) return;
            if (Array.isArray(next.list) && findChapterIdentity(next.list, target, targetVolumeRef.current) >= 0) {
              catalogCacheRef.current.set(query.toString(), next);
              setOffset(nextOffset);
              return;
            }
            if (!next.more) break;
          }
        }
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

        const seriesProviderKey = `${key}::${providerId}::${language}`;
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
        const matchedChIdx = requestedId ? data.list.findIndex(item => item.id === requestedId) : targetCh
          ? findChapterIdentity(data.list, targetCh, targetVolumeRef.current)
          : -1;
        targetVolumeRef.current = null;
        targetChapterIdRef.current = null;
        if (targetCh && matchedChIdx < 0) {
          lastAttemptRef.current = null;
          setLoadError("Chapter " + targetCh + " is unavailable in this source. Choose a chapter or another source.");
          setStatus("");
          return;
        }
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

        const targetPage = targetPageRef.current;
        targetPageRef.current = null;
        setIndex(initialIdx);
        if (!data.list[initialIdx]?.externalUrl) {
          // Initial load / Continue Reading restores saved page unless switching providers
          void readChapterAtRef.current(data.list, initialIdx, nextProvider, {
            explicitNavigation: targetPage ? false : requestedId ? false : matchedChIdx >= 0,
            hasMore,
            batchOffset: offset,
            targetPage,
          });
        } else {
          setStatus('');
        }
      })
      .catch((err) => {
        if ((!controller.signal.aborted || timedOut) && reqId === catalogReqIdRef.current) {
          setCatalogLoading(false);
          setStatus('');
          setLoadError(
            err instanceof Error && err.message ? err.message : 'Could not reach chapter source.'
          );
        }
      }).finally(() => window.clearTimeout(timeout));

    return () => {
      window.clearTimeout(timeout);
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
    language,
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

  const toolbarHidden = chromeHidden && !toolbarFocused && !modalOpen;
  return (
    <div className="min-w-0">
      {readerActive && <div aria-hidden="true" className="reader-toolbar-spacer" style={{ height: toolbarHeight }} />}
      <div ref={toolbarRef} role="navigation" aria-label="Reader toolbar" inert={toolbarHidden}
        onFocusCapture={(event) => setToolbarFocused(event.target.matches(':focus-visible'))}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setToolbarFocused(false);
        }}
        onPointerDownCapture={() => setToolbarFocused(false)}
        className={'reading-room-toolbar ' + (readerActive ? 'fixed' : 'sticky') +
          (toolbarHidden ? ' reader-toolbar-hidden' : '')}>
        <div className="reader-toolbar-grid">
          <div className="reader-toolbar-identity">
            {detailsUrl && <Link href={detailsUrl} aria-label="Back to story details" className="pk-touch-target reader-back">
              <ChevronLeft size={18} aria-hidden="true" />
            </Link>}
            <div className="min-w-0">
              <h1 className="font-display text-lg font-semibold leading-tight text-ink">{title}</h1>
              {selectedItem && <p className="mt-0.5 text-xs leading-snug text-muted">
                {selectedItem.chapter ? 'Chapter ' + selectedItem.chapter : selectedItem.label}
                {selectedItem.title ? ' · ' + selectedItem.title : ''}
              </p>}
            </div>
          </div>
          <div className="reader-toolbar-navigation">
            {navList.length > 0 ? <>
              <button type="button" aria-label="Previous chapter" title="Previous chapter"
                disabled={busy || navIndex <= 0}
                onClick={() => void readChapterAt(navList, navIndex - 1, providerInfo, {
                  explicitNavigation: true, batchOffset: navOffset,
                })} className="pk-touch-target reader-icon"><ChevronLeft size={16} aria-hidden="true" /></button>
              <button type="button" aria-haspopup="dialog" aria-expanded={modalOpen}
                aria-label="Select chapter" disabled={busy} onClick={() => setModalOpen(true)}
                className="reader-chapter-trigger">
                <span>{selectedItem?.chapter ? 'Ch. ' + selectedItem.chapter : 'Chapter'}</span>
                <ChevronDown size={13} className="shrink-0" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Next chapter" title="Next chapter"
                disabled={busy || navIndex + 1 >= navList.length}
                onClick={() => void readChapterAt(navList, navIndex + 1, providerInfo, {
                  explicitNavigation: true, batchOffset: navOffset,
                })} className="pk-touch-target reader-icon"><ChevronRight size={16} aria-hidden="true" /></button>
            </> : <span className="text-xs text-muted">Chapters</span>}
          </div>
          <div className="reader-toolbar-actions">
            <div className="reader-toolbar-sources">
              {availableProviders.length > 1 ? (
                <Select aria-label="Chapter provider" size="sm" disabled={busy} value={providerId}
                  onValueChange={(nextId) => {
                    targetChapterNumberRef.current = selectedItem?.chapter ?? null;
                    targetVolumeRef.current = selectedItem?.volume ?? null;
                    setOffset(0);
                    setProviderId(nextId);
                    try { localStorage.setItem(key + ':provider', nextId); } catch {}
                  }} options={availableProviders.map((p) => ({ value: p.id, label: p.displayName }))} />
              ) : <span className="reader-source-name text-xs text-muted">{providerInfo.displayName}</span>}
              {providerId === 'mangadex' && (
                <div className="reader-toolbar-language">
                <Select aria-label="Chapter language" size="sm" disabled={busy} value={language} options={LANGUAGES}
                  onValueChange={(next) => {
                    targetChapterNumberRef.current = selectedItem?.chapter ?? null;
                    targetVolumeRef.current = selectedItem?.volume ?? null;
                    setOffset(0);
                    setLanguage(next);
                    try { localStorage.setItem(key + ':language', next); } catch {}
                  }} />
                </div>
              )}
              {meaningfulGroup && <span className="reader-source-group text-xs text-muted">{meaningfulGroup}</span>}
            </div>
            <div className="reader-toolbar-buttons">{toolbarRightSlot}</div>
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
                const attempt = lastAttemptRef.current;
                if (attempt) {
                  void readChapterAt(attempt.targetList, attempt.index, attempt.provider, {
                    ...attempt.options,
                    explicitNavigation: true,
                    bypassCache: true,
                  });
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

        {providerId === 'mangadex' && (
          <div className="reader-mobile-language items-center justify-between gap-3 px-5 py-2">
            <span className="text-xs text-muted">Language</span>
            <Select aria-label="Chapter language" size="sm" disabled={busy} value={language} options={LANGUAGES}
              onValueChange={(next) => {
                targetChapterNumberRef.current = selectedItem?.chapter ?? null;
                targetVolumeRef.current = selectedItem?.volume ?? null;
                setOffset(0);
                setLanguage(next);
                try { localStorage.setItem(key + ':language', next); } catch {}
              }} />
          </div>
        )}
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
          {trimmedFilter && <button type="button" disabled={searchingAll} onClick={() => void searchAllChapters()}
            className="pk-touch-target rounded-lg bg-surface px-3 py-2 text-xs font-medium text-accent disabled:opacity-50">
            {searchingAll ? 'Searching…' : 'Search other pages'}
          </button>}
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
        {searchMessage && <p role="status" className="px-5 text-xs text-muted">{searchMessage}</p>}

        {/* Scrollable Chapter Rows */}
        <div ref={listScrollRef} className="flex-1 space-y-1 overflow-y-auto px-3 py-2.5">
          {catalogLoading && list.length === 0 ? (
            <div role="status" aria-label="Finding English chapters" className="space-y-2 px-2 py-3">
              {Array.from({ length: 6 }, (_, i) => <div key={i} className="pk-shimmer h-10 rounded-lg bg-elevated" />)}
            </div>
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

                  const rowDate = formatModalChapterDate(item.publishAt);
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
                          className={`min-w-0 flex-1 break-words text-sm ${
                            active ? 'font-semibold text-ink' : 'font-normal text-ink'
                          }`}
                        >
                          {item.title || (item.chapter ? `Chapter ${item.chapter}` : item.label)}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5 text-[11px] text-muted">
                        {rowDate && (
                          <time
                            dateTime={item.publishAt ?? undefined}
                            title={`Released ${rowDate.full}`}
                            className="hidden tabular-nums text-muted/85 sm:inline"
                          >
                            {rowDate.short}
                          </time>
                        )}
                        {rowGroup && <span className="hidden max-w-[7rem] truncate md:inline">{rowGroup}</span>}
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
