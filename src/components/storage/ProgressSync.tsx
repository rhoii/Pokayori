'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { mergeProgress, readProgressSnapshot, validProgressSnapshot, type ProgressDocument, type ProgressSnapshot } from '@/lib/persistence/progressSnapshot';
import { notifyProgressChanged } from '@/lib/media/progressEvents';
import { progressRetryDelay, ProgressSyncError, requireProgressResponse } from '@/lib/persistence/progressRetry';

const CACHE = 'pokayori_progress_sync_v1';
const ENDPOINT = '/api/user-progress';

async function requestProgress(options: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try { return await fetch(ENDPOINT, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timeout); }
}

function cached(): ProgressDocument | null {
  try {
    const value = JSON.parse(localStorage.getItem(CACHE) || 'null') as ProgressDocument | null;
    return value && Number.isSafeInteger(value.version) && validProgressSnapshot(value.data) ? value : null;
  } catch { return null; }
}

function same(a: ProgressSnapshot, b: ProgressSnapshot) {
  return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(key => a[key] === b[key]);
}

function applyRemote(before: ProgressSnapshot, after: ProgressSnapshot) {
  let changed = false;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (localStorage.getItem(key) !== (before[key] ?? null) || before[key] === after[key]) continue;
    if (after[key] === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, after[key]);
    changed = true;
  }
  if (changed) {
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    notifyProgressChanged();
  }
  return changed;
}

export function ProgressSync({ children }: { children: ReactNode }) {
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let stopped = false;
    let busy = false;
    let enabled = false;
    let initial = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let scheduledAt = Infinity;
    let notBefore = 0;
    let failures = 0;
    const arm = (delay: number) => {
      if (stopped) return;
      const when = Math.max(Date.now() + delay, notBefore);
      if (timer && scheduledAt <= when) return;
      clearTimeout(timer);
      scheduledAt = when;
      timer = setTimeout(() => {
        timer = undefined;
        scheduledAt = Infinity;
        void sync();
      }, Math.max(0, when - Date.now()));
    };
    const sync = async () => {
      if (busy || stopped) return;
      if (Date.now() < notBefore) { arm(0); return; }
      busy = true;
      try {
        const response = await requestProgress({ cache: 'no-store' });
        requireProgressResponse(response);
        const remote = await response.json() as ProgressDocument;
        if (!Number.isSafeInteger(remote.version) || !validProgressSnapshot(remote.data)) throw new Error('Invalid progress response');
        enabled = true;
        const local = readProgressSnapshot(localStorage);
        const previous = cached();
        const base = remote.version === 0 ? {} : previous?.data ?? {};
        const { data, conflicts } = mergeProgress(base, local, remote.data);
        if (Object.keys(conflicts).length) {
          // Preserve conflicting local values for manual recovery before applying remote changes.
          localStorage.setItem('pokayori_progress_backup_' + Date.now(), JSON.stringify(conflicts));
        }
        let saved = remote;
        if (!same(data, remote.data)) {
          const result = await requestProgress({ method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ version: remote.version, data }) });
          requireProgressResponse(result);
          saved = await result.json() as ProgressDocument;
          if (!Number.isSafeInteger(saved.version) || !validProgressSnapshot(saved.data)) throw new Error('Invalid progress response');
        }
        if (stopped) return;
        const changed = applyRemote(local, saved.data);
        // Readers and players initialize their bookmarks on mount.
        if (initial && changed) setGeneration(value => value + 1);
        localStorage.setItem(CACHE, JSON.stringify(saved));
        failures = 0;
        notBefore = Date.now() + 15000;
      } catch (error) {
        enabled = false;
        failures += 1;
        const delay = progressRetryDelay(failures,
          error instanceof ProgressSyncError ? error.status : undefined,
          error instanceof ProgressSyncError ? error.retryAfter : undefined);
        notBefore = Date.now() + delay;
        clearTimeout(timer);
        timer = undefined;
        scheduledAt = Infinity;
        arm(delay);
      } finally {
        busy = false;
        initial = false;
        if (!stopped) arm(failures ? Math.max(0, notBefore - Date.now()) : 15000);
      }
    };
    const schedule = () => {
      arm(2000);
    };
    const leave = () => {
      if (!enabled) return;
      try {
        const previous = cached();
        if (!previous) return;
        const data = readProgressSnapshot(localStorage);
        if (same(data, previous.data)) return;
        const body = JSON.stringify({ version: previous.version, data });
        // Browsers limit keepalive requests to roughly 64 KB. Larger saves retry on return.
        if (new TextEncoder().encode(body).length < 60000) {
          void fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
        }
      } catch {}
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') leave(); else void sync(); };
    void sync();
    window.addEventListener('pokayori:progress-changed', schedule);
    window.addEventListener('storage', schedule);
    window.addEventListener('pagehide', leave);
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true; clearTimeout(timer);
      window.removeEventListener('pokayori:progress-changed', schedule);
      window.removeEventListener('storage', schedule);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  return <Fragment key={generation}>{children}</Fragment>;
}
