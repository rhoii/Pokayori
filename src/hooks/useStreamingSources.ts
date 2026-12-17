'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  ProviderSummary,
  ResolvedStreamingResult,
  StreamMediaType,
  StreamingRequest,
} from '@/lib/streaming/types';

export function useStreamingProviders(mediaType: StreamMediaType) {
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/streaming/providers?mediaType=${encodeURIComponent(mediaType)}`, {
        signal,
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { providers?: ProviderSummary[] };
      if (Array.isArray(data.providers)) {
        setProviders(data.providers);
      }
    } catch {
      // Ignore abort / offline errors
    } finally {
      setLoading(false);
    }
  }, [mediaType]);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  return { providers, loading, refresh };
}

export function useStreamingSources(request: StreamingRequest | null) {
  const [result, setResult] = useState<ResolvedStreamingResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!request) {
      setResult(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const isSwitch = result !== null;
    setLoading(!isSwitch);
    setSwitching(isSwitch);

    const params = new URLSearchParams({ mediaType: request.mediaType });
    if (request.tmdbId) params.set('tmdbId', String(request.tmdbId));
    if (request.imdbId) params.set('imdbId', request.imdbId);
    if (request.anilistId) params.set('anilistId', String(request.anilistId));
    if (request.malId) params.set('malId', String(request.malId));
    if (request.title) params.set('title', request.title);
    if (request.season) params.set('season', String(request.season));
    if (request.episode) params.set('episode', String(request.episode));
    if (request.preferredProvider) params.set('preferredProvider', request.preferredProvider);
    if (request.preferredLanguage) params.set('preferredLanguage', request.preferredLanguage);

    fetch(`/api/streaming/sources?${params.toString()}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => res.json() as Promise<ResolvedStreamingResult>)
      .then((data) => {
        setResult(data);
        setLoading(false);
        setSwitching(false);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setResult({
          ok: false,
          response: null,
          attempts: [],
          error: "We couldn't load this stream.",
        });
        setLoading(false);
        setSwitching(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    request?.mediaType,
    request?.tmdbId,
    request?.imdbId,
    request?.anilistId,
    request?.malId,
    request?.title,
    request?.season,
    request?.episode,
    request?.preferredProvider,
    request?.preferredLanguage,
    attempt,
  ]);

  return { result, loading, switching, retry };
}
