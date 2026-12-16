'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CustomList, ShelfEntry, ShelfStatus, StoryItem } from '@/types/story';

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
  toast: string | null;
  clearToast: () => void;
  getEntry: (storyId: string) => ShelfEntry | undefined;
  upsertFromStory: (story: StoryItem, initialStatus?: ShelfStatus) => void;
  syncTotals: (totals: Record<string, { totalUnits: number | null; finalTotal: boolean }>) => void;
  updateStatus: (storyId: string, status: ShelfStatus) => void;
  setProgress: (storyId: string, nextProgress: number) => void;
  incrementProgress: (storyId: string) => void;
  decrementProgress: (storyId: string) => void;
  setRating: (storyId: string, rating: number | null) => void;
  setNote: (storyId: string, note: string) => void;
  removeEntry: (storyId: string) => void;
  undoRemove: () => void;
  canUndoRemove: boolean;
  createCustomList: (name: string) => void;
  deleteCustomList: (listId: string) => void;
  toggleItemInList: (storyId: string, listId: string) => void;
  exportShelfJson: () => string;
  importShelfJson: (jsonText: string) => { ok: boolean; error?: string; count?: number };
}

const ShelfContext = createContext<ShelfContextValue | undefined>(undefined);

export function ShelfProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ShelfState>(EMPTY_STATE);
  const [mounted, setMounted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lastRemoved, setLastRemoved] = useState<ShelfEntry | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => {
      setToast(null);
      setLastRemoved(null);
    }, 4500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SHELF_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const valid = validateShelfPayload(parsed);
        if (valid) {
          setState(valid);
        }
      }
    } catch {
      // Corrupted localStorage — fall back safely to empty shelf without crashing
      setState(EMPTY_STATE);
    }
    setMounted(true);
  }, []);

  const persist = useCallback((updater: (prev: ShelfState) => ShelfState) => {
    setState((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const syncTotals = useCallback((totals: Record<string, { totalUnits: number | null; finalTotal: boolean }>) => {
    persist(prev => ({
      ...prev,
      entries: prev.entries.map(entry => {
        const release = totals[entry.storyId];
        if (!release) return entry;
        const { totalUnits, finalTotal } = release;
        // Never reduce saved progress when a franchise is split into seasons.
        if ((totalUnits === entry.totalUnits && finalTotal === entry.finalTotal) ||
            (totalUnits !== null && entry.progress > totalUnits)) return entry;
        return { ...entry, totalUnits, finalTotal };
      }),
    }));
  }, [persist]);

  const getEntry = useCallback(
    (storyId: string) => state.entries.find((e) => e.storyId === storyId),
    [state.entries]
  );

  const upsertFromStory = useCallback(
    (story: StoryItem, initialStatus: ShelfStatus = 'plan_to') => {
      persist((prev) => {
        const existing = prev.entries.find((e) => e.storyId === story.id);
        const now = new Date().toISOString();
        if (existing) {
          return {
            ...prev,
            entries: prev.entries.map((e) =>
              e.storyId === story.id ? { ...e, status: initialStatus, updatedAt: now } : e
            ),
          };
        }
        const entry: ShelfEntry = {
          storyId: story.id,
          title: story.title,
          mediaType: story.mediaType,
          coverImage: story.coverImage,
          unitLabel: story.unitLabel,
          totalUnits: story.totalUnits,
          finalTotal: story.status === 'completed',
          progress: initialStatus === 'completed' && story.totalUnits ? story.totalUnits : 0,
          status: initialStatus,
          rating: null,
          note: '',
          customListIds: [],
          updatedAt: now,
        };
        return { ...prev, entries: [entry, ...prev.entries] };
      });
      showToast(`Saved "${story.title}" to your shelf`);
    },
    [persist, showToast]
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

  const removeEntry = useCallback(
    (storyId: string) => {
      let removedTitle = '';
      persist((prev) => {
        const target = prev.entries.find((e) => e.storyId === storyId) ?? null;
        if (target) {
          setLastRemoved(target);
          removedTitle = target.title;
        }
        return {
          ...prev,
          entries: prev.entries.filter((e) => e.storyId !== storyId),
        };
      });
      showToast(removedTitle ? `Removed "${removedTitle}" from your shelf` : 'Removed from your shelf');
    },
    [persist, showToast]
  );

  const undoRemove = useCallback(() => {
    if (!lastRemoved) return;
    const restored = lastRemoved;
    setLastRemoved(null);
    persist((prev) => {
      if (prev.entries.some((e) => e.storyId === restored.storyId)) return prev;
      return {
        ...prev,
        entries: [restored, ...prev.entries],
      };
    });
    showToast(`Restored "${restored.title}" to your shelf`);
  }, [lastRemoved, persist, showToast]);

  const createCustomList = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const newList: CustomList = {
        id: `list-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: trimmed,
        createdAt: new Date().toISOString(),
      };
      persist((prev) => ({
        ...prev,
        customLists: [...prev.customLists, newList],
      }));
      showToast(`Created list "${trimmed}"`);
    },
    [persist, showToast]
  );

  const deleteCustomList = useCallback(
    (listId: string) => {
      persist((prev) => ({
        ...prev,
        customLists: prev.customLists.filter((l) => l.id !== listId),
        entries: prev.entries.map((e) => ({
          ...e,
          customListIds: e.customListIds.filter((id) => id !== listId),
        })),
      }));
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
        persist(() => valid);
        showToast(`Imported ${valid.entries.length} stories to your shelf`);
        return { ok: true, count: valid.entries.length };
      } catch {
        return { ok: false, error: 'File is not valid JSON.' };
      }
    },
    [persist, showToast]
  );

  return (
    <ShelfContext.Provider
      value={{
        entries: state.entries,
        customLists: state.customLists,
        mounted,
        toast,
        clearToast: () => setToast(null),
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
        undoRemove,
        canUndoRemove: Boolean(lastRemoved),
        createCustomList,
        deleteCustomList,
        toggleItemInList,
        exportShelfJson,
        importShelfJson,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-pk-pop fixed bottom-20 right-4 z-50 flex items-center gap-3 rounded-xl border border-accent bg-elevated px-4 py-2.5 text-sm font-medium text-ink shadow-cozy md:bottom-6"
        >
          <span>{toast}</span>
          {lastRemoved && (
            <button
              type="button"
              onClick={undoRemove}
              className="rounded-lg bg-accent px-2.5 py-1 text-xs font-semibold text-accent-ink transition-all duration-150 hover:opacity-90 active:scale-95"
            >
              Undo
            </button>
          )}
        </div>
      )}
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
