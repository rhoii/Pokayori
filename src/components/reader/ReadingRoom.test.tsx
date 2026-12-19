import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ChapterReader } from './ChapterReader';
import { findChapterIdentity } from './OnlineChapters';
import { getAnimeForChapter, ReadingContinuation } from './ReadingContinuation';
import { loadReaderPrefs, resetReaderPrefs } from '@/lib/manga/readerPrefs';

afterEach(() => { resetReaderPrefs(); });

it('persists fit, spacing and progress preferences', () => {
  render(<ChapterReader storyId="test-room" mediaType="manga" />);
  fireEvent.click(screen.getByLabelText('Reading settings'));
  fireEvent.click(screen.getByRole('button', { name: 'Fit screen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Comfortable' }));
  fireEvent.click(screen.getByLabelText('Reading progress'));
  expect(loadReaderPrefs()).toMatchObject({ fit: 'screen', spacing: 'comfortable', showProgress: false });
});

it('matches chapters across sources without guessing between volumes', () => {
  const list = [
    { id: 'a', label: 'Chapter 1', chapter: '1', volume: '1' },
    { id: 'b', label: 'Chapter 1', chapter: '1', volume: '2' },
    { id: 'c', label: 'Chapter 1.5', chapter: '1.5' },
  ];
  expect(findChapterIdentity(list, '1', '2')).toBe(1);
  expect(findChapterIdentity(list, '1')).toBe(-1);
  expect(findChapterIdentity(list, '1', '3')).toBe(-1);
  expect(findChapterIdentity(list, '1.5')).toBe(2);
});

it('shows only verified episode checkpoints for the matching chapter', () => {
  const entries = [{ targetId: 'anime', targetTitle: 'Anime title', targetCover: null,
    fromCheckpoint: 'Manga Chapter 61 (Vol. 7)', toCheckpoint: 'Anime Season 1 (Ep 28)' }];
  expect(getAnimeForChapter(entries, '61').checkpoint).toBe('Anime Season 1 (Ep 28)');
  expect(getAnimeForChapter(entries, '62').checkpoint).toBeNull();
  const { rerender } = render(<ReadingContinuation entries={entries} chapter="61" />);
  expect(screen.getByRole('link', { name: 'View anime' })).toHaveAttribute('href', '/story/anime?open=1');
  rerender(<ReadingContinuation entries={[]} chapter="61" />);
  expect(screen.queryByLabelText('From Page to Screen')).toBeNull();
});
