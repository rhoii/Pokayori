export interface ProviderHealthEntry {
  consecutiveFailures: number;
  cooldownUntil: number;
  lastFailureAt: number | null;
  lastSuccessAt: number | null;
  lastError: string | null;
}

export interface ProviderAttemptDiagnostic {
  provider: string;
  ok: boolean;
  skipped?: boolean;
  durationMs: number;
  code?: string;
  message?: string;
}

const FAILURE_THRESHOLD = 3;
const BASE_COOLDOWN_MS = 60_000; // 1 minute
const MAX_COOLDOWN_MS = 5 * 60_000; // 5 minutes

const healthMap = new Map<string, ProviderHealthEntry>();
const inFlightMap = new Map<string, Promise<unknown>>();

export function resetProviderHealth(): void {
  healthMap.clear();
  inFlightMap.clear();
}

export function getProviderHealth(provider: string): ProviderHealthEntry {
  const existing = healthMap.get(provider);
  if (existing) return existing;
  const fresh: ProviderHealthEntry = {
    consecutiveFailures: 0,
    cooldownUntil: 0,
    lastFailureAt: null,
    lastSuccessAt: null,
    lastError: null,
  };
  healthMap.set(provider, fresh);
  return fresh;
}

export function isProviderCoolingDown(provider: string, now = Date.now()): boolean {
  const entry = healthMap.get(provider);
  return Boolean(entry && entry.cooldownUntil > now);
}

export function recordProviderSuccess(provider: string, now = Date.now()): void {
  healthMap.set(provider, {
    consecutiveFailures: 0,
    cooldownUntil: 0,
    lastFailureAt: healthMap.get(provider)?.lastFailureAt ?? null,
    lastSuccessAt: now,
    lastError: null,
  });
}

export function recordProviderFailure(
  provider: string,
  errorMessage: string,
  now = Date.now()
): ProviderHealthEntry {
  const prev = getProviderHealth(provider);
  const consecutiveFailures = prev.consecutiveFailures + 1;
  let cooldownUntil = prev.cooldownUntil;

  if (consecutiveFailures >= FAILURE_THRESHOLD) {
    const exponent = Math.min(consecutiveFailures - FAILURE_THRESHOLD, 3);
    const duration = Math.min(BASE_COOLDOWN_MS * Math.pow(2, exponent), MAX_COOLDOWN_MS);
    cooldownUntil = now + duration;
  }

  const next: ProviderHealthEntry = {
    consecutiveFailures,
    cooldownUntil,
    lastFailureAt: now,
    lastSuccessAt: prev.lastSuccessAt,
    lastError: errorMessage,
  };
  healthMap.set(provider, next);
  return next;
}

export function getProviderHealthSnapshot(): Record<string, ProviderHealthEntry> {
  return Object.fromEntries(healthMap.entries());
}

/**
 * Coalesces simultaneous identical lookups so duplicate requests share one upstream execution.
 */
export function dedupeInFlight<T>(key: string, factory: () => Promise<T>): Promise<T> {
  const existing = inFlightMap.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = factory().finally(() => {
    inFlightMap.delete(key);
  });
  inFlightMap.set(key, promise);
  return promise;
}

export interface PlayableOptionLike {
  url: string;
  label: string;
  hls?: boolean;
  tracks?: { src: string; label: string }[];
  intro?: { start: number; end: number } | null;
  outro?: { start: number; end: number } | null;
}

/**
 * Validates that resolved media options contain well-formed, safe playable URLs.
 */
export function validateResolvedOptions<T extends PlayableOptionLike>(options: T[]): T[] {
  const seen = new Set<string>();
  const valid: T[] = [];
  for (const opt of options) {
    if (!opt || typeof opt.url !== 'string' || !opt.url.trim()) continue;
    const url = opt.url.trim();
    const isLocalProxy = url.startsWith('/api/hls?') || url.startsWith('/api/cinepro/proxy?');
    const isHttps = /^https:\/\/[^\s]+$/i.test(url);
    if (!isLocalProxy && !isHttps) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    valid.push({
      ...opt,
      url,
      label: typeof opt.label === 'string' && opt.label.trim() ? opt.label.trim() : 'Stream',
    });
  }
  return valid;
}

export function logStreamDiagnostic(event: string, payload: Record<string, unknown>): void {
  if (process.env.NODE_ENV !== 'development') return;
  // Structured dev-only diagnostic log (never leaks secrets)
  console.info(`[pokayori:stream] ${event}`, JSON.stringify(payload));
}
