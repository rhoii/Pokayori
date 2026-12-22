'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent, MouseEvent, DragEvent, RefObject } from 'react';

export function useContinueDrag() {
  const rail = useRef<HTMLDivElement>(null);
  const gesture = useRef({ id: -1, active: false, moved: false, x: 0, start: 0, latest: 0,
    last: 0, time: 0, velocity: 0, frame: 0, max: 0 });

  useEffect(() => () => {
    if (gesture.current.frame) cancelAnimationFrame(gesture.current.frame);
  }, []);

  function stopFrame() {
    const state = gesture.current;
    if (state.frame) cancelAnimationFrame(state.frame);
    state.frame = 0;
  }

  function restore() {
    const el = rail.current;
    if (el) {
      delete el.dataset.dragging;
      el.style.scrollSnapType = '';
      el.style.scrollBehavior = '';
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const el = event.currentTarget;
    if ((event.target as HTMLElement).closest('input, textarea, select, button')) return;
    stopFrame();
    restore();
    Object.assign(gesture.current, { id: event.pointerId, active: true, moved: false,
      x: event.clientX, latest: event.clientX, last: event.clientX, start: el.scrollLeft,
      time: performance.now(), velocity: 0, max: Math.max(0, el.scrollWidth - el.clientWidth) });
    // Capture on the original target until dragging starts, so ordinary links still click.
    (event.target as Element).setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = gesture.current;
    const el = event.currentTarget;
    if (!state.active || event.pointerId !== state.id) return;
    state.latest = event.clientX;
    if (!state.moved && Math.abs(state.latest - state.x) < 6) return;
    if (!state.moved) {
      state.moved = true;
      el.dataset.dragging = 'true';
      el.style.scrollSnapType = 'none';
      el.style.scrollBehavior = 'auto';
      el.setPointerCapture?.(state.id);
    }
    const now = performance.now();
    const dt = Math.max(4, now - state.time);
    state.velocity = (state.latest - state.last) / dt;
    state.last = state.latest;
    state.time = now;
    if (!state.frame) state.frame = requestAnimationFrame(() => {
      state.frame = 0;
      el.scrollLeft = Math.max(0, Math.min(state.max, state.start - (state.latest - state.x)));
    });
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const state = gesture.current;
    if (!state.active || event.pointerId !== state.id) return;
    state.active = false;
    stopFrame();
    if (!state.moved) return;
    const el = event.currentTarget;
    el.scrollLeft = Math.max(0, Math.min(state.max, state.start - (state.latest - state.x)));
    // Continue briefly after release; snapping resumes once the glide settles.
    let velocity = performance.now() - state.time > 80 ? 0 : Math.max(-2, Math.min(2, state.velocity));
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) velocity = 0;
    let last = performance.now();
    const glide = (now: number) => {
      const dt = Math.min(32, Math.max(1, now - last));
      last = now;
      const next = Math.max(0, Math.min(state.max, el.scrollLeft - velocity * dt));
      el.scrollLeft = next;
      velocity *= Math.pow(.82, dt / 16);
      if (Math.abs(velocity) < .08 || next === 0 || next === state.max) {
        state.frame = 0;
        restore();
      } else state.frame = requestAnimationFrame(glide);
    };
    if (Math.abs(velocity) >= .08) state.frame = requestAnimationFrame(glide);
    else restore();
  }

  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (gesture.current.moved && event.detail !== 0) {
      event.preventDefault();
      event.stopPropagation();
      gesture.current.moved = false;
    }
  }

  function cancel() {
    stopFrame();
    gesture.current.active = false;
    gesture.current.moved = false;
    restore();
  }

  return { rail, cancel, dragProps: { onPointerDown, onPointerMove, onPointerUp: finish,
    onPointerCancel: finish, onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) finish(event);
    }, onClickCapture,
    onDragStart: (event: DragEvent<HTMLDivElement>) => event.preventDefault() } };
}

export function useContinueEdges(rail: RefObject<HTMLDivElement | null>, count: number) {
  const [edges, setEdges] = useState({ left: false, right: false });
  const previous = useRef(edges);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const update = () => {
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft < el.scrollWidth - el.clientWidth - 2;
      if (previous.current.left === left && previous.current.right === right) return;
      previous.current = { left, right };
      setEdges(previous.current);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(el);
    window.addEventListener('resize', update);
    return () => { el.removeEventListener('scroll', update); observer?.disconnect(); window.removeEventListener('resize', update); };
  }, [rail, count]);
  return edges;
}

export function useContinueStart(rail: RefObject<HTMLDivElement | null>, hasCards: boolean) {
  useLayoutEffect(() => {
    const el = rail.current;
    if (!hasCards || !el) return;
    let frame = 0;
    const reset = () => {
      delete el.dataset.interacted;
      el.scrollLeft = 0;
      cancelAnimationFrame(frame);
      // History restoration can run after layout effects on back/forward navigation.
      frame = requestAnimationFrame(() => {
        if (!el.dataset.interacted) el.scrollLeft = 0;
        frame = requestAnimationFrame(() => { if (!el.dataset.interacted) el.scrollLeft = 0; });
      });
    };
    const enable = () => { el.dataset.interacted = 'true'; };
    reset();
    el.addEventListener('pointerdown', enable, { passive: true });
    el.addEventListener('touchstart', enable, { passive: true });
    el.addEventListener('wheel', enable, { passive: true });
    el.addEventListener('keydown', enable);
    window.addEventListener('pageshow', reset);
    window.addEventListener('popstate', reset);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointerdown', enable);
      el.removeEventListener('touchstart', enable);
      el.removeEventListener('wheel', enable);
      el.removeEventListener('keydown', enable);
      window.removeEventListener('pageshow', reset);
      window.removeEventListener('popstate', reset);
    };
  }, [rail, hasCards]);
}
