import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDragScroll } from './useDragScroll';

class TestPointerEvent extends MouseEvent {
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? '';
  }
}

function Rail({ onOpen }: { onOpen: () => void }) {
  const drag = useDragScroll<HTMLDivElement>();
  return <div ref={drag.rail} {...drag.dragProps} data-testid="rail">
    <a href="#story" onClick={onOpen}>Resume</a>
  </div>;
}

describe('Continue rail drag interactions', () => {
  beforeEach(() => {
    vi.stubGlobal('PointerEvent', TestPointerEvent);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('scrolls with the mouse and suppresses the resulting link click', () => {
    const open = vi.fn();
    render(<Rail onOpen={open} />);
    const rail = screen.getByTestId('rail');
    const link = screen.getByRole('link', { name: 'Resume' });
    fireEvent.pointerDown(link, { pointerType: 'mouse', button: 0, clientX: 100 });
    fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 50 });
    expect(rail.scrollLeft).toBe(50);
    fireEvent.pointerUp(window, { pointerType: 'mouse' });
    fireEvent.click(link);
    expect(open).not.toHaveBeenCalled();
  });

  it('leaves touch scrolling and ordinary link clicks to the browser', () => {
    const open = vi.fn();
    render(<Rail onOpen={open} />);
    const link = screen.getByRole('link', { name: 'Resume' });
    fireEvent.pointerDown(link, { pointerType: 'touch', clientX: 100 });
    fireEvent.pointerMove(window, { pointerType: 'touch', clientX: 50 });
    fireEvent.pointerUp(window, { pointerType: 'touch' });
    expect(screen.getByTestId('rail').scrollLeft).toBe(0);
    fireEvent.click(link);
    expect(open).toHaveBeenCalledOnce();
  });
});
