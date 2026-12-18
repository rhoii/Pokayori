export interface StreamingConfig {
  cacheTtlMs: number;
  maxCacheEntries: number;
  providerTimeoutMs: number;
  overallDeadlineMs: number;
  cooldownMs: number;
  failureThreshold: number;
  rateLimitPerMinute: number;
  bingebangEnabled: boolean;
  cineproEnabled: boolean;
  animeHlsEnabled: boolean;
  miruroHlsEnabled: boolean;
}

function readPositiveInt(envValue: string | undefined, fallback: number, min: number, max: number): number {
  if (!envValue) return fallback;
  const parsed = Number.parseInt(envValue, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function readBoolean(envValue: string | undefined, fallback: boolean): boolean {
  if (envValue === undefined || envValue === '') return fallback;
  const norm = envValue.trim().toLowerCase();
  if (norm === '0' || norm === 'false' || norm === 'off' || norm === 'no') return false;
  if (norm === '1' || norm === 'true' || norm === 'on' || norm === 'yes') return true;
  return fallback;
}

export function getStreamingConfig(): StreamingConfig {
  return {
    cacheTtlMs: readPositiveInt(process.env.STREAMING_CACHE_TTL_MS, 5 * 60 * 1000, 10_000, 30 * 60 * 1000),
    maxCacheEntries: readPositiveInt(process.env.STREAMING_MAX_CACHE_ENTRIES, 200, 20, 1000),
    providerTimeoutMs: readPositiveInt(process.env.STREAMING_PROVIDER_TIMEOUT_MS, 10_000, 2_000, 40_000),
    overallDeadlineMs: readPositiveInt(process.env.STREAMING_OVERALL_DEADLINE_MS, 30_000, 5_000, 60_000),
    cooldownMs: readPositiveInt(process.env.STREAMING_COOLDOWN_MS, 2 * 60 * 1000, 10_000, 15 * 60 * 1000),
    failureThreshold: readPositiveInt(process.env.STREAMING_FAILURE_THRESHOLD, 3, 1, 10),
    rateLimitPerMinute: readPositiveInt(process.env.STREAMING_RATE_LIMIT_PER_MIN, 60, 10, 600),
    bingebangEnabled: readBoolean(process.env.BINGEBANG_ENABLED, true),
    // CinePro Core upstream scrapers currently return 0 live sources; opt-in via CINEPRO_ENABLED=true when recovered
    cineproEnabled: readBoolean(process.env.CINEPRO_ENABLED, false),
    animeHlsEnabled: readBoolean(process.env.ANIME_HLS_ENABLED, true),
    miruroHlsEnabled: readBoolean(process.env.MIRURO_HLS_ENABLED, true),
  };
}
