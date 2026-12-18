'use client';

import Link from 'next/link';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  RotateCw,
  Search,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDeduplicatedRefresher } from '@/lib/manga/imageQueue';
import type { ExternalLink as StoryExternalLink } from '@/types/story';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';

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
  load: () => void;
}

export interface ChapterOpenMetadata {
  dataSaverUrls?: string[];
  expiresAt?: number;
  scanlationGroup?: string | null;
  scanlationGroupUrl?: string | null;
  providerLabel?: string;
  attributionUrl?: string;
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
  const [totalChapters, setTotalChapters] = useState<number>(0);
  const [providerId, setProviderId] = useState<string>(() => {
    try {
      return localStorage.getItem(key + ':provider') || 'mangadex';
    } catch {
      return 'mangadex';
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
    displayName: 'Tsukuyo',
    sourceName: 'MangaDex',
    attributionUrl: 'https://mangadex.org',
  });
  const [more, setMore] = useState(false);
  const [index, setIndex] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [status, setStatus] = useState('Finding English chapters…');
  const [unavailableEmpty, setUnavailableEmpty] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const readAbortRef = useRef<AbortController | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const altKey = (alternativeTitles ?? []).slice(0, 4).join('|');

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
    async (chapterId: string, activeProviderId: string, signal?: AbortSignal) => {
      const qs = new URLSearchParams({ chapter: chapterId });
      if (activeProviderId !== 'mangadex') qs.set('provider', activeProviderId);
      const response = await fetch('/api/chapters?' + qs.toString(), {
        signal,
      });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.pages) || !data.pages.length) {
        throw new Error(data?.error || 'Could not load this chapter.');
      }
      return {
        pages: data.pages as string[],
        dataSaverPages: Array.isArray(data.dataSaverPages)
          ? (data.dataSaverPages as string[])
          : undefined,
        expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : undefined,
      };
    },
    []
  );

  const readChapterAt = useCallback(
    async (
      targetList: OnlineChapterItem[],
      i: number,
      activeProvider: { displayName: string; sourceName: string; attributionUrl: string },
      chapterIdOverride?: string,
      groupOverride?: string | null
    ) => {
      const item = targetList[i];
      if (!item) return;

      if (item.externalUrl && !chapterIdOverride) {
        setIndex(i);
        setDrawerOpen(false);
        setStatus('');
        return;
      }

      readAbortRef.current?.abort();
      const controller = new AbortController();
      readAbortRef.current = controller;

      setBusy(true);
      setIndex(i);
      setDrawerOpen(false);
      setStatus(`Loading ${item.label}…`);

      try {
        const resolved = await fetchFreshPages(chapterIdOverride ?? item.id, providerId, controller.signal);
        if (controller.signal.aborted) return;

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

        // If grouped alternatives exist (or another native edition of the same chapter), offer it on failure
        const nativeAlt = item.alternatives?.find(
          (alt) => !alt.externalUrl && alt.id !== (chapterIdOverride ?? item.id)
        );
        const altIdx = !nativeAlt && item.chapter
          ? targetList.findIndex(
              (other, idx) =>
                idx !== i &&
                !other.externalUrl &&
                other.chapter === item.chapter
            )
          : -1;
        const altItem = altIdx >= 0 ? targetList[altIdx] : null;

        const nextProviderCandidate = availableProvidersRef.current.find(
          (p) => p.id !== providerId
        );

        const activeChapterId = chapterIdOverride ?? item.id;
        const activeGroup = groupOverride !== undefined ? groupOverride : item.scanlationGroup;

        const deduplicatedRefresh = createDeduplicatedRefresher(
          () => fetchFreshPages(activeChapterId, providerId).catch(() => null),
          4000
        );

        openRef.current(
          resolved.pages,
          activeChapterId,
          item.label,
          nextItem
            ? {
                label: nextItem.label,
                load: () => void readChapterAt(targetList, nextIdx, activeProvider),
              }
            : null,
          {
            dataSaverUrls: resolved.dataSaverPages,
            expiresAt: resolved.expiresAt,
            scanlationGroup: activeGroup,
            scanlationGroupUrl: chapterIdOverride ? null : item.scanlationGroupUrl,
            providerLabel: `${activeProvider.displayName} · ${activeProvider.sourceName}`,
            attributionUrl: activeProvider.attributionUrl,
            prevChapter: prevItem
              ? {
                  label: prevItem.label,
                  load: () => void readChapterAt(targetList, prevIdx, activeProvider),
                }
              : null,
            alternateEdition: nativeAlt
              ? {
                  label: nativeAlt.scanlationGroup
                    ? `Try ${nativeAlt.scanlationGroup} edition`
                    : 'Try alternate edition',
                  load: () =>
                    void readChapterAt(
                      targetList,
                      i,
                      activeProvider,
                      nativeAlt.id,
                      nativeAlt.scanlationGroup
                    ),
                }
              : altItem
                ? {
                    label: altItem.scanlationGroup
                      ? `Try ${altItem.scanlationGroup} edition`
                      : 'Try alternate edition',
                    load: () => void readChapterAt(targetList, altIdx, activeProvider),
                  }
                : null,
            switchProvider: nextProviderCandidate
              ? {
                  label: `Switch to ${nextProviderCandidate.displayName} (${nextProviderCandidate.sourceName})`,
                  load: () => {
                    targetChapterNumberRef.current = item.chapter ?? null;
                    setOffset(0);
                    setProviderId(nextProviderCandidate.id);
                  },
                }
              : null,
            refreshPages: deduplicatedRefresh,
          }
        );

        setStatus('');
        try {
          localStorage.setItem(key, activeChapterId);
          localStorage.setItem(key + ':offset', String(offset));
        } catch {}
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setStatus(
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

  useEffect(() => {
    const controller = new AbortController();
    setList([]);
    setFilter('');
    setBusy(false);
    setMore(false);
    setUnavailableEmpty(false);
    setStatus('Finding English chapters…');

    const params = new URLSearchParams({ title, offset: String(offset) });
    if (providerId !== 'mangadex') params.set('provider', providerId);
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
          throw new Error(data?.error || 'Could not reach MangaDex.');
        }
        return data;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data.list)) throw new Error('Could not reach MangaDex.');
        const nextProvider = data.provider?.displayName
          ? data.provider
          : {
              displayName: 'Tsukuyo',
              sourceName: 'MangaDex',
              attributionUrl: 'https://mangadex.org',
            };
        setProviderInfo(nextProvider);
        if (Array.isArray(data.availableProviders)) {
          setAvailableProviders(data.availableProviders);
          const enabledIds = new Set(
            data.availableProviders.map((p: { id: string }) => p.id)
          );
          if (!enabledIds.has(providerId) && providerId !== 'mangadex') {
            setProviderId('mangadex');
            try {
              localStorage.removeItem(key + ':provider');
            } catch {}
            return;
          }
        }
        setList(data.list);
        setTotalChapters(typeof data.total === 'number' ? data.total : data.list.length);
        setMore(Boolean(data.more));

        if (!data.list.length) {
          setUnavailableEmpty(true);
          setStatus('');
          return;
        }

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
          void readChapterAt(data.list, initialIdx, nextProvider);
        } else {
          setStatus('');
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setStatus(err instanceof Error && err.message ? err.message : 'Could not reach MangaDex.');
        }
      });

    return () => {
      controller.abort();
      readAbortRef.current?.abort();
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
    readChapterAt,
  ]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const filteredIndices = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return list.map((_, i) => i);
    return list
      .map((item, i) => ({ item, i }))
      .filter(
        ({ item }) =>
          item.label.toLowerCase().includes(q) ||
          (item.scanlationGroup?.toLowerCase().includes(q) ?? false)
      )
      .map(({ i }) => i);
  }, [list, filter]);

  const selectedItem = list[index];

  return (
    <div className="space-y-3">
      {/* Consolidated Sticky Reader Toolbar (smoothly tucks away on downward scroll) */}
      <div
        className={`sticky top-0 z-30 -mx-2 bg-bg px-2 py-2.5 transition-all duration-200 border-b border-border ${
          chromeHidden ? '-translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Prev Chapter + Compact Chapter Selector + Next Chapter */}
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {list.length > 0 ? (
              <>
                <button
                  type="button"
                  aria-label="Previous chapter"
                  title="Previous chapter"
                  disabled={busy || index <= 0}
                  onClick={() => void readChapterAt(list, index - 1, providerInfo)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={drawerOpen}
                  aria-label="Select chapter"
                  disabled={busy}
                  onClick={() => setDrawerOpen(true)}
                  className="inline-flex min-h-9 min-w-0 max-w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink transition-colors hover:border-accent sm:max-w-md"
                >
                  <span className="truncate">{selectedItem?.label ?? 'Select chapter'}</span>
                  <ChevronDown size={13} className="shrink-0 text-muted" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  aria-label="Next chapter"
                  title="Next chapter"
                  disabled={busy || index + 1 >= list.length}
                  onClick={() => void readChapterAt(list, index + 1, providerInfo)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </>
            ) : (
              <span className="text-xs text-muted">
                <a
                  href={providerInfo.attributionUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors hover:text-accent"
                >
                  {providerInfo.displayName} · {providerInfo.sourceName}
                </a>
              </span>
            )}
          </div>

          {/* Right: Source Switcher (if >1 enabled) + Provider / Group Credit + Settings & Immersive */}
          <div className="flex shrink-0 items-center gap-2.5">
            {availableProviders.length > 1 && (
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
                className="min-h-8 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink focus:border-accent focus:outline-none"
              >
                {availableProviders.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName} ({p.sourceName})
                  </option>
                ))}
              </select>
            )}

            <div className="hidden items-center gap-1.5 text-[11px] text-muted md:flex">
              <a
                href={providerInfo.attributionUrl}
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-accent"
              >
                {providerInfo.displayName} · {providerInfo.sourceName}
              </a>
              {selectedItem?.scanlationGroup && (
                <>
                  <span aria-hidden="true" className="text-border">·</span>
                  {selectedItem.scanlationGroupUrl ? (
                    <a
                      href={selectedItem.scanlationGroupUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="max-w-[10rem] truncate transition-colors hover:text-accent"
                    >
                      {selectedItem.scanlationGroup}
                    </a>
                  ) : (
                    <span className="max-w-[10rem] truncate">{selectedItem.scanlationGroup}</span>
                  )}
                </>
              )}
            </div>

            {toolbarRightSlot}
          </div>
        </div>
      </div>

      {/* Thoughtfully Designed Official Externally-Hosted Chapter State */}
      {selectedItem?.externalUrl && (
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

      {/* Thoughtfully Designed Unavailable-Chapters Empty State with Official Alternatives */}
      {unavailableEmpty && (
        <section
          aria-label="Chapters unavailable"
          className="mx-auto my-8 max-w-xl space-y-5 border-y border-border py-8 text-center"
        >
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <BookOpen size={13} className="text-accent" aria-hidden="true" />
              <span>{providerInfo.displayName} · {providerInfo.sourceName}</span>
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Chapters aren&apos;t hosted here
            </h2>
            <p className="mx-auto max-w-md text-xs leading-relaxed text-muted">
              English chapters for <span className="text-ink">{title}</span> are not currently
              available on {providerInfo.sourceName}. You can read through official platforms or
              open your own local chapter images.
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
            {availableProviders.find((p) => p.id !== providerId) && (() => {
              const altProv = availableProviders.find((p) => p.id !== providerId)!;
              return (
                <button
                  type="button"
                  onClick={() => {
                    targetChapterNumberRef.current = selectedItem?.chapter ?? null;
                    setOffset(0);
                    setProviderId(altProv.id);
                  }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-4 py-1.5 font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  <span>Try {altProv.displayName} ({altProv.sourceName})</span>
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

      {/* Transient Loading / Error Status Strip */}
      {status && !unavailableEmpty && (
        <div className="flex items-center justify-center gap-2 py-6 text-center text-xs text-muted">
          <p role="status">{status}</p>
          {(status.startsWith('Could') ||
            status.includes('rate limit') ||
            status.includes('timed out')) && (
            <button
              type="button"
              className="font-medium text-accent underline hover:text-ink"
              onClick={() => setRetry((n) => n + 1)}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Searchable Chapter Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-label="Chapters"
          className="fixed inset-0 z-[120] flex justify-start bg-black/55"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="flex h-full w-full max-w-sm flex-col border-r border-border bg-surface text-ink shadow-cozy-lg">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-baseline gap-2">
                <h2 className="font-display text-base font-semibold tracking-tight text-ink">
                  Chapters
                </h2>
                <span className="text-xs tabular-nums text-muted">
                  {totalChapters || list.length}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close chapters"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-elevated hover:text-ink"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="border-b border-border px-4 py-3">
              <div className="relative flex items-center">
                <Search
                  size={14}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 text-muted"
                />
                <input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Find chapter, title, or group…"
                  aria-label="Filter chapters"
                  className="min-h-9 w-full rounded-lg border border-border bg-bg pl-9 pr-3 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 divide-y divide-border overflow-y-auto">
              {filteredIndices.length === 0 ? (
                <p role="status" className="px-5 py-8 text-center text-xs text-muted">
                  No chapters match &ldquo;{filter}&rdquo;.
                </p>
              ) : (
                filteredIndices.map((i) => {
                  const item = list[i];
                  const active = i === index;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => void readChapterAt(list, i, providerInfo)}
                      className={`relative flex w-full items-start justify-between gap-3 px-5 py-3 text-left transition-colors ${
                        active ? 'bg-elevated text-ink' : 'text-ink hover:bg-elevated/60'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 w-[2.5px] rounded-r-full bg-accent"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p
                          className={`truncate text-xs ${
                            active ? 'font-semibold text-accent' : 'font-medium text-ink'
                          }`}
                        >
                          {item.label}
                        </p>
                        {item.scanlationGroup && (
                          <p className="truncate text-[11px] text-muted">
                            {item.scanlationGroup}
                            {item.pageCount ? ` · ${item.pageCount} pages` : ''}
                          </p>
                        )}
                      </div>
                      {item.externalUrl && (
                        <ExternalLink
                          size={12}
                          aria-hidden="true"
                          className="mt-0.5 shrink-0 text-muted"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {(more || offset > 0) && (
              <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs">
                <button
                  type="button"
                  disabled={busy || offset <= 0}
                  onClick={() => setOffset(Math.max(0, offset - 100))}
                  className="font-medium text-accent transition-colors hover:text-ink disabled:opacity-35"
                >
                  Earlier chapters
                </button>
                <button
                  type="button"
                  disabled={busy || !more}
                  onClick={() => setOffset(offset + 100)}
                  className="font-medium text-accent transition-colors hover:text-ink disabled:opacity-35"
                >
                  More chapters
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
