'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { StoryCard } from '@/components/catalog/StoryCard';
import { StoryGallery } from '@/components/catalog/StoryGallery';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import { useContinueDrag, useContinueEdges, useContinueStart } from '@/lib/hooks/useContinueDrag';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import { isDiscoveryEligible } from '@/lib/catalog/availability';
import {
  baseTitleKey,
  dedupeCrossProviderStories,
  matchesDisplayCategory,
  type DisplayMediaCategory,
} from '@/lib/catalog/classification';
import { getEpisodeStates } from '@/lib/media/watched';
import { homeContinueEntries, prepareContinueResume, readContinueSignals, type ContinueSignal } from '@/lib/media/homeContinue';
import { PROGRESS_CHANGED } from '@/lib/media/progressEvents';
import { anilistId, providerId } from '@/lib/media/providers';
import {
  buildPersonalizedRecommendations,
  dismissRecommendation,
  getDismissedIds,
  getViewHistory,
  type HistoryEntry,
} from '@/lib/store/personalization';
import { useShelf } from '@/lib/store/shelfStore';
import { formatChapterLabel, formatEpisodeLabel } from '@/lib/utils/sanitize';
import type { MediaType, MoodTag, ShelfEntry, StoryBridge, StoryItem } from '@/types/story';

export interface HydratedBridge extends StoryBridge {
  fromStory: StoryItem;
  toStory: StoryItem;
}

