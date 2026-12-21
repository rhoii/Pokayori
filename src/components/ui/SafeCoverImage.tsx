'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  defaultArtworkSizes,
  resolveArtworkSrcSet,
  resolveArtworkUrl,
  type ArtworkVariant,
} from '@/lib/utils/artwork';
import type { MediaType } from './MediaTypeBadge';

interface SafeCoverImageProps {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  mediaType?: MediaType;
  className?: string;
  priority?: boolean;
  variant?: ArtworkVariant;
  sizes?: string;
}

const POSTER_PALETTES: Record<
  MediaType,
  { bg: string; stripe: string; label: string }
> = {
  movie: {
    bg: 'from-[#2e2018] via-[#1c1512] to-[#120e0c]',
    stripe: 'border-amber-500/40 text-amber-300/90',
    label: 'CINEMA',
  },
  tv: {
    bg: 'from-[#261d30] via-[#1a1521] to-[#110e15]',
    stripe: 'border-violet-400/40 text-violet-300/90',
    label: 'SERIES',
  },
  anime: {
    bg: 'from-[#2f1f18] via-[#1e1512] to-[#130e0d]',
    stripe: 'border-orange-500/40 text-orange-300/90',
    label: 'ANIME',
  },
  manga: {
    bg: 'from-[#1a2820] via-[#151e19] to-[#0f1411]',
    stripe: 'border-emerald-500/40 text-emerald-300/90',
    label: 'MANGA',
  },
  manhwa: {
    bg: 'from-[#18242e] via-[#141c24] to-[#0e1318]',
    stripe: 'border-sky-500/40 text-sky-300/90',
    label: 'MANHWA',
  },
};

export function SafeCoverImage(props: SafeCoverImageProps) {
  // Reset the attempt state when a recycled card receives a different image.
  return <CoverImage key={JSON.stringify([props.src, props.fallbackSrc, props.variant])} {...props} />;
}

function CoverImage({
  src,
  fallbackSrc,
  alt,
  mediaType = 'anime',
  className = '',
  priority = false,
  variant = 'poster',
  sizes,
}: SafeCoverImageProps) {
  const resolvedSrc = resolveArtworkUrl(src, variant);
  const srcSet = resolveArtworkSrcSet(src, variant);
  const resolvedSizes = srcSet ? (sizes ?? defaultArtworkSizes(variant)) : undefined;
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  const [useFallback, setUseFallback] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const handleFailure = useCallback(() => {
    if (!useFallback && resolvedSrc && !useOriginal && src && (src !== resolvedSrc || srcSet)) {
      setLoaded(false);
      setUseOriginal(true);
    } else if (!useFallback && resolvedSrc && fallbackSrc && fallbackSrc !== src) {
      setLoaded(false);
      setUseFallback(true);
    } else {
      setFailed(true);
    }
  }, [useFallback, resolvedSrc, useOriginal, src, srcSet, fallbackSrc]);

  useEffect(() => {
    setFailed(false);
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [resolvedSrc, useOriginal, useFallback]);

  useEffect(() => {
    const image = imgRef.current;
    if (!image || loaded || failed) return;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const start = () => { timeout ??= setTimeout(handleFailure, 15000); };
    // Lazy images should receive their timeout only once they enter view.
    const observer = !priority && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) { start(); observer?.disconnect(); }
      }, { rootMargin: '300px' })
      : null;
    if (observer) observer.observe(image);
    else start();
    return () => { observer?.disconnect(); clearTimeout(timeout); };
  }, [loaded, failed, priority, handleFailure]);

  if ((!resolvedSrc && !fallbackSrc) || failed) {
    const palette = POSTER_PALETTES[mediaType];
    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative flex flex-col justify-between overflow-hidden bg-gradient-to-b p-4 ${palette.bg} ${className}`}
      >
        {/* Subtle editorial frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-md border border-white/10"
        />
        <div className="relative flex items-center justify-between">
          <span
            className={`border-b pb-0.5 text-[9px] font-semibold tracking-[0.2em] ${palette.stripe}`}
          >
            {palette.label}
          </span>
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent/70" />
        </div>

        <div className="relative my-auto py-2">
          <span className="line-clamp-4 block font-display text-base font-semibold leading-snug tracking-tight text-[#f2ebe1]">
            {alt}
          </span>
        </div>

        <div className="relative flex items-center justify-between text-[9px] tracking-widest text-[#f2ebe1]/45">
          <span>POKAYORI</span>
          <span>EDITION</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-elevated ${className}`}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="pk-shimmer pointer-events-none absolute inset-0 bg-elevated"
        />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={useFallback ? fallbackSrc! : useOriginal ? (src ?? resolvedSrc ?? undefined) : (resolvedSrc ?? fallbackSrc ?? undefined)}
        srcSet={useOriginal || useFallback || !resolvedSrc ? undefined : srcSet}
        sizes={useOriginal || useFallback || !resolvedSrc ? undefined : resolvedSizes}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : undefined}
        onLoad={() => setLoaded(true)}
        onError={handleFailure}
        className={`h-full w-full object-cover transition-[opacity,transform] duration-300 ease-out ${
          loaded ? 'scale-100 opacity-100' : 'scale-[1.02] opacity-0'
        }`}
      />
    </div>
  );
}
