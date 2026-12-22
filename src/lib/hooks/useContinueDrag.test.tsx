import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useContinueDrag, useContinueStart } from './useContinueDrag';

class Pointer extends MouseEvent {
  pointerType: string;
  pointerId: number;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? 'mouse';
    this.pointerId = init.pointerId ?? 1;
  }
}

function Rail({ open }: { open: () => void }) {
  const drag = useContinueDrag();
  useContinueStart(drag.rail, true);
  return <div ref={drag.rail} {...drag.dragProps} data-testid="rail"><a href="#resume" onClick={open}>Resume</a></div>;
}

describe('Continue dragging', () => {
  let frames: Map<number, FrameRequestCallback>;
  let next: number;
  beforeEach(() => {
    frames = new Map(); next = 0;
    vi.stubGlobal('PointerEvent', Pointer);
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { frames.set(++next, fn); return next; });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });
  afterEach(() => vi.unstubAllGlobals());
  function frame() {
    act(() => { const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(performance.now())); });
  }
  it('tracks slow, fast and reversed movement in one frame and suppresses the click', () => {
    const open = vi.fn(); render(<Rail open={open} />);
    const rail = screen.getByTestId('rail'); const link = screen.getByRole('link');
    Object.defineProperties(rail, { scrollWidth: { value: 1000 }, clientWidth: { value: 300 } });
    const capture = vi.fn(); rail.setPointerCapture = capture; link.setPointerCapture = capture;
    rail.scrollLeft = 200;
    fireEvent.pointerDown(link, { button: 0, clientX: 100 });
    fireEvent.pointerMove(rail, { clientX: 90 }); frame(); expect(rail.scrollLeft).toBe(210);
    expect(rail.style.scrollSnapType).toBe('none');
    fireEvent.pointerMove(rail, { clientX: 20 });
    fireEvent.pointerMove(rail, { clientX: 130 }); frame(); expect(rail.scrollLeft).toBe(170);
    expect(capture).toHaveBeenCalledWith(1);
    fireEvent.pointerUp(rail, { clientX: 130 });
    expect(rail.style.scrollSnapType).toBe('');
    fireEvent.click(link, { detail: 1 }); expect(open).not.toHaveBeenCalled();
  });
  it('keeps touch native and allows ordinary Resume clicks', () => {
    const open = vi.fn(); render(<Rail open={open} />);
    const link = screen.getByRole('link'); const rail = screen.getByTestId('rail');
    fireEvent.pointerDown(link, { pointerType: 'touch', clientX: 100 });
    fireEvent.pointerMove(rail, { pointerType: 'touch', clientX: 20 }); frame();
    expect(rail.scrollLeft).toBe(0); expect(rail.style.scrollSnapType).toBe('');
    fireEvent.pointerUp(rail, { pointerType: 'touch' });
    fireEvent.click(link, { detail: 1 }); expect(open).toHaveBeenCalledOnce();
  });
  it('resets on history restoration and leaves user scrolling alone', () => {
    render(<Rail open={vi.fn()} />);
    const rail = screen.getByTestId('rail');
    rail.scrollLeft = 250;
    fireEvent(window, new Event('pageshow'));
    expect(rail.scrollLeft).toBe(0);
    fireEvent.wheel(rail, { deltaX: 100 });
    rail.scrollLeft = 120;
    frame(); frame();
    expect(rail.scrollLeft).toBe(120);
    fireEvent.popState(window);
    expect(rail.scrollLeft).toBe(0);
    expect(rail.dataset.interacted).toBeUndefined();
  });
});
