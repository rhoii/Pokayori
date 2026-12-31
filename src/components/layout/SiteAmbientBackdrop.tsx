'use client';

import React, { useEffect, useRef, useState } from 'react';
import { getAmbientBackdrop, subscribeAmbientBackdrop } from '@/lib/store/ambientBackdrop';
import { resolveArtworkUrl } from '@/lib/utils/artwork';

const SMALL_W = 24;
const SMALL_H = 14;
const CANVAS_W = 96;
const CANVAS_H = 54;

function normalizeAmbientUrl(url: string | null): string | null {
  if (!url) return null;
  return resolveArtworkUrl(url, 'thumbnail') ?? url;
}

function drawSoftAmbient(canvas: HTMLCanvasElement, img: HTMLImageElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return false;

  // Object-cover crop into tiny offscreen buffer first (fast hardware downsample = natural blur)
  const off = document.createElement('canvas');
  off.width = SMALL_W;
  off.height = SMALL_H;
  const offCtx = off.getContext('2d');
  if (!offCtx) return false;

  const targetRatio = SMALL_W / SMALL_H;
  const srcRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (srcRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) * 0.25;
  }

  offCtx.imageSmoothingEnabled = true;
  offCtx.imageSmoothingQuality = 'high';
  offCtx.drawImage(img, sx, sy, sw, sh, 0, 0, SMALL_W, SMALL_H);

  // Upscale once onto 96x54 display canvas with warm Pokayori bookshop grading (runs once per hero switch, 0ms on scroll)
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  try {
    ctx.filter = 'blur(5px) saturate(1.14) sepia(0.26) brightness(0.56) contrast(1.06)';
  } catch {
    // Fallback without ctx.filter: the 24x14 -> 96x54 bilinear stretch is already velvety smooth
  }
  ctx.drawImage(off, -6, -4, CANVAS_W + 12, CANVAS_H + 8);
  try {
    ctx.filter = 'none';
  } catch {
    // noop
  }
  // Subtle warm amber bookshop glaze so bright or cool covers harmonize with Pokayori's palette
  ctx.fillStyle = 'rgba(229, 154, 82, 0.08)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  return true;
}

export function SiteAmbientBackdrop() {
  const [activeUrl, setActiveUrl] = useState<string | null>(() =>
    normalizeAmbientUrl(getAmbientBackdrop())
  );
  const [activeSlot, setActiveSlot] = useState<0 | 1 | null>(null);
  const slotRef = useRef<0 | 1 | null>(null);
  const canvas0Ref = useRef<HTMLCanvasElement | null>(null);
  const canvas1Ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const apply = (nextRaw: string | null) => {
      const next = normalizeAmbientUrl(nextRaw);
      setActiveUrl((current) => (current === next ? current : next));
    };

    apply(getAmbientBackdrop());
    return subscribeAmbientBackdrop(apply);
  }, []);

  useEffect(() => {
    if (!activeUrl) return;
    let cancelled = false;

    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (cancelled) return;
      const nextSlot: 0 | 1 = slotRef.current === 0 ? 1 : 0;
      const targetCanvas = nextSlot === 0 ? canvas0Ref.current : canvas1Ref.current;
      if (!targetCanvas) return;
      if (drawSoftAmbient(targetCanvas, img)) {
        slotRef.current = nextSlot;
        setActiveSlot(nextSlot);
      }
    };
    img.src = activeUrl;

    return () => {
      cancelled = true;
    };
  }, [activeUrl]);

  return (
    <div aria-hidden="true" className="site-ambient-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="site-ambient-fallback absolute inset-0" />
      <canvas
        ref={canvas0Ref}
        width={CANVAS_W}
        height={CANVAS_H}
        className={`site-ambient-canvas absolute inset-0 h-full w-full ${
          activeSlot === 0 ? 'is-visible' : ''
        }`}
      />
      <canvas
        ref={canvas1Ref}
        width={CANVAS_W}
        height={CANVAS_H}
        className={`site-ambient-canvas absolute inset-0 h-full w-full ${
          activeSlot === 1 ? 'is-visible' : ''
        }`}
      />
      <div className="site-ambient-veil absolute inset-0" />
    </div>
  );
}
