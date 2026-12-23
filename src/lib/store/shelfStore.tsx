'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import type { CustomList, ShelfEntry, ShelfStatus, StoryItem } from '@/types/story';
import { classifyDisplayCategory } from '@/lib/catalog/classification';
import { PROGRESS_CHANGED } from '@/lib/media/progressEvents';
import { setAnimeRecoveryDismissed } from '@/lib/media/animeProgress';

export const SHELF_STORAGE_KEY = 'pokayori_shelf_v1';

export interface ShelfState {
  version: 1;
  entries: ShelfEntry[];
  customLists: CustomList[];
}

const EMPTY_STATE: ShelfState = {
  version: 1,
  entries: [],
  customLists: [],
};

const VALID_STATUSES = new Set<ShelfStatus>([
  'in_progress',
  'plan_to',
  'completed',
  'paused',
  'dropped',
]);

const VALID_MEDIA = new Set(['movie', 'tv', 'anime', 'manga', 'manhwa']);
const VALID_UNITS = new Set(['min', 'eps', 'ch']);

export function validateShelfPayload(raw: unknown): ShelfState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.entries)) return null;

  const cleanEntries: ShelfEntry[] = [];
  const seenIds = new Set<string>();

  for (const item of obj.entries) {
    if (!item || typeof item !== 'object') return null;
    const e = item as Record<string, unknown>;
    if (
      typeof e.storyId !== 'string' ||
      !e.storyId.trim() ||
      typeof e.title !== 'string' ||
      !VALID_MEDIA.has(String(e.mediaType)) ||
      !VALID_UNITS.has(String(e.unitLabel)) ||
      !VALID_STATUSES.has(e.status as ShelfStatus)
    ) {
      return null;
    }
    if (seenIds.has(e.storyId)) continue;
    seenIds.add(e.storyId);

    const totalUnits =
      typeof e.totalUnits === 'number' && Number.isFinite(e.totalUnits) && e.totalUnits > 0
        ? Math.floor(e.totalUnits)
        : null;
    const rawProgress =
      typeof e.progress === 'number' && Number.isFinite(e.progress)
        ? Math.max(0, Math.floor(e.progress))
        : 0;
    const progress = totalUnits !== null ? Math.min(rawProgress, totalUnits) : rawProgress;

    const rating =
      typeof e.rating === 'number' && e.rating >= 1 && e.rating <= 5
        ? Math.round(e.rating)
        : null;

    cleanEntries.push({
      storyId: e.storyId,
      title: e.title,
      mediaType: e.mediaType as ShelfEntry['mediaType'],
      displayCategory: e.displayCategory === e.mediaType || (e.mediaType === 'anime' && e.displayCategory === 'donghua')
        ? e.displayCategory as ShelfEntry['displayCategory'] : undefined,
      coverImage: typeof e.coverImage === 'string' ? e.coverImage : null,
      unitLabel: e.unitLabel as ShelfEntry['unitLabel'],
      totalUnits,
      finalTotal: e.finalTotal === true,
      progress,
      status: e.status as ShelfStatus,
      rating,
      note: typeof e.note === 'string' ? e.note : '',
      customListIds: Array.isArray(e.customListIds)
        ? e.customListIds.filter((id): id is string => typeof id === 'string')
        : [],
      continueDismissed: e.continueDismissed === true || undefined,
      updatedAt:
        typeof e.updatedAt === 'string' ? e.updatedAt : new Date().toISOString(),
    });
  }

  const cleanLists: CustomList[] = Array.isArray(obj.customLists)
    ? obj.customLists
        .filter(
          (l): l is CustomList =>
            Boolean(l) &&
            typeof l === 'object' &&
            typeof (l as CustomList).id === 'string' &&
            typeof (l as CustomList).name === 'string' &&
            (l as CustomList).name.trim().length > 0
        )
        .map((l) => ({
          id: l.id,
          name: l.name.trim(),
          createdAt: typeof l.createdAt === 'string' ? l.createdAt : new Date().toISOString(),
        }))
    : [];

  return {
    version: 1,
    entries: cleanEntries,
    customLists: cleanLists,
  };
}

