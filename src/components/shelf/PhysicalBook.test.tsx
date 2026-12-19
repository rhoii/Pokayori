import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { ShelfEntry } from '@/types/story';
import { PhysicalBook } from './PhysicalBook';

const entry: ShelfEntry = {
  storyId: 'example', title: 'Example', mediaType: 'manga', coverImage: null,
  unitLabel: 'ch', totalUnits: 20, progress: 3, status: 'in_progress',
  rating: null, note: '', customListIds: [], updatedAt: '2026-01-01',
};

it('shows the actual cover at rest without a floating preview and selects on click', () => {
  const select = vi.fn();
  const { rerender } = render(<PhysicalBook entry={entry} coverUrl="/cover.jpg" onSelect={select} readStorage />);
  const book = screen.getByRole('button', { name: /Example/ });
  expect(book.querySelector('.shelf-book-front')).toBeTruthy();
  expect(book.querySelector('.shelf-book-spine')).toHaveTextContent('Example');
  fireEvent.mouseEnter(book);
  expect(screen.queryByRole('region')).toBeNull();
  fireEvent.mouseLeave(book);
  expect(book.querySelector('.shelf-book-front')).toBeTruthy();
  fireEvent.click(book);
  expect(select).toHaveBeenCalledWith(entry, book, true);
  rerender(<PhysicalBook entry={entry} coverUrl="/cover.jpg" onSelect={select} readStorage selected />);
  expect(book).toHaveAttribute('aria-pressed', 'true');
  expect(book.querySelector('.shelf-book-front')).toBeTruthy();
});
