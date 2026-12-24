import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { StoryDetailPayload } from '@/types/story';
import { ChapterBrowser } from './ChapterBrowser';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

it('shows the first page while later pages are still loading', async () => {
  let finish!: (response: Response) => void;
  const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({
    list: [{ id: 'first', chapter: '1', title: 'Start', volume: null, label: 'Chapter 1', externalUrl: null }],
    more: true, availableProviders: [],
  })).mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
  vi.stubGlobal('fetch', fetchMock);
  const story = { id: 'early-test', title: 'Early test', mediaType: 'manhwa' } as StoryDetailPayload['story'];
  render(<ChapterBrowser story={story} />);
  await screen.findByText('Chapter 1 · Start');
  fireEvent.change(screen.getByLabelText('Search chapters'), { target: { value: 'Start' } });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  finish(Response.json({ list: [], more: false, availableProviders: [] }));
  await waitFor(() => expect(screen.queryByRole('status', { name: 'Loading chapters' })).toBeNull());
});

it.each(['Jujutsu Kaisen', 'Berserk', "Omniscient Reader's Viewpoint"])('browses %s without opening the reader on filtering', async title => {
  const story = { id: 'manga-test', title, mediaType: 'manga' } as StoryDetailPayload['story'];
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
    list: [
      { id: 'one', chapter: '12', title: 'Arrival', volume: '1', label: 'Chapter 12', externalUrl: null },
      { id: 'half', chapter: '12.5', title: 'Extra', volume: '1', label: 'Chapter 12.5', externalUrl: null },
    ], more: false, availableProviders: [{ id: 'mangakatana', displayName: 'Source' }],
  })));
  render(<ChapterBrowser story={story} />);
  await screen.findByText('Chapter 12.5 · Extra');
  fireEvent.change(screen.getByRole('textbox', { name: 'Search chapters' }), { target: { value: '12.5' } });
  expect(screen.queryByText('Chapter 12 · Arrival')).toBeNull();
  const link = screen.getByRole('link', { name: /Chapter 12.5/ });
  expect(link.getAttribute('href')).toContain('chapterId=half');
  expect(link.getAttribute('href')).toContain('chapter=12.5');
  fireEvent.change(screen.getByLabelText('Chapter order'), { target: { value: 'asc' } });
  await waitFor(() => expect(screen.getByLabelText('Chapter order')).toHaveValue('asc'));
});
