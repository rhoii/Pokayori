export type PageLoadStatus = 'idle' | 'queued' | 'loading' | 'retrying' | 'loaded' | 'failed';

export interface PageLoadEntry {
  status: PageLoadStatus;
  attempt: number;
  src: string | null;
  errorReason: string | null;
  startedAt: number;
  isLandscape?: boolean;
}

/**
 * Selects which page indices should be actively loading, respecting a strict
 * concurrency ceiling (`maxConcurrent`) while prioritizing the current page
 * and immediate upcoming pages ahead of distant pages.
 */
export function selectNextPagesToLoad(params: {
  totalPages: number;
  currentPageIndex: number;
  entries: Record<number, PageLoadEntry>;
  requestedIndices: Set<number>;
  maxConcurrent?: number;
  lookahead?: number;
}): number[] {
  const {
    totalPages,
    currentPageIndex,
    entries,
    requestedIndices,
    maxConcurrent = 4,
    lookahead = 4,
  } = params;

  let activeCount = 0;
  for (let i = 0; i < totalPages; i++) {
    const st = entries[i]?.status;
    if (st === 'loading' || st === 'retrying') {
      activeCount += 1;
    }
  }

  const slots = Math.max(0, maxConcurrent - activeCount);
  if (slots === 0) return [];

  // Build priority candidate list: current page, upcoming lookahead, previous 1 page, then any requested visible pages
  const candidates: number[] = [];
  const seen = new Set<number>();

  const pushCandidate = (idx: number) => {
    if (idx < 0 || idx >= totalPages || seen.has(idx)) return;
    seen.add(idx);
    const st = entries[idx]?.status ?? 'idle';
    if (st === 'idle' || st === 'queued') {
      candidates.push(idx);
    }
  };

  for (let offset = 0; offset <= lookahead; offset++) {
    pushCandidate(currentPageIndex + offset);
  }
  pushCandidate(currentPageIndex - 1);

  // Sort remaining requested (viewport-observed) indices by distance from current page
  const extras = [...requestedIndices]
    .filter((idx) => !seen.has(idx))
    .sort((a, b) => Math.abs(a - currentPageIndex) - Math.abs(b - currentPageIndex));
  for (const idx of extras) {
    pushCandidate(idx);
  }

  return candidates.slice(0, slots);
}

/**
 * Deduplicates simultaneous manifest refresh calls so multiple pages failing
 * at the same time only trigger a single MangaDex At-Home refresh request.
 */
export function createDeduplicatedRefresher<T>(
  fn: () => Promise<T | null>,
  minIntervalMs = 4000
): () => Promise<T | null> {
  let inFlight: Promise<T | null> | null = null;
  let lastResult: T | null = null;
  let lastCompletedAt = 0;

  return () => {
    if (inFlight) return inFlight;
    if (lastResult && Date.now() - lastCompletedAt < minIntervalMs) {
      return Promise.resolve(lastResult);
    }
    inFlight = fn()
      .then((res) => {
        if (res) {
          lastResult = res;
          lastCompletedAt = Date.now();
        }
        return res;
      })
      .catch(() => null)
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
}

/**
 * Best-effort MangaDex@Home delivery report (only sent for *.mangadex.network).
 */
export function reportAtHomeDelivery(params: {
  url: string;
  success: boolean;
  durationMs: number;
}): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  if (!params.url.includes('.mangadex.network/')) return;
  try {
    void fetch('/api/chapters/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: params.url,
        success: params.success,
        cached: false,
        bytes: 0,
        duration: Math.max(0, Math.round(params.durationMs)),
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore telemetry errors
  }
}
