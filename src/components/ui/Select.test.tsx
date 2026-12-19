import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Select } from './Select';

const OPTIONS = [
  { value: 'all', label: 'All Genres' },
  { value: 'action', label: 'Action' },
  { value: 'drama', label: 'Drama' },
];

describe('Select dropdown positioning, scroll & single-open behavior', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  });

  it('shows grouped season subtitles and selects the correct ID with the keyboard', () => {
    const change = vi.fn();
    render(<Select aria-label="Season" value="a" onValueChange={change} menuWidth={340} options={[
      { value: 'a', label: 'Season 1', description: 'First arc' },
      { value: 'b', label: 'Season 2', description: 'A long official arc title' },
      { value: 'm', label: 'Movie', description: 'Film title', group: 'Movies' },
    ]} />);
    const trigger = screen.getByRole('button', { name: 'Season' });
    fireEvent.click(trigger);
    expect(screen.getByRole('option', { name: /Season 1/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Movies')).toBeInTheDocument();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(change).toHaveBeenCalledWith('b');
  });

  it('anchors below trigger with 6px gap, flips above near bottom, and closes when scrolled behind navbar', () => {
    const onValueChange = vi.fn();
    render(<Select aria-label="Genre" value="all" onValueChange={onValueChange} options={OPTIONS} />);
    const trigger = screen.getByRole('button', { name: 'Genre' });

    let rect = {
      top: 160,
      bottom: 196,
      left: 120,
      right: 220,
      width: 100,
      height: 36,
      x: 120,
      y: 160,
      toJSON: () => ({}),
    };
    trigger.getBoundingClientRect = () => rect as DOMRect;

    fireEvent.click(trigger);
    const listbox = screen.getByRole('listbox', { name: 'Genre' });
    expect(listbox.style.top).toBe('202px');
    expect(listbox.style.left).toBe('120px');

    // Scroll trigger behind sticky 64px navbar -> closes automatically
    rect = { ...rect, top: 20, bottom: 56, y: 20 };
    fireEvent.scroll(window);
    expect(screen.queryByRole('listbox', { name: 'Genre' })).toBeNull();

    // Near bottom of viewport -> flips above trigger
    rect = { ...rect, top: 720, bottom: 756, y: 720 };
    fireEvent.click(trigger);
    const flipped = screen.getByRole('listbox', { name: 'Genre' });
    expect(flipped.style.bottom).toBe(`${800 - (720 - 6)}px`);
  });

  it('allows only one dropdown open at a time and closes on Escape or selection', () => {
    render(
      <div>
        <Select aria-label="First" value="all" onValueChange={vi.fn()} options={OPTIONS} />
        <Select aria-label="Second" value="all" onValueChange={vi.fn()} options={OPTIONS} />
      </div>
    );

    const first = screen.getByRole('button', { name: 'First' });
    const second = screen.getByRole('button', { name: 'Second' });

    const validRect = {
      top: 160,
      bottom: 196,
      left: 120,
      right: 220,
      width: 100,
      height: 36,
      x: 120,
      y: 160,
      toJSON: () => ({}),
    } as DOMRect;
    first.getBoundingClientRect = () => validRect;
    second.getBoundingClientRect = () => validRect;

    fireEvent.click(first);
    expect(screen.getByRole('listbox', { name: 'First' })).toBeTruthy();

    fireEvent.click(second);
    expect(screen.queryByRole('listbox', { name: 'First' })).toBeNull();
    expect(screen.getByRole('listbox', { name: 'Second' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('listbox', { name: 'Second' })).toBeNull();
  });
});
