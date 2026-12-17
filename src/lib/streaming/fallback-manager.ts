import type {
  FallbackAttempt,
  ResolvedStreamingResult,
  StreamingProvider,
  StreamingRequest,
  StreamingResponse,
} from './types';
import { StreamingCache } from './cache';
import { ProviderHealthMonitor } from './health-monitor';
import { normalizeStreamingResponse } from './source-normalizer';
import { getStreamingConfig } from './config';
import { StreamingError, sanitizeErrorMessage } from './errors';

export async function resolveWithFallback(
  providers: StreamingProvider[],
  request: StreamingRequest,
  cache: StreamingCache,
  healthMonitor: ProviderHealthMonitor,
  signal?: AbortSignal,
  options?: { overallDeadlineMs?: number; providerTimeoutMs?: number }
): Promise<ResolvedStreamingResult> {
  const cfg = getStreamingConfig();
  const attempts: FallbackAttempt[] = [];
  const attemptedProviders = new Set<string>();
  const overallDeadlineMs = options?.overallDeadlineMs ?? cfg.overallDeadlineMs;
  const maxProviderTimeoutMs = options?.providerTimeoutMs ?? cfg.providerTimeoutMs;
  const deadline = Date.now() + overallDeadlineMs;

  if (providers.length === 0) {
    return {
      ok: false,
      response: null,
      attempts,
      error: 'No streaming providers are enabled for this format.',
      errorCode: 'ALL_PROVIDERS_FAILED',
    };
  }

  // Order providers: preferredProvider first (if requested), then healthy non-cooldown providers by priority
  const ordered = [...providers].sort((a, b) => {
    if (request.preferredProvider) {
      if (a.id === request.preferredProvider) return -1;
      if (b.id === request.preferredProvider) return 1;
    }
    const aCool = healthMonitor.isInCooldown(a.id) ? 1 : 0;
    const bCool = healthMonitor.isInCooldown(b.id) ? 1 : 0;
    if (aCool !== bCool) return aCool - bCool;
    return a.priority - b.priority;
  });

  for (const provider of ordered) {
    if (signal?.aborted) {
      return { ok: false, response: null, attempts, error: 'Request cancelled.' };
    }

    // Never attempt the same provider twice in one fallback cycle
    if (attemptedProviders.has(provider.id)) continue;
    attemptedProviders.add(provider.id);

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      attempts.push({
        provider: provider.id,
        ok: false,
        latencyMs: 0,
        sourceCount: 0,
        error: 'Overall streaming startup deadline reached.',
        errorCode: 'PROVIDER_TIMEOUT',
      });
      break;
    }

    // Respect cooldown unless the user explicitly selected this provider
    if (
      provider.id !== request.preferredProvider &&
      healthMonitor.isInCooldown(provider.id)
    ) {
      attempts.push({
        provider: provider.id,
        ok: false,
        latencyMs: 0,
        sourceCount: 0,
        error: 'Temporarily cooling down after recent failures.',
        errorCode: 'PROVIDER_UNAVAILABLE',
      });
      continue;
    }

    const cacheKey = cache.buildKey(provider.id, request);
    const cached = cache.get(cacheKey);
    if (cached) {
      attempts.push({
        provider: provider.id,
        ok: true,
        latencyMs: 0,
        sourceCount: cached.sources.length,
      });
      return { ok: true, response: cached, attempts, fromCache: true };
    }

    const started = Date.now();
    const controller = new AbortController();
    const budgetMs = Math.max(50, Math.min(maxProviderTimeoutMs, remainingMs));
    const timeout = setTimeout(() => controller.abort(), budgetMs);
    const onParentAbort = () => controller.abort();
    signal?.addEventListener('abort', onParentAbort, { once: true });

    try {
      const raw: StreamingResponse = await cache.dedupe(cacheKey, () =>
        provider.getSources(request, controller.signal)
      );
      const normalized = normalizeStreamingResponse(raw);
      const latencyMs = Date.now() - started;

      if (normalized.sources.length > 0 || normalized.embedUrl) {
        healthMonitor.recordSuccess(provider.id, latencyMs);
        cache.set(cacheKey, normalized, cfg.cacheTtlMs);
        attempts.push({
          provider: provider.id,
          ok: true,
          latencyMs,
          sourceCount: normalized.sources.length,
        });
        return { ok: true, response: normalized, attempts, fromCache: false };
      }

      const emptyMsg = 'No playable streams returned.';
      healthMonitor.recordFailure(provider.id, emptyMsg, latencyMs);
      attempts.push({
        provider: provider.id,
        ok: false,
        latencyMs,
        sourceCount: 0,
        error: emptyMsg,
        errorCode: 'NO_HLS_SOURCES',
      });
    } catch (err) {
      const latencyMs = Date.now() - started;
      const message = sanitizeErrorMessage(err);
      const errorCode =
        err instanceof StreamingError
          ? err.code
          : err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError')
            ? 'PROVIDER_TIMEOUT'
            : 'UPSTREAM_ERROR';
      healthMonitor.recordFailure(provider.id, message, latencyMs);
      attempts.push({
        provider: provider.id,
        ok: false,
        latencyMs,
        sourceCount: 0,
        error: message,
        errorCode,
      });
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onParentAbort);
    }
  }

  return {
    ok: false,
    response: null,
    attempts,
    error: "We couldn't load a stream from any available provider right now.",
    errorCode: 'ALL_PROVIDERS_FAILED',
  };
}