interface ShelfContextValue {
  entries: ShelfEntry[];
  customLists: CustomList[];
  mounted: boolean;
  getEntry: (storyId: string) => ShelfEntry | undefined;
  upsertFromStory: (story: StoryItem, initialStatus?: ShelfStatus, options?: { silent?: boolean; inlineFeedback?: boolean }) => boolean;
  syncTotals: (totals: Record<string, { totalUnits: number | null; finalTotal: boolean }>) => void;
  updateStatus: (storyId: string, status: ShelfStatus) => void;
  setProgress: (storyId: string, nextProgress: number) => void;
  incrementProgress: (storyId: string) => void;
  decrementProgress: (storyId: string) => void;
  setRating: (storyId: string, rating: number | null) => void;
  setNote: (storyId: string, note: string) => void;
  removeEntry: (storyId: string, options?: { inlineFeedback?: boolean }) => boolean;
  removeFromContinue: (storyId: string) => void;
  createCustomList: (name: string) => void;
  deleteCustomList: (listId: string) => void;
  toggleItemInList: (storyId: string, listId: string) => void;
  exportShelfJson: () => string;
  importShelfJson: (jsonText: string) => { ok: boolean; error?: string; count?: number };
}

const ShelfContext = createContext<ShelfContextValue | undefined>(undefined);