const FORMAT_LABEL: Record<MediaType, string> = {
  movie: 'Film',
  tv: 'Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

type DiscoverTab = 'curated' | DisplayMediaCategory;
type UpdatesFilter = 'all' | DisplayMediaCategory;
type TrendingFilter = 'all' | DisplayMediaCategory;

interface CollectionDef {
  id: string;
  label: string;
  href: string;
  mood?: MoodTag;
  genre?: string;
}

const COLLECTIONS: CollectionDef[] = [
  { id: 'rainy-days', label: 'Rainy Days', href: '/explore?mood=rainy-comfort', mood: 'rainy-comfort' },
  { id: 'late-nights', label: 'Late Nights', href: '/explore?mood=late-night-thriller', mood: 'late-night-thriller' },
  { id: 'slow-burn', label: 'Slow Burn', href: '/explore?mood=slow-burn-cinema', mood: 'slow-burn-cinema' },
  { id: 'feel-good', label: 'Feel Good', href: '/explore?mood=warm-slice-of-life', mood: 'warm-slice-of-life' },
  { id: 'dark-fantasy', label: 'Dark Fantasy', href: '/explore?genre=Fantasy', genre: 'Fantasy' },
  { id: 'slice-of-life', label: 'Slice of Life', href: '/explore?genre=Slice+of+Life', genre: 'Slice of Life' },
  { id: 'psychological', label: 'Psychological', href: '/explore?genre=Psychological', genre: 'Psychological' },
  { id: 'coming-of-age', label: 'Coming of Age', href: '/explore?mood=bittersweet-beauty', mood: 'bittersweet-beauty' },
];

function isWatchable(mediaType: MediaType): boolean {
  return mediaType === 'movie' || mediaType === 'tv' || mediaType === 'anime';
}

function formatContinueDetail(entry: ShelfEntry, mounted: boolean): { label: string; pct: number } {
  const watchable = isWatchable(entry.mediaType);
  const pct =
    entry.totalUnits && entry.totalUnits > 0
      ? Math.min(100, Math.round((entry.progress / entry.totalUnits) * 100))
      : entry.progress > 0
        ? 25
        : 0;

  if (watchable) {
    if (entry.mediaType === 'movie') {
      return {
        label: entry.progress > 0 ? `${entry.progress} min watched` : 'Ready to resume',
        pct,
      };
    }
    const epStates = mounted ? getEpisodeStates(entry.storyId) : {};
    const inProgKey = Object.keys(epStates).find((k) => epStates[k]?.status === 'in_progress');
    if (inProgKey) {
      const [s, ep] = inProgKey.split(':');
      const epPct = epStates[inProgKey]?.progress;
      const pctSuffix = typeof epPct === 'number' && epPct > 0 ? ` · ${Math.round(epPct * 100)}%` : '';
      return { label: `S${s} · Ep ${ep}${pctSuffix}`, pct: typeof epPct === 'number' ? Math.round(epPct * 100) : pct };
    }
    if (entry.progress > 0) {
      return {
        label: entry.totalUnits ? `Episode ${entry.progress} of ${entry.totalUnits}` : `Episode ${entry.progress}`,
        pct,
      };
    }
    return { label: 'Ready to watch', pct: 0 };
  }

  let savedPage = 0;
  if (mounted) {
    try {
      const p = Number(localStorage.getItem(`pokayori:reader:${entry.storyId}:page`) || 0);
      if (p > 1) savedPage = p;
    } catch {
      // Ignore
    }
  }
  const chPart =
    entry.progress > 0
      ? entry.totalUnits
        ? `Ch ${entry.progress} / ${entry.totalUnits}`
        : `Chapter ${entry.progress}`
      : 'Ready to read';

  return {
    label: savedPage > 1 ? `${chPart} · Page ${savedPage}` : chPart,
    pct,
  };
}

function parseReleaseTimestampMs(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  // Treat YYYY-MM-DD as UTC noon so timezone offsets never shift a release date by a day
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00Z` : dateStr;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

function formatReleaseDateLabel(dateStr?: string | null): string | null {
  const ms = parseReleaseTimestampMs(dateStr);
  if (ms === null) return null;
  const diffMs = Date.now() - ms;
  if (diffMs < 0) return null;

  const hasTime = Boolean(dateStr && dateStr.includes('T'));
  if (hasTime) {
    const diffHours = Math.floor(diffMs / 3_600_000);
    if (diffHours < 1) return 'Just released';
    if (diffHours < 24) return `${diffHours} ${diffHours === 1 ? 'hour' : 'hours'} ago`;
  }

  const diffDays = Math.floor(diffMs / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatUpdateUnit(story: StoryItem): string {
  const format = FORMAT_LABEL[story.mediaType];
  if (story.mediaType === 'manga' || story.mediaType === 'manhwa') {
    const label = formatChapterLabel(story.latestChapter ?? story.totalUnits);
    return label ? `${format} · ${label}` : format;
  }
  if (story.mediaType === 'anime' || story.mediaType === 'tv') {
    const label = formatEpisodeLabel(story.latestChapter ?? story.totalUnits);
    return label ? `${format} · ${label}` : format;
  }
  return format;
}

export function HomeClient({
  stories,
  featuredStories,
  bridges,
  trendingIds = [],
  initialLatestUpdates,
}: {
  stories: StoryItem[];
  featuredStories: StoryItem[];
  bridges: HydratedBridge[];
  trendingIds?: string[];
  initialLatestUpdates?: StoryItem[];
}) {
  const { entries, mounted: shelfMounted } = useShelf();

  const [discoverTab, setDiscoverTab] = useState<DiscoverTab>('curated');
  const [trendingFilter, setTrendingFilter] = useState<TrendingFilter>('all');
  const [updatesFilter, setUpdatesFilter] = useState<UpdatesFilter>('all');
  const [showAllMobileUpdates, setShowAllMobileUpdates] = useState(false);
  const [updatesByCategory, setUpdatesByCategory] = useState<Partial<Record<UpdatesFilter, StoryItem[]>>>(() =>
    initialLatestUpdates ? { all: initialLatestUpdates } : {}
  );
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [updatesError, setUpdatesError] = useState<string | null>(null);
  const [updatesRetryTick, setUpdatesRetryTick] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());

  const discoverDrag = useDragScroll<HTMLDivElement>();
  const discoverEdges = useScrollEdges(discoverDrag.rail, [discoverTab]);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [underline, setUnderline] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

  const trendingDrag = useDragScroll<HTMLDivElement>();
  const trendingTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [trendingUnderline, setTrendingUnderline] = useState<{ left: number; width: number }>({ left: 0, width: 0 });
  const updatesDrag = useDragScroll<HTMLDivElement>();
  const bridgeDrag = useDragScroll<HTMLDivElement>();
  const collectionDrag = useDragScroll<HTMLDivElement>();

  useEffect(() => {
    setHistory(getViewHistory());
    setDismissedIds(getDismissedIds());
  }, []);

  // Independent category fetching for Latest Updates when switching tabs
  useEffect(() => {
    if (!initialLatestUpdates) return;
    if (updatesByCategory[updatesFilter]) {
      setUpdatesLoading(false);
      setUpdatesError(null);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setUpdatesLoading(true);
    setUpdatesError(null);

    fetch(`/api/latest-updates?category=${encodeURIComponent(updatesFilter)}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ items?: StoryItem[] }>;
      })
      .then((data) => {
        if (cancelled) return;
        setUpdatesByCategory((prev) => ({ ...prev, [updatesFilter]: data.items ?? [] }));
        setUpdatesLoading(false);
      })
      .catch((err) => {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) return;
        setUpdatesLoading(false);
        setUpdatesError('Unable to load updates right now.');
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [updatesFilter, updatesRetryTick, initialLatestUpdates, updatesByCategory]);

  const galleryStories = (featuredStories.length > 0 ? featuredStories : stories).slice(0, 5);

  const storyById = useMemo(() => {
    const map = new Map<string, StoryItem>();
    for (const s of stories) map.set(s.id, s);
    return map;
  }, [stories]);

  const [continueSignals, setContinueSignals] = useState<ContinueSignal[]>([]);
  const [continueStories, setContinueStories] = useState<Map<string, StoryItem>>(() => new Map());
  const [continueArtwork, setContinueArtwork] = useState<Record<string, string>>({});
  const artworkCache = useRef(new Map<string, { number: number; image?: string | null; fallbackImage?: string | null }[]>());
  useEffect(() => {
    const sync = () => setContinueSignals(readContinueSignals(window.localStorage));
    sync();
    window.addEventListener(PROGRESS_CHANGED, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PROGRESS_CHANGED, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  useEffect(() => {
    const missing = continueSignals.filter(signal => !storyById.has(signal.id) &&
      !continueStories.has(signal.id) && !entries.some(entry => entry.storyId === signal.id));
    if (!missing.length) return;
    const controller = new AbortController();
    void Promise.all(missing.map(async ({ id }) => {
      try {
        const response = await fetch('/api/story/' + encodeURIComponent(id), { signal: controller.signal });
        if (!response.ok) return null;
        const data = await response.json() as { story?: StoryItem };
        return data.story?.id === id ? data.story : null;
      } catch { return null; }
    })).then(found => {
      if (controller.signal.aborted || !found.some(Boolean)) return;
      setContinueStories(previous => {
        const next = new Map(previous);
        for (const story of found) if (story) next.set(story.id, story);
        return next;
      });
    });
    return () => controller.abort();
  }, [continueSignals, storyById, continueStories, entries]);

  // 2. Continue
  const activeShelf = useMemo(
    () => {
      if (!shelfMounted) return [];
      const lookup = new Map([...storyById, ...continueStories]);
      return homeContinueEntries(entries, continueSignals, lookup);
    },
    [entries, shelfMounted, continueSignals, storyById, continueStories]
  );
  const artworkRequests = JSON.stringify(activeShelf.slice(0, 12).flatMap(entry => {
    const signal = continueSignals.find(item => item.id === entry.storyId && item.kind === 'watch');
    if (entry.mediaType !== 'anime' || !signal?.episode) return [];
    const story = storyById.get(entry.storyId) ?? continueStories.get(entry.storyId);
    const ani = anilistId({ id: entry.storyId, mediaType: entry.mediaType });
    const mal = story ? providerId(story) : null;
    if (!ani && !mal) return [];
    const params = new URLSearchParams();
    if (ani) params.set('anilistId', String(ani));
    if (mal) params.set('malId', String(mal));
    return [{ id: entry.storyId, episode: signal.episode, url: '/api/anime/episodes?' + params }];
  }));
  useEffect(() => {
    const requests = JSON.parse(artworkRequests) as { id: string; episode: number; url: string }[];
    if (!requests.length) return;
    const controller = new AbortController();
    void Promise.all(requests.map(async request => {
      try {
        let episodes = artworkCache.current.get(request.url);
        if (!episodes) {
          const response = await fetch(request.url, { signal: controller.signal });
          if (!response.ok) return null;
          const data = await response.json() as { episodes?: typeof episodes };
          episodes = data.episodes ?? [];
          if (controller.signal.aborted) return null;
          artworkCache.current.set(request.url, episodes);
        }
        const episode = episodes.find(item => item.number === request.episode);
        const image = episode?.image || episode?.fallbackImage;
        return image ? [request.id, image] as const : null;
      } catch { return null; }
    })).then(images => {
      if (controller.signal.aborted) return;
      setContinueArtwork(Object.fromEntries(images.filter((image): image is readonly [string, string] => Boolean(image))));
    });
    return () => controller.abort();
  }, [artworkRequests]);

  // 3. Browse
  const hasPersonalization = history.length > 0 || entries.length > 0;

  const discoverTabs = useMemo<{ id: DiscoverTab; label: string }[]>(
    () => [
      { id: 'curated', label: hasPersonalization ? 'For You' : 'Featured' },
      { id: 'movie', label: 'Movies' },
      { id: 'tv', label: 'TV' },
      { id: 'anime', label: 'Anime' },
      { id: 'donghua', label: 'Donghua' },
      { id: 'manga', label: 'Manga' },
      { id: 'manhwa', label: 'Manhwa' },
    ],
    [hasPersonalization]
  );

  const trendingTabs = useMemo<{ id: TrendingFilter; label: string }[]>(
    () => [
      { id: 'all', label: 'All' },
      { id: 'movie', label: 'Movies' },
      { id: 'tv', label: 'TV' },
      { id: 'anime', label: 'Anime' },
      { id: 'donghua', label: 'Donghua' },
      { id: 'manga', label: 'Manga' },
      { id: 'manhwa', label: 'Manhwa' },
    ],
    []
  );

  useLayoutEffect(() => {
    const idx = discoverTabs.findIndex((t) => t.id === discoverTab);
    const btn = tabRefs.current[idx];
    if (btn) setUnderline({ left: btn.offsetLeft, width: btn.offsetWidth });
  }, [discoverTab, discoverTabs]);

  useLayoutEffect(() => {
    const idx = trendingTabs.findIndex((t) => t.id === trendingFilter);
    const btn = trendingTabRefs.current[idx];
    if (btn) setTrendingUnderline({ left: btn.offsetLeft, width: btn.offsetWidth });
  }, [trendingFilter, trendingTabs]);

  const shownPrimary = useMemo(() => {
    const set = new Set<string>();
    for (const g of galleryStories) set.add(g.id);
    for (const e of activeShelf) set.add(e.storyId);
    return set;
  }, [galleryStories, activeShelf]);

  const browseStories = useMemo(() => {
    const eligible = dedupeCrossProviderStories(stories).filter(
      (s) => isDiscoveryEligible(s) && Boolean(s.coverImage)
    );
    const daySeed = Math.floor(Date.now() / 86_400_000);
    const rotateLiveFirst = (pool: StoryItem[], salt: number) => {
      const live = pool.filter((s) => s.source !== 'curated');
      const curated = pool.filter((s) => s.source === 'curated');
      if (live.length > 6) {
        const shift = (daySeed + salt) % live.length;
        return [...live.slice(shift), ...live.slice(0, shift), ...curated];
      }
      return [...live, ...curated];
    };

    if (discoverTab === 'curated') {
      if (hasPersonalization) {
        const recs = buildPersonalizedRecommendations(eligible, history, shownPrimary, 12);
        if (recs.items.length >= 4) return recs.items;
      }
      return rotateLiveFirst(
        eligible.filter((s) => !shownPrimary.has(s.id)),
        0
      ).slice(0, 12);
    }

    const tabSalt = discoverTabs.findIndex((t) => t.id === discoverTab) + 1;
    return rotateLiveFirst(
      eligible.filter((s) => matchesDisplayCategory(s, discoverTab) && !shownPrimary.has(s.id)),
      tabSalt * 3
    ).slice(0, 12);
  }, [discoverTab, discoverTabs, hasPersonalization, stories, history, shownPrimary]);

  // 4. Trending (Genuine trending order per category, never descending average ratings)
  const trendingRankMap = useMemo(() => {
    const map = new Map<string, number>();
    trendingIds.forEach((id, idx) => map.set(id, idx));
    return map;
  }, [trendingIds]);

  const trendingStories = useMemo(() => {
    const usedFranchises = new Set<string>();
    const eligible = dedupeCrossProviderStories(stories).filter(
      (s) =>
        isDiscoveryEligible(s) &&
        !shownPrimary.has(s.id) &&
        matchesDisplayCategory(s, trendingFilter) &&
        Boolean(s.coverImage)
    );

    const ordered = [...eligible].sort((a, b) => {
      const ra = trendingRankMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const rb = trendingRankMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      const aLive = a.source !== 'curated' ? 0 : 1;
      const bLive = b.source !== 'curated' ? 0 : 1;
      return aLive - bLive;
    });

    const dedupedFranchise = ordered.filter((s) => {
      if (s.franchiseId) {
        if (usedFranchises.has(s.franchiseId)) return false;
        usedFranchises.add(s.franchiseId);
      }
      return true;
    });

    return dedupedFranchise.slice(0, 10);
  }, [stories, shownPrimary, trendingFilter, trendingRankMap]);

  // 5. Latest Updates (Use independent category feed when hydrated, or filtered stories in unit tests)
  const latestUpdates = useMemo(() => {
    const cachedList = updatesByCategory[updatesFilter];
    if (cachedList) return cachedList.slice(0, 27);
    if (initialLatestUpdates) return [];

    const now = Date.now();
    return dedupeCrossProviderStories(stories)
      .filter((s) => {
        if (!isDiscoveryEligible(s)) return false;
        if (!matchesDisplayCategory(s, updatesFilter)) return false;
        if (!s.coverImage) return false;
        const ms = parseReleaseTimestampMs(s.releaseDate);
        if (ms !== null && ms > now) return false;
        return Boolean(ms !== null || s.latestChapter);
      })
      .sort((a, b) => {
        const aMs = parseReleaseTimestampMs(a.releaseDate) ?? 0;
        const bMs = parseReleaseTimestampMs(b.releaseDate) ?? 0;
        return bMs - aMs || (b.year ?? 0) - (a.year ?? 0);
      })
      .slice(0, 27);
  }, [updatesByCategory, updatesFilter, initialLatestUpdates, stories]);

  const updateGroups = useMemo(() => {
    const groups: StoryItem[][] = [];
    for (let i = 0; i < latestUpdates.length; i += 9) {
      groups.push(latestUpdates.slice(i, i + 9));
    }
    return groups;
  }, [latestUpdates]);

  const updatesEdges = useScrollEdges(updatesDrag.rail, [
    updatesFilter,
    updatesLoading,
    updateGroups.length,
  ]);

  // 7. Collections (Diverse franchises; prefer titles not already in Story Gallery)
  const hydratedCollections = useMemo(() => {
    const galleryFranchises = new Set<string>(
      galleryStories.map((g) => g.franchiseId).filter((v): v is string => Boolean(v))
    );
    const galleryTitleKeys = new Set<string>(galleryStories.map((g) => baseTitleKey(g.title)));
    const usedFranchises = new Set<string>();
    const usedTitleKeys = new Set<string>();

    return COLLECTIONS.map((col) => {
      const candidates = stories.filter((s) => {
        if (!isDiscoveryEligible(s)) return false;
        if (!s.bannerImage && !s.coverImage) return false;
        if (s.franchiseId && usedFranchises.has(s.franchiseId)) return false;
        if (usedTitleKeys.has(baseTitleKey(s.title))) return false;
        if (col.mood && s.moods.includes(col.mood)) return true;
        if (col.genre && s.genres.some((g) => g.toLowerCase() === col.genre!.toLowerCase())) {
          return true;
        }
        return false;
      });
      const nonGallery = candidates.filter(
        (s) =>
          (!s.franchiseId || !galleryFranchises.has(s.franchiseId)) &&
          !galleryTitleKeys.has(baseTitleKey(s.title))
      );
      const pool = nonGallery.length > 0 ? nonGallery : candidates;
      const match = pool.find((s) => Boolean(s.bannerImage)) ?? pool[0];
      if (!match) return null;
      if (match.franchiseId) usedFranchises.add(match.franchiseId);
      usedTitleKeys.add(baseTitleKey(match.title));
      return {
        ...col,
        artwork: match.bannerImage || match.coverImage,
        mediaType: match.mediaType,
      };
    }).filter((c): c is NonNullable<typeof c> => c !== null);
  }, [stories, galleryStories]);

  // 8. You Might Like (Deduplicate franchises unless matching active progress)
  const recommendations = useMemo(() => {
    const excluded = new Set<string>([
      ...dismissedIds,
      ...entries.map((e) => e.storyId),
      ...shownPrimary,
      ...browseStories.slice(0, 6).map((s) => s.id),
      ...trendingStories.slice(0, 6).map((s) => s.id),
    ]);
    const eligible = dedupeCrossProviderStories(stories).filter(isDiscoveryEligible);
    const rawPool =
      history.length > 0
        ? buildPersonalizedRecommendations(eligible, history, excluded, 12).items
        : eligible
            .filter((s) => !excluded.has(s.id) && Boolean(s.coverImage) && Boolean(s.synopsis))
            .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
            .slice(0, 12);

    const seenFranchises = new Set<string>();
    return rawPool
      .filter((s) => {
        if (s.franchiseId) {
          if (seenFranchises.has(s.franchiseId)) return false;
          seenFranchises.add(s.franchiseId);
        }
        return true;
      })
      .slice(0, 5);
  }, [dismissedIds, entries, shownPrimary, browseStories, trendingStories, history, stories]);

  const spotlight = recommendations[0];
  const supportingPicks = recommendations.slice(1, 5);
  const continueDrag = useContinueDrag();
  const continueEdges = useContinueEdges(continueDrag.rail, activeShelf.length);
  useContinueStart(continueDrag.rail, activeShelf.length > 0);
  const scrollContinue = (direction: -1 | 1) => {
    const rail = continueDrag.rail.current;
    if (!rail) return;
    continueDrag.cancel();
    rail.dataset.interacted = 'true';
    const left = rail.getBoundingClientRect().left;
    const positions = Array.from(rail.children).map(child =>
      child.getBoundingClientRect().left - left + rail.scrollLeft);
    const target = direction > 0
      ? positions.find(position => position > rail.scrollLeft + 2)
      : positions.filter(position => position < rail.scrollLeft - 2).at(-1);
    if (target === undefined) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    rail.scrollTo({ left: target, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <div className="home-page-layout space-y-[var(--section-gap)]">
      {/* 1. STORY GALLERY */}
      <StoryGallery stories={galleryStories} />

      {/* 2. CONTINUE */}
      {activeShelf.length > 0 && (
        <section aria-label="Continue" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <h2 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Continue
            </h2>
            <div className="flex items-center gap-4 sm:gap-5">
              {(continueEdges.left || continueEdges.right) && <div className="hidden items-center gap-2 sm:flex">
                {([-1, 1] as const).map(direction => <button key={direction} type="button"
                  aria-label={direction < 0 ? 'Previous Continue cards' : 'Next Continue cards'}
                  disabled={direction < 0 ? !continueEdges.left : !continueEdges.right}
                  onClick={() => scrollContinue(direction)}
                  className="pk-touch-target inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface/85 text-ink transition-colors hover:border-accent/50 hover:bg-elevated hover:text-accent focus-visible:outline focus-visible:outline-accent disabled:opacity-35 disabled:hover:border-border-subtle disabled:hover:bg-surface/85 disabled:hover:text-ink motion-reduce:transition-none">
                  {direction < 0 ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
                </button>)}
              </div>}
            <Link
              href="/shelf"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-accent"
            >
              <span>My Shelf</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
            </div>
          </div>

          <div ref={continueDrag.rail} {...continueDrag.dragProps} tabIndex={0} role="region" aria-label="Continue cards"
            onKeyDown={event => {
              if (event.target !== event.currentTarget || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
              event.preventDefault();
              scrollContinue(event.key === 'ArrowLeft' ? -1 : 1);
            }}
            className="home-continue-rail no-scrollbar flex cursor-grab select-none items-start gap-4 overflow-x-auto pb-2 focus-visible:outline focus-visible:outline-accent data-[dragging=true]:cursor-grabbing data-[interacted=true]:snap-x data-[interacted=true]:snap-mandatory motion-safe:data-[interacted=true]:scroll-smooth md:gap-5">
            {activeShelf.map((entry) => {
              const catalogStory = storyById.get(entry.storyId);
              const watchable = isWatchable(entry.mediaType);
              const thumb = continueArtwork[entry.storyId] || (watchable
                ? catalogStory?.bannerImage || catalogStory?.coverImage || entry.coverImage
                : catalogStory?.coverImage || entry.coverImage);
              const signal = continueSignals.find(item => item.id === entry.storyId);
              const detail = formatContinueDetail(entry, shelfMounted);
              const percent = signal?.fraction === undefined ? null : Math.min(100, Math.round(signal.fraction * 100));
              const { label, pct } = signal?.kind === 'watch' && signal.episode && entry.mediaType !== 'movie'
                ? {
                    label:
                      (entry.mediaType === 'tv' || (signal.season ?? 1) > 1 ? `S${signal.season} ` : '') +
                      `Ep ${signal.episode}` +
                      (percent && percent > 0 ? ` · ${percent}%` : ''),
                    pct: percent ?? 0,
                  }
                : signal?.kind === 'read' && signal.chapter
                  ? {
                      label: `Ch. ${signal.chapter} · Page ${signal.page}`,
                      pct:
                        signal.fraction === undefined
                          ? detail.pct
                          : Math.min(100, Math.round(signal.fraction * 100)),
                    }
                  : {
                      label: detail.label,
                      pct: detail.pct,
                    };

              return (
                <Link
                  key={entry.storyId}
                  href={storyPath({ id: entry.storyId, title: entry.title }) + '?open=1'}
                  onClick={() => {
                    try { prepareContinueResume(window.localStorage, signal); } catch {}
                  }}
                  draggable={false}
                  className={`group flex shrink-0 snap-start flex-col gap-2 motion-reduce:transition-none ${
                    watchable
                      ? 'w-[288px] sm:w-[302px] lg:w-[312px]'
                      : 'w-[108px] sm:w-[114px] lg:w-[118px]'
                  }`}
                >
                  {watchable ? (
                    <div className="relative h-[162px] w-full overflow-hidden rounded-lg bg-surface sm:h-[170px] lg:h-[176px]">
                      <SafeCoverImage
                        src={thumb}
                        alt={entry.title}
                        mediaType={entry.mediaType}
                        variant="backdrop"
                        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] [&_img]:object-cover [&_img]:object-[center_20%]"
                      />

                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-bg/80 text-ink opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100"
                      >
                        <Play size={13} fill="currentColor" className="translate-x-[0.5px]" />
                      </span>

                      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/35">
                        {pct > 0 && (
                          <div
                            className="h-full bg-accent transition-[width] duration-300"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="continue-book relative h-[162px] w-full rounded-[3px_6px_6px_3px] transition-transform duration-300 ease-out group-hover:-translate-y-1 sm:h-[170px] lg:h-[176px]">
                      <div className="relative h-full w-full overflow-hidden rounded-[inherit] bg-elevated">
                        <SafeCoverImage
                          src={thumb}
                          alt={entry.title}
                          mediaType={entry.mediaType}
                          variant="poster"
                          className="h-full w-full"
                        />
                        <span aria-hidden="true" className="continue-book-spine pointer-events-none absolute inset-y-0 left-0 w-[6px]" />

                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-bg/80 text-ink opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100"
                        >
                          <BookOpen size={13} />
                        </span>

                        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/40">
                          {pct > 0 && (
                            <div
                              className="h-full bg-accent transition-[width] duration-300"
                              style={{ width: `${Math.max(4, pct)}%` }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="min-w-0 space-y-0.5 px-0.5">
                    <p className="line-clamp-1 font-display text-[15px] font-semibold leading-snug tracking-[-0.01em] text-ink transition-colors group-hover:text-accent">
                      {entry.title}
                    </p>
                    <p className="truncate text-xs text-muted tabular-nums">
                      {label}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. BROWSE */}
      <section aria-label="Browse" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-baseline sm:justify-between">
          <div className="flex flex-wrap items-baseline gap-x-7 gap-y-2">
            <h2 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Browse
            </h2>

            <nav
              aria-label="Browse categories"
              role="tablist"
              className="home-category-tabs no-scrollbar relative flex items-center gap-5 overflow-x-auto pb-1"
            >
              {discoverTabs.map((t, idx) => {
                const active = t.id === discoverTab;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setDiscoverTab(t.id);
                      discoverDrag.resetScroll();
                    }}
                    className={`shrink-0 pb-1.5 text-sm font-medium transition-colors ${
                      active ? 'text-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 h-[2px] rounded-full bg-accent transition-all duration-200 ease-out"
                style={{ left: `${underline.left}px`, width: `${underline.width}px` }}
              />
            </nav>
          </div>

          <div className="hidden shrink-0 items-center gap-3.5 sm:inline-flex">
            {(discoverEdges.canScrollLeft || discoverEdges.canScrollRight) && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Scroll left"
                  disabled={!discoverEdges.canScrollLeft}
                  onClick={() => discoverDrag.scroll(-1)}
                  className="pk-touch-target inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface/85 text-ink transition-colors hover:border-accent/50 hover:bg-elevated hover:text-accent focus-visible:outline focus-visible:outline-accent disabled:opacity-35 disabled:hover:border-border-subtle disabled:hover:bg-surface/85 disabled:hover:text-ink"
                >
                  <ChevronLeft size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Scroll right"
                  disabled={!discoverEdges.canScrollRight}
                  onClick={() => discoverDrag.scroll(1)}
                  className="pk-touch-target inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface/85 text-ink transition-colors hover:border-accent/50 hover:bg-elevated hover:text-accent focus-visible:outline focus-visible:outline-accent disabled:opacity-35 disabled:hover:border-border-subtle disabled:hover:bg-surface/85 disabled:hover:text-ink"
                >
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </div>
            )}
            <Link
              href={
                discoverTab === 'curated' || discoverTab === 'donghua'
                  ? '/explore'
                  : `/explore?media=${discoverTab}`
              }
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-accent"
            >
              <span>Explore</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="relative">
          {browseStories.length > 0 ? (
            <div
              ref={discoverDrag.rail}
              {...discoverDrag.dragProps}
              className={`home-poster-rail no-scrollbar flex items-start gap-4 overflow-x-auto pb-2 pt-1 select-none [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] [@media(pointer:coarse)]:snap-x [@media(pointer:coarse)]:snap-proximity md:gap-5 ${
                discoverDrag.dragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {browseStories.map((story) => (
                <div
                  key={story.id}
                  className="home-poster-item w-[43%] shrink-0 snap-start sm:w-[calc((100%-2rem)/3)] md:w-[calc((100%-3.75rem)/4)] lg:w-[calc((100%-5rem)/5)] xl:w-[calc((100%-6.25rem)/6)]"
                >
                  <StoryCard story={story} />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-sm text-muted">
              No titles available in this category right now.
            </p>
          )}
        </div>
      </section>

      {/* 4. TRENDING (Independent category nav + dedicated lower-left bronze numerals) */}
      {(trendingStories.length > 0 || trendingFilter !== 'all') && (
        <section aria-label="Trending" className="space-y-4">
          <div className="flex flex-wrap items-baseline gap-x-7 gap-y-2">
            <h2 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Trending
            </h2>

            <nav
              aria-label="Trending categories"
              role="tablist"
              className="home-category-tabs no-scrollbar relative flex items-center gap-5 overflow-x-auto pb-1"
            >
              {trendingTabs.map((t, idx) => {
                const active = t.id === trendingFilter;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      trendingTabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setTrendingFilter(t.id);
                      trendingDrag.resetScroll();
                    }}
                    className={`shrink-0 pb-1.5 text-sm font-medium transition-colors ${
                      active ? 'text-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 h-[2px] rounded-full bg-accent transition-all duration-200 ease-out"
                style={{ left: `${trendingUnderline.left}px`, width: `${trendingUnderline.width}px` }}
              />
            </nav>
          </div>

          {trendingStories.length > 0 ? (
            <div
              ref={trendingDrag.rail}
              {...trendingDrag.dragProps}
              className={`home-poster-rail home-trending-rail no-scrollbar flex gap-6 overflow-x-auto pb-2 pl-3 pr-8 sm:gap-8 ${
                trendingDrag.dragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {trendingStories.map((story, idx) => {
                const rank = idx + 1;
                return (
                  <div
                    key={story.id}
                    className={`relative w-[54%] max-w-[15rem] shrink-0 sm:w-[35%] md:w-[26%] lg:w-[20.5%] ${
                      rank >= 10 ? 'pl-11 sm:pl-14' : 'pl-8 sm:pl-10'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-14 left-0 z-0 select-none font-display text-[3.4rem] font-semibold leading-none tracking-tighter text-accent/40 sm:text-[4.1rem]"
                    >
                      {rank}
                    </span>
                    <div className="relative z-10">
                      <StoryCard story={story} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-6 text-sm text-muted">
              No trending titles in this category right now.
            </p>
          )}
        </section>
      )}

      {/* 5. LATEST UPDATES (Compact 3x3 desktop / 2x3 tablet / heading-row chevrons) */}
      {(latestUpdates.length > 0 || updatesLoading || updatesError || updatesFilter !== 'all') && (
        <section aria-label="Latest Updates" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-7 gap-y-2">
              <h2 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                Latest Updates
              </h2>

                  <div role="group" aria-label="Filter updates" className="home-update-filters flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'all' as const, label: 'All' },
                  { id: 'anime' as const, label: 'Anime' },
                  { id: 'donghua' as const, label: 'Donghua' },
                  { id: 'tv' as const, label: 'TV' },
                  { id: 'movie' as const, label: 'Movies' },
                  { id: 'manga' as const, label: 'Manga' },
                  { id: 'manhwa' as const, label: 'Manhwa' },
                ]).map((f) => {
                  const active = updatesFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setUpdatesFilter(f.id);
                        setShowAllMobileUpdates(false);
                        updatesDrag.resetScroll();
                      }}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-accent-subtle text-accent'
                          : 'text-muted hover:bg-surface hover:text-ink'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Far-right heading-row carousel navigation (hidden when all results fit) */}
            {updateGroups.length > 1 && !updatesLoading && (
              <div className="hidden items-center gap-1.5 sm:flex">
                <button
                  type="button"
                  aria-label="Previous updates"
                  disabled={!updatesEdges.canScrollLeft}
                  onClick={() => updatesDrag.scroll(-1, true)}
                  className="pk-touch-target flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink transition-colors hover:bg-elevated hover:text-accent disabled:pointer-events-none disabled:opacity-30"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next updates"
                  disabled={!updatesEdges.canScrollRight}
                  onClick={() => updatesDrag.scroll(1, true)}
                  className="pk-touch-target flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink transition-colors hover:bg-elevated hover:text-accent disabled:pointer-events-none disabled:opacity-30"
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {updatesLoading ? (
            <div
              aria-label="Loading updates"
              className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3 xl:gap-x-8 xl:gap-y-5"
            >
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={`upd-skel-${i}`} className="flex items-center gap-4 p-1">
                  <div className="pk-shimmer h-[90px] w-[60px] shrink-0 rounded-lg bg-surface" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="pk-shimmer h-4 w-4/5 rounded bg-surface" />
                    <div className="pk-shimmer h-3 w-1/2 rounded bg-surface" />
                    <div className="pk-shimmer h-3 w-1/3 rounded bg-surface" />
                  </div>
                </div>
              ))}
            </div>
          ) : updatesError ? (
            <div className="flex flex-wrap items-center gap-3 py-6 text-sm text-muted">
              <span>{updatesError}</span>
              <button
                type="button"
                onClick={() => setUpdatesRetryTick((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-elevated hover:text-accent"
              >
                <RotateCcw size={13} aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : updateGroups.length === 0 ? (
            <p className="py-6 text-sm text-muted">No recent updates in this category right now.</p>
          ) : (
            <div
              ref={updatesDrag.rail}
              role="region"
              aria-label="Latest updates"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  updatesDrag.scroll(1, true);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  updatesDrag.scroll(-1, true);
                }
              }}
              {...updatesDrag.dragProps}
              className={`home-updates-rail no-scrollbar flex items-start snap-x snap-mandatory gap-6 overflow-x-auto pb-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent/40 ${
                updatesDrag.dragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {updateGroups.map((group, gIdx) => (
                <div
                  key={`update-group-${gIdx}`}
                  className="home-update-group grid w-full shrink-0 snap-start content-start items-start grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3 xl:gap-x-8 xl:gap-y-5"
                >
                  {group.map((story, itemIndex) => {
                    const watchable = isWatchable(story.mediaType);
                    const unitLine = formatUpdateUnit(story);
                    const timeLine = formatReleaseDateLabel(story.releaseDate);
                    return (
                      <Link
                        key={story.id}
                        href={storyPath(story)}
                        data-mobile-extra={!showAllMobileUpdates && gIdx * 9 + itemIndex >= 5 ? 'true' : undefined}
                        className="home-update-item group flex items-center gap-4 rounded-lg p-1 transition-colors hover:bg-surface/65"
                      >
                        <div className="relative h-[90px] w-[60px] shrink-0 overflow-hidden rounded-lg bg-surface">
                          <SafeCoverImage
                            src={story.coverImage}
                            fallbackSrc={story.coverFallbackImage}
                            alt={story.title}
                            mediaType={story.mediaType}
                            variant="thumbnail"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 flex items-center justify-center bg-black/45 text-[#f8f3ea] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                          >
                            {watchable ? (
                              <Play size={16} fill="currentColor" />
                            ) : (
                              <BookOpen size={16} />
                            )}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="line-clamp-2 font-display text-sm font-semibold leading-snug text-ink transition-colors group-hover:text-accent sm:text-base">
                            {story.title}
                          </p>
                          <p className="truncate text-xs text-muted">{unitLine}</p>
                          {timeLine && <p className="text-xs text-muted/80">{timeLine}</p>}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
          {!updatesLoading && !updatesError && latestUpdates.length > 5 && (
            <button type="button" aria-expanded={showAllMobileUpdates}
              onClick={() => setShowAllMobileUpdates(value => !value)}
              className="inline-flex items-center gap-1 text-sm font-medium text-accent sm:hidden">
              {showAllMobileUpdates ? 'Show fewer updates' : 'View all updates'}
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
        </section>
      )}

      {/* 6. FROM SCREEN TO PAGE */}
      {bridges.length > 0 && (
        <section aria-label="From Screen to Page" className="space-y-4">
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            From Screen to Page
          </h2>

          <div
            ref={bridgeDrag.rail}
            {...bridgeDrag.dragProps}
            className={`home-bridge-rail no-scrollbar flex gap-8 overflow-x-auto pb-2 pr-8 sm:gap-10 ${
              bridgeDrag.dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {bridges.map((b) => {
              const checkpointChapter = b.toCheckpoint.match(/\b(?:Chapter|Ch\.?)\s*(\d+(?:\.\d+)?)\b/i)?.[1];
              const bridgeReadHref =
                storyPath(b.toStory) +
                '?open=1' +
                (checkpointChapter ? `&chapter=${encodeURIComponent(checkpointChapter)}` : '');
              return (
              <div
                key={b.id}
                className="flex shrink-0 items-center gap-4 sm:gap-5"
              >
                <div className="flex shrink-0 items-end">
                  <Link
                    href={storyPath(b.fromStory)}
                    className="relative z-0 h-28 w-[76px] overflow-hidden rounded-md bg-surface shadow-[var(--shadow-sm)] transition-transform duration-200 hover:-translate-y-1"
                  >
                    <SafeCoverImage
                      src={b.fromStory.coverImage}
                      alt={b.fromStory.title}
                      mediaType={b.fromStory.mediaType}
                      className="h-full w-full object-cover"
                    />
                  </Link>
                  <Link
                    href={storyPath(b.toStory)}
                    className="relative z-10 -ml-4 h-32 w-[86px] overflow-hidden rounded-md bg-surface shadow-[0_10px_24px_rgba(0,0,0,0.45)] transition-transform duration-200 hover:-translate-y-1"
                  >
                    <SafeCoverImage
                      src={b.toStory.coverImage}
                      alt={b.toStory.title}
                      mediaType={b.toStory.mediaType}
                      className="h-full w-full object-cover"
                    />
                  </Link>
                </div>

                <div className="w-48 space-y-1 sm:w-52">
                  <Link
                    href={storyPath(b.fromStory)}
                    className="line-clamp-2 font-display text-base font-semibold leading-snug text-ink transition-colors hover:text-accent"
                  >
                    {b.fromStory.title}
                  </Link>
                  <p className="text-xs text-muted">{b.fromCheckpoint}</p>
                  <Link
                    href={bridgeReadHref}
                    className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-accent transition-colors hover:text-accent-hover hover:underline"
                  >
                    <span>{b.toCheckpoint}</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                </div>
              </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. COLLECTIONS */}
      {hydratedCollections.length > 0 && (
        <section aria-label="Collections" className="space-y-4">
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Collections
          </h2>

          <div
            ref={collectionDrag.rail}
            {...collectionDrag.dragProps}
            className={`home-collection-rail no-scrollbar flex gap-4 overflow-x-auto pb-2 pr-8 ${
              collectionDrag.dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {hydratedCollections.map((col) => (
              <Link
                key={col.id}
                href={col.href}
                className="group relative h-36 w-60 shrink-0 overflow-hidden rounded-lg bg-surface sm:h-40 sm:w-72"
              >
                <SafeCoverImage
                  src={col.artwork}
                  alt={col.label}
                  mediaType={col.mediaType}
                  className="h-full w-full object-cover object-[center_24%] transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
                <div
                  aria-hidden="true"
                  style={{
                    background:
                      'linear-gradient(180deg, transparent 35%, rgba(10,8,7,0.88) 100%)',
                  }}
                  className="pointer-events-none absolute inset-0"
                />
                <span className="absolute bottom-3.5 left-4 font-display text-base font-semibold tracking-tight text-[#f8f3ea] drop-shadow-sm">
                  {col.label}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 8. YOU MIGHT LIKE */}
      {spotlight && (
        <section aria-label="You Might Like" className="space-y-4">
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            You Might Like
          </h2>

          <div className="home-recommendations grid grid-cols-1 items-start gap-8 xl:grid-cols-12 xl:gap-10">
            <div className="home-recommendation-spotlight relative flex flex-col gap-5 sm:flex-row xl:col-span-5">
              <Link
                href={storyPath(spotlight)}
                className="aspect-[2/3] w-40 shrink-0 overflow-hidden rounded-lg bg-surface shadow-[var(--shadow-md)] transition-transform duration-300 hover:-translate-y-1 sm:w-44"
              >
                <SafeCoverImage
                  src={spotlight.coverImage}
                  alt={spotlight.title}
                  mediaType={spotlight.mediaType}
                  className="h-full w-full object-cover"
                />
              </Link>

              <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-accent">
                      {FORMAT_LABEL[spotlight.mediaType]}
                      {spotlight.year ? ` · ${spotlight.year}` : ''}
                      {spotlight.rating !== null && spotlight.rating < 9.9
                        ? ` · ★ ${spotlight.rating.toFixed(1)}`
                        : ''}
                    </p>
                    <button
                      type="button"
                      aria-label={`Dismiss ${spotlight.title}`}
                      onClick={() => {
                        dismissRecommendation(spotlight.id);
                        setDismissedIds(getDismissedIds());
                      }}
                      className="pk-touch-target -mr-1.5 flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>

                  <Link href={storyPath(spotlight)}>
                    <h3 className="font-display text-xl font-semibold leading-snug text-ink transition-colors hover:text-accent">
                      {spotlight.title}
                    </h3>
                  </Link>

                  {spotlight.synopsis && (
                    <p className="line-clamp-4 text-[15px] leading-relaxed text-muted">
                      {spotlight.synopsis}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <Link
                    href={storyPath(spotlight) + '?open=1'}
                    className={buttonClasses({ variant: 'primary', size: 'sm' })}
                  >
                    {isWatchable(spotlight.mediaType) ? 'Watch' : 'Read'}
                  </Link>
                  <Link
                    href={storyPath(spotlight)}
                    className="text-xs font-medium text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
                  >
                    View story
                  </Link>
                </div>
              </div>
            </div>

            {supportingPicks.length > 0 && (
              <div className="home-recommendation-grid grid grid-cols-2 gap-4 sm:grid-cols-4 md:gap-5 xl:col-span-7">
                {supportingPicks.map((item) => (
                  <StoryCard key={item.id} story={item} />
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
