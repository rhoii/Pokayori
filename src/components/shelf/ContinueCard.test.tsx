import React from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { ShelfEntry } from '@/types/story';
import { ContinueCard } from './ContinueCard';
import { continueMaterial } from './shelfView';

const entry: ShelfEntry = {
  storyId: 'example', title: 'Example', mediaType: 'manga', coverImage: null,
  unitLabel: 'ch', totalUnits: 20, progress: 5, status: 'in_progress',
  rating: null, note: '', customListIds: [], updatedAt: '2026-01-01',
};

it('keeps material stable and links to the saved story with actual progress', () => {
  render(<ContinueCard entry={entry} coverUrl={null} format="manga" onComplete={() => {}} onRemoveContinue={() => {}} onRemoveShelf={() => {}} />);
  const link = screen.getByRole('link', { name: 'Resume reading Example, Chapter 5, 25%' });
  expect(link).toHaveAttribute('href', '/story/example?open=1');
  expect(link.closest('.shelf-continue-item')).toHaveAttribute('data-material', continueMaterial(entry.storyId));
  expect(continueMaterial(entry.storyId)).toBe(continueMaterial(entry.storyId));
  expect(screen.getByText('Chapter 5 · Manga')).toBeTruthy();
  expect(screen.getByText('25%')).toBeTruthy();
});