export function ShelfProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ShelfState>(EMPTY_STATE);
  const stateRef = useRef<ShelfState>(EMPTY_STATE);
  const [mounted, setMounted] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SHELF_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const valid = validateShelfPayload(parsed);
        if (valid) {
          stateRef.current = valid;
          setState(valid);
        }
      }
    } catch {
      // Corrupted localStorage — fall back safely to empty shelf without crashing
      setState(EMPTY_STATE);
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    const reloadShelf = (event: StorageEvent) => {
      if (event.key !== null && event.key !== SHELF_STORAGE_KEY) return;
      try {
        const raw = localStorage.getItem(SHELF_STORAGE_KEY);
        const next = raw ? validateShelfPayload(JSON.parse(raw)) : null;
        if (next) { stateRef.current = next; setState(next); }
      } catch {}
    };
    window.addEventListener('storage', reloadShelf);
    return () => window.removeEventListener('storage', reloadShelf);
  }, []);

  const persist = useCallback((updater: (prev: ShelfState) => ShelfState, inlineFeedback = false): boolean => {
    const next = updater(stateRef.current);
    if (next === stateRef.current) return true;
    try {
      window.localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify(next));
    } catch {
      if (!inlineFeedback) showToast({ message: 'Could not save My Shelf. Please try again.', tone: 'error' });
      return false;
    }
    stateRef.current = next;
    setState(next);
    return true;
  }, [showToast]);

  const syncTotals = useCallback((totals: Record<string, { totalUnits: number | null; finalTotal: boolean }>) => {
    persist(prev => {
      const entries = prev.entries.map(entry => {
        const release = totals[entry.storyId];
        if (!release) return entry;
        const { totalUnits, finalTotal } = release;
        // Never reduce saved progress when a franchise is split into seasons.
        if ((totalUnits === entry.totalUnits && finalTotal === entry.finalTotal) ||
            (totalUnits !== null && entry.progress > totalUnits)) return entry;
        return { ...entry, totalUnits, finalTotal };
      });
      return entries.every((entry, index) => entry === prev.entries[index]) ? prev : { ...prev, entries };
    });
  }, [persist]);

  const getEntry = useCallback(
    (storyId: string) => stateRef.current.entries.find((e) => e.storyId === storyId),
    []
  );

  const setContinueDismissed = useCallback((storyId: string, dismissed: boolean) => {
    return persist(prev => {
      if (!prev.entries.some(e => e.storyId === storyId && Boolean(e.continueDismissed) !== dismissed)) return prev;
      return { ...prev, entries: prev.entries.map(e => e.storyId === storyId ? { ...e, continueDismissed: dismissed || undefined } : e) };
    });
  }, [persist]);

  useEffect(() => {
    const onPlayback = (event: Event) => {
      const storyId = (event as CustomEvent<string | undefined>).detail;
      if (storyId && stateRef.current.entries.some(e => e.storyId === storyId && e.continueDismissed)) {
        setContinueDismissed(storyId, false);
      }
    };
    window.addEventListener(PROGRESS_CHANGED, onPlayback);
    return () => window.removeEventListener(PROGRESS_CHANGED, onPlayback);
  }, [setContinueDismissed]);

  const removeFromContinue = useCallback((storyId: string) => {
    const entry = stateRef.current.entries.find(e => e.storyId === storyId);
    if (!entry || entry.continueDismissed) return;
    if (setContinueDismissed(storyId, true)) {
      showToast({ message: `Removed from Continue: ${entry.title}`, actionLabel: 'Undo',
        onAction: () => { setContinueDismissed(storyId, false); } });
    }
  }, [setContinueDismissed, showToast]);

  const restoreEntry = useCallback((entry: ShelfEntry, index: number) => {
    if (stateRef.current.entries.some(e => e.storyId === entry.storyId)) return;
    if (persist(prev => ({
      ...prev,
      entries: [...prev.entries.slice(0, index), entry, ...prev.entries.slice(index)],
    }))) {
      if (entry.mediaType === 'anime') setAnimeRecoveryDismissed(entry.storyId, false);
      showToast({ message: `Restored to My Shelf: ${entry.title}`, tone: 'success' });
    }
  }, [persist, showToast]);

  const removeEntry = useCallback((storyId: string, options?: { inlineFeedback?: boolean }) => {
    const index = stateRef.current.entries.findIndex(e => e.storyId === storyId);
    if (index < 0) return true;
    const entry = stateRef.current.entries[index];
    if (persist(prev => ({ ...prev, entries: prev.entries.filter(e => e.storyId !== storyId) }), options?.inlineFeedback)) {
      if (entry.mediaType === 'anime') setAnimeRecoveryDismissed(storyId, true);
      if (!options?.inlineFeedback) showToast({
        message: `Removed from My Shelf: ${entry.title}`,
        actionLabel: 'Undo',
        onAction: () => restoreEntry(entry, index),
      });
      return true;
    }
    return false;
  }, [persist, showToast, restoreEntry]);

  const upsertFromStory = useCallback(
    (story: StoryItem, initialStatus: ShelfStatus = 'plan_to', options?: { silent?: boolean; inlineFeedback?: boolean }) => {
      const existing = stateRef.current.entries.find(e => e.storyId === story.id);
      if (existing) {
        // Playback can update an existing entry without announcing another addition.
        if (existing.status !== initialStatus || existing.displayCategory !== classifyDisplayCategory(story)) {
          return persist(prev => ({
            ...prev,
            entries: prev.entries.map(e => e.storyId === story.id
              ? { ...e, displayCategory: classifyDisplayCategory(story), status: initialStatus, updatedAt: new Date().toISOString() }
              : e),
          }), options?.inlineFeedback);
        }
        return true;
      }
      const entry: ShelfEntry = {
        storyId: story.id,
        title: story.title,
        mediaType: story.mediaType,
        displayCategory: classifyDisplayCategory(story),
        coverImage: story.coverImage,
        unitLabel: story.unitLabel,
        totalUnits: story.totalUnits,
        finalTotal: story.status === 'completed',
        progress: initialStatus === 'completed' && story.totalUnits ? story.totalUnits : 0,
        status: initialStatus,
        rating: null,
        note: '',
        customListIds: [],
        updatedAt: new Date().toISOString(),
      };
      if (persist(prev => ({ ...prev, entries: [entry, ...prev.entries] }), options?.inlineFeedback)) {
        if (story.mediaType === 'anime') setAnimeRecoveryDismissed(story.id, false);
        if (!options?.silent && !options?.inlineFeedback) showToast({
          message: `Added to My Shelf: ${story.title}`,
          tone: 'success',
          actionLabel: 'Undo',
          onAction: () => removeEntry(story.id),
        });
        return true;
      }
      return false;
    },
    [persist, showToast, removeEntry]
  );

  const updateStatus = useCallback(
    (storyId: string, status: ShelfStatus) => {
      persist((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.storyId !== storyId) return e;
          const progress =
            status === 'completed' && e.totalUnits !== null ? e.totalUnits : e.progress;
          return { ...e, status, progress, updatedAt: new Date().toISOString() };
        }),
      }));
    },
    [persist]
  );

  const setProgress = useCallback(
    (storyId: string, rawNext: number) => {
      if (!Number.isFinite(rawNext)) return;
      persist((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.storyId !== storyId) return e;
          const clamped = Math.max(0, Math.floor(rawNext));
          const nextProgress = e.totalUnits !== null ? Math.min(clamped, e.totalUnits) : clamped;
          const nextStatus: ShelfStatus =
            e.finalTotal && e.totalUnits !== null && nextProgress >= e.totalUnits
              ? 'completed'
              : nextProgress > 0 && e.status === 'plan_to'
                ? 'in_progress'
                : e.status === 'completed' && e.totalUnits !== null && nextProgress < e.totalUnits
                  ? 'in_progress'
                  : e.status;
          return {
            ...e,
            progress: nextProgress,
            status: nextStatus,
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [persist]
  );

  const incrementProgress = useCallback(
    (storyId: string) => {
      persist((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.storyId !== storyId) return e;
          const nextProgress =
            e.totalUnits !== null ? Math.min(e.progress + 1, e.totalUnits) : e.progress + 1;
          const nextStatus: ShelfStatus =
            e.finalTotal && e.totalUnits !== null && nextProgress >= e.totalUnits
              ? 'completed'
              : e.status === 'plan_to'
                ? 'in_progress'
                : e.status;
          return {
            ...e,
            progress: nextProgress,
            status: nextStatus,
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [persist]
  );

  const decrementProgress = useCallback(
    (storyId: string) => {
      persist((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.storyId !== storyId) return e;
          const nextProgress = Math.max(0, e.progress - 1);
          const nextStatus: ShelfStatus =
            e.status === 'completed' && e.totalUnits !== null && nextProgress < e.totalUnits
              ? 'in_progress'
              : e.status;
          return {
            ...e,
            progress: nextProgress,
            status: nextStatus,
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [persist]
  );

  const setRating = useCallback(
    (storyId: string, rating: number | null) => {
      const clamped = rating === null ? null : Math.min(5, Math.max(1, Math.round(rating)));
      persist((prev) => ({
        ...prev,
        entries: prev.entries.map((e) =>
          e.storyId === storyId
            ? { ...e, rating: clamped, updatedAt: new Date().toISOString() }
            : e
        ),
      }));
    },
    [persist]
  );

  const setNote = useCallback(
    (storyId: string, note: string) => {
      persist((prev) => ({
        ...prev,
        entries: prev.entries.map((e) =>
          e.storyId === storyId ? { ...e, note, updatedAt: new Date().toISOString() } : e
        ),
      }));
    },
    [persist]
  );

  const createCustomList = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const newList: CustomList = {
        id: `list-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: trimmed,
        createdAt: new Date().toISOString(),
      };
      if (!persist((prev) => ({
        ...prev,
        customLists: [...prev.customLists, newList],
      }))) return;
      showToast(`Created list "${trimmed}"`);
    },
    [persist, showToast]
  );

  const deleteCustomList = useCallback(
    (listId: string) => {
      if (!persist((prev) => ({
        ...prev,
        customLists: prev.customLists.filter((l) => l.id !== listId),
        entries: prev.entries.map((e) => ({
          ...e,
          customListIds: e.customListIds.filter((id) => id !== listId),
        })),
      }))) return;
      showToast('Deleted custom list');
    },
    [persist, showToast]
  );

  const toggleItemInList = useCallback(
    (storyId: string, listId: string) => {
      persist((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.storyId !== storyId) return e;
          const exists = e.customListIds.includes(listId);
          return {
            ...e,
            customListIds: exists
              ? e.customListIds.filter((id) => id !== listId)
              : [...e.customListIds, listId],
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [persist]
  );

  const exportShelfJson = useCallback(() => {
    return JSON.stringify(state, null, 2);
  }, [state]);

  const importShelfJson = useCallback(
    (jsonText: string): { ok: boolean; error?: string; count?: number } => {
      try {
        const parsed = JSON.parse(jsonText);
        const valid = validateShelfPayload(parsed);
        if (!valid) {
          return { ok: false, error: 'Invalid Pokayori shelf backup format.' };
        }
        if (!persist(() => valid)) return { ok: false, error: 'Could not save My Shelf. Please try again.' };
        return { ok: true, count: valid.entries.length };
      } catch {
        return { ok: false, error: 'File is not valid JSON.' };
      }
    },
    [persist]
  );

  return (
    <ShelfContext.Provider
      value={{
        entries: state.entries,
        customLists: state.customLists,
        mounted,
        getEntry,
        syncTotals,
        upsertFromStory,
        updateStatus,
        setProgress,
        incrementProgress,
        decrementProgress,
        setRating,
        setNote,
        removeEntry,
        removeFromContinue,
        createCustomList,
        deleteCustomList,
        toggleItemInList,
        exportShelfJson,
        importShelfJson,
      }}
    >
      {children}
    </ShelfContext.Provider>
  );
}

export function useShelf(): ShelfContextValue {
  const ctx = useContext(ShelfContext);
  if (!ctx) {
    throw new Error('useShelf must be used within a ShelfProvider');
  }
  return ctx;
}

export function useOptionalShelf(): ShelfContextValue | null {
  return useContext(ShelfContext) ?? null;
}
