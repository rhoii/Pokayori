'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => void | Promise<void> };
type WebkitDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void | Promise<void> };

export function useMovieTvScreening(enabled: boolean, position: string) {
  const container = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [visible, setVisible] = useState(true);
  const [episodesOpen, setEpisodesOpen] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [loading, setLoading] = useState<'loading' | 'slow' | null>(null);
  const cancelled = useRef(false);
  const playing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeEpisodes = useCallback(() => {
    setEpisodesOpen(false);
    container.current?.querySelector<HTMLButtonElement>('.movie-tv-episode-trigger')?.focus();
  }, []);

  const reveal = useCallback(() => {
    setVisible(true);
    clearTimeout(timer.current);
    if (playing.current) timer.current = setTimeout(() => setVisible(false), 3000);
  }, []);

  const resume = useCallback(() => {
    if (playing.current) return;
    playing.current = true;
    reveal();
  }, [reveal]);

  useEffect(() => {
    if (!enabled) return;
    const sync = () => {
      const doc = document as WebkitDocument;
      const active = (doc.fullscreenElement || doc.webkitFullscreenElement) === container.current;
      setFullscreen(active);
      if (!active) { setEpisodesOpen(false); setVisible(true); }
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      clearTimeout(timer.current);
    };
  }, [enabled]);

  useEffect(() => {
    cancelled.current = false;
    setRemaining(null);
    setEpisodesOpen(false);
  }, [position]);

  const counting = remaining !== null;
  useEffect(() => {
    if (!counting) return;
    const interval = setInterval(() => setRemaining(value => value === null ? null : Math.max(1, value - 1)), 1000);
    return () => clearInterval(interval);
  }, [counting]);

  useEffect(() => {
    if (loading !== 'loading') return;
    const timeout = setTimeout(() => setLoading('slow'), 12000);
    return () => clearTimeout(timeout);
  }, [loading]);

  useEffect(() => {
    if (!fallback) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [fallback]);

  const toggle = useCallback(async () => {
    const doc = document as WebkitDocument;
    if (fallback) { setFallback(false); setEpisodesOpen(false); return; }
    if ((doc.fullscreenElement || doc.webkitFullscreenElement) === container.current) {
      try { await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.()); } catch {}
      return;
    }
    const el = container.current as WebkitElement | null;
    if (!el) return;
    try {
      if (el.requestFullscreen) await el.requestFullscreen();
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      else { setFallback(true); }
    } catch { setFallback(true); }
    reveal();
  }, [fallback, reveal]);

  const active = fullscreen || fallback;
  useEffect(() => {
    if (!active && !episodesOpen) return;
    const onKey = (event: KeyboardEvent) => {
      reveal();
      if (event.key !== 'Escape' || (!episodesOpen && !fallback)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!episodesOpen && fallback) { setFallback(false); return; }
      closeEpisodes();
      reveal();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, episodesOpen, fallback, reveal, closeEpisodes]);

  const tick = useCallback((time: number, duration?: number) => {
    if (cancelled.current || !Number.isFinite(time) || !duration || !Number.isFinite(duration)) return;
    const left = Math.ceil(duration - time);
    setRemaining(left > 0 && left <= 15 ? left : null);
  }, []);
  const cancel = useCallback(() => { cancelled.current = true; setRemaining(null); }, []);
  const startLoading = useCallback(() => setLoading('loading'), []);
  const loaded = useCallback(() => setLoading(null), []);
  const pause = useCallback(() => {
    playing.current = false;
    clearTimeout(timer.current);
    setVisible(true);
    setRemaining(null);
  }, []);
  const canAutoAdvance = useCallback(() => !cancelled.current, []);
  return { container, active, fallback, visible, episodesOpen, setEpisodesOpen, closeEpisodes, remaining,
    loading, startLoading, loaded, toggle, reveal, tick, cancel, canAutoAdvance,
    pause, resume };
}
