'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

const DRAG_THRESHOLD_PX = 7;

export function useDragScroll<T extends HTMLElement = HTMLDivElement>() {
  const rail = useRef<T>(null);
  const drag = useRef({
    active: false,
    moved: false,
    startX: 0,
    scrollLeft: 0,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
    rafId: 0,
  });
  const [dragging, setDragging] = useState(false);

  const stopInertia = useCallback(() => {
    if (drag.current.rafId) {
      cancelAnimationFrame(drag.current.rafId);
      drag.current.rafId = 0;
    }
  }, []);

  useEffect(() => stopInertia, [stopInertia]);

  useEffect(() => {
    const prefersReducedMotion = () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const onPointerMove = (e: PointerEvent) => {
      if (!drag.current.active || !rail.current) return;
      const dx = e.clientX - drag.current.startX;
      if (!drag.current.moved && Math.abs(dx) > DRAG_THRESHOLD_PX) {
        drag.current.moved = true;
        setDragging(true);
      }
      if (drag.current.moved) {
        const now = performance.now();
        const dt = Math.max(4, now - drag.current.lastTime);
        const stepDx = e.clientX - drag.current.lastX;
        const instVelocity = (stepDx / dt) * 16.67;
        drag.current.velocity = drag.current.velocity * 0.35 + instVelocity * 0.65;
        drag.current.lastX = e.clientX;
        drag.current.lastTime = now;
        rail.current.style.scrollBehavior = 'auto';
        rail.current.scrollLeft = drag.current.scrollLeft - dx;
      }
    };

    const stopDrag = () => {
      if (!drag.current.active) return;
      drag.current.active = false;
      if (!drag.current.moved) return;

      let velocity = drag.current.velocity;
      let lastFrame = performance.now();
      const glide = (now: number) => {
        if (!rail.current || Math.abs(velocity) < 0.25) {
          if (rail.current) rail.current.style.scrollBehavior = '';
          drag.current.rafId = 0;
          setDragging(false);
          return;
        }
        const frameDt = Math.min(32, Math.max(4, now - lastFrame));
        lastFrame = now;
        rail.current.scrollLeft -= velocity * (frameDt / 16.67);
        velocity *= Math.pow(0.93, frameDt / 16.67);
        drag.current.rafId = requestAnimationFrame(glide);
      };

      if (!prefersReducedMotion() && Math.abs(velocity) >= 0.6) {
        drag.current.rafId = requestAnimationFrame(glide);
      } else {
        if (rail.current) rail.current.style.scrollBehavior = '';
        setDragging(false);
      }

      setTimeout(() => {
        drag.current.moved = false;
      }, 0);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<T>) => {
      // Touch & pen use native browser swiping & momentum
      if (e.pointerType !== 'mouse' || e.button !== 0 || !rail.current) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, input, select, textarea, [role="button"]')) return;
      stopInertia();
      drag.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        scrollLeft: rail.current.scrollLeft,
        lastX: e.clientX,
        lastTime: performance.now(),
        velocity: 0,
        rafId: 0,
      };
    },
    [stopInertia]
  );

  const onClickCapture = useCallback((e: React.MouseEvent<T>) => {
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  const onDragStart = useCallback((e: React.DragEvent<T>) => {
    e.preventDefault();
  }, []);

  const scroll = useCallback(
    (direction: number) => {
      stopInertia();
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      rail.current?.scrollBy({
        left: direction * (rail.current.clientWidth * 0.8),
        behavior: reduced ? 'auto' : 'smooth',
      });
    },
    [stopInertia]
  );

  const resetScroll = useCallback(() => {
    stopInertia();
    if (rail.current) {
      rail.current.scrollLeft = 0;
    }
  }, [stopInertia]);

  return {
    rail,
    dragging,
    scroll,
    resetScroll,
    dragProps: {
      onPointerDown,
      onClickCapture,
      onDragStart,
    },
  };
}
