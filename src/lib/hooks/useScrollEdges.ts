'use client';

import { useCallback, useEffect, useState, type RefObject } from 'react';

const EDGE_TOLERANCE_PX = 2;

export function useScrollEdges<T extends HTMLElement>(ref: RefObject<T | null>, deps: readonly unknown[] = []) {
  const [edges, setEdges] = useState({ canScrollLeft: false, canScrollRight: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) {
      setEdges((prev) =>
        !prev.canScrollLeft && !prev.canScrollRight
          ? prev
          : { canScrollLeft: false, canScrollRight: false }
      );
      return;
    }
    const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    const canScrollLeft = maxScrollLeft > EDGE_TOLERANCE_PX && el.scrollLeft > EDGE_TOLERANCE_PX;
    const canScrollRight = maxScrollLeft > EDGE_TOLERANCE_PX && el.scrollLeft < maxScrollLeft - EDGE_TOLERANCE_PX;
    setEdges((prev) =>
      prev.canScrollLeft === canScrollLeft && prev.canScrollRight === canScrollRight
        ? prev
        : { canScrollLeft, canScrollRight }
    );
  }, [ref]);

  useEffect(() => {
    const el = ref.current;
    update();
    if (!el) return;

    el.addEventListener('scroll', update, { passive: true });
    el.addEventListener('scrollend', update, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(update);
      ro.observe(el);
    }

    let mo: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      mo = new MutationObserver(update);
      mo.observe(el, { childList: true });
    }

    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      el.removeEventListener('scrollend', update);
      ro?.disconnect();
      mo?.disconnect();
      window.removeEventListener('resize', update);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [update, ...deps]);

  return edges;
}
