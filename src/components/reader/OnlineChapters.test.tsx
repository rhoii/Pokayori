import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnlineChapters } from './OnlineChapters';

describe('OnlineChapters modal regression tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('keeps the reader toolbar inert while hidden and restores it on reveal', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    const props = { title: 'Example', storyId: 'toolbar-room', detailsUrl: '/story/example', open: vi.fn(), readerActive: true };
    const { rerender } = render(<OnlineChapters {...props} chromeHidden />);
    const toolbar = screen.getByRole('navigation', { name: 'Reader toolbar', hidden: true });
    expect(toolbar).toHaveAttribute('inert');
    rerender(<OnlineChapters {...props} chromeHidden={false} />);
    expect(toolbar).not.toHaveAttribute('inert');
    expect(screen.getByRole('link', { name: 'Back to story details' })).toHaveAttribute('href', '/story/example');
  });

  it('searches later pages without changing the current chapter', async () => {
    const open = vi.fn();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('chapter=')) return Response.json({ pages: ['https://example.org/1.jpg'] });
      if (url.includes('offset=100')) return Response.json({
        list: [{ id: 'c101', label: 'Chapter 101', chapter: '101', title: 'Distant shore' }], more: false,
      });
      return Response.json({ list: [{ id: 'c1', label: 'Chapter 1', chapter: '1' }], more: true, total: 101 });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<OnlineChapters title="Example" storyId="search-room" open={open} />);
    const selector = await screen.findByLabelText('Select chapter');
    await waitFor(() => expect(selector).toHaveTextContent('Ch. 1'));
    fireEvent.click(selector);
    fireEvent.change(screen.getByLabelText('Filter chapters'), { target: { value: 'Distant shore' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search other pages' }));
    await screen.findByText('Distant shore');
    expect(selector).toHaveTextContent('Ch. 1');
    expect(open).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('offset=100'))).toHaveLength(1);
  });

  it('preserves chapters across rapid sorting, whitespace search, Current button, and modal reopen', async () => {
    const list = [
      { id: 'c1', label: 'Chapter 1', chapter: '1', title: 'Beginnings' },
      { id: 'c2', label: 'Chapter 2', chapter: '2', title: 'Journey' },
      { id: 'c3', label: 'Chapter 3', chapter: '3', title: 'Arrival' },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('chapter=')) {
        return Response.json({ pages: ['https://example.org/p1.jpg'] });
      }
      return Response.json({ list, total: 3, more: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <OnlineChapters
        title="Frieren"
        storyId="frieren-test"
        open={vi.fn()}
      />
    );

    const selectBtn = await screen.findByLabelText('Select chapter');
    await waitFor(() => expect(selectBtn).toHaveTextContent(/Ch\. 1/));

    fireEvent.click(selectBtn);
    const dialog = screen.getByRole('dialog', { name: 'Chapters' });
    expect(within(dialog).getByText('3')).toBeInTheDocument();

    // Rapid sort toggles preserve all 3 chapters
    const sortBtn = within(dialog).getByRole('button', { name: /Sort/i });
    fireEvent.click(sortBtn);
    fireEvent.click(sortBtn);
    fireEvent.click(sortBtn);
    expect(within(dialog).getByText('Beginnings')).toBeInTheDocument();
    expect(within(dialog).getByText('Journey')).toBeInTheDocument();
    expect(within(dialog).getByText('Arrival')).toBeInTheDocument();

    // Whitespace-only search does not trigger "No chapters match"
    const search = within(dialog).getByLabelText('Filter chapters');
    fireEvent.change(search, { target: { value: '   ' } });
    expect(within(dialog).queryByText(/No chapters match/i)).toBeNull();
    expect(within(dialog).getByText('Beginnings')).toBeInTheDocument();

    // Non-empty unmatched query shows "No chapters match"
    fireEvent.change(search, { target: { value: 'zzzzz' } });
    expect(within(dialog).getByText(/No chapters match/i)).toBeInTheDocument();

    // Clearing search restores all chapters
    fireEvent.change(search, { target: { value: '' } });
    expect(within(dialog).getByText('Beginnings')).toBeInTheDocument();

    // Clicking Current preserves all chapters
    fireEvent.click(within(dialog).getByRole('button', { name: /Current/i }));
    expect(within(dialog).getByText('Beginnings')).toBeInTheDocument();

    // Closing and reopening preserves chapter data and count
    fireEvent.click(within(dialog).getByLabelText('Close chapters'));
    fireEvent.click(screen.getByLabelText('Select chapter'));
    const reopened = screen.getByRole('dialog', { name: 'Chapters' });
    expect(within(reopened).getByText('3')).toBeInTheDocument();
    expect(within(reopened).getByText('Beginnings')).toBeInTheDocument();
  });

  it('does not wipe valid chapters when pagination returns empty or fails', async () => {
    const list = [
      { id: 'c1', label: 'Chapter 1', chapter: '1', title: 'First' },
      { id: 'c2', label: 'Chapter 2', chapter: '2', title: 'Second' },
    ];
    let callCount = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('chapter=')) {
        return Response.json({ pages: ['https://example.org/p1.jpg'] });
      }
      callCount += 1;
      if (callCount === 1) {
        return Response.json({ list, total: 153, more: true });
      }
      return Response.json({ list: [], total: 0, more: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <OnlineChapters
        title="Frieren"
        storyId="frieren-pagination-test"
        open={vi.fn()}
      />
    );

    const selectBtn = await screen.findByLabelText('Select chapter');
    await waitFor(() => expect(selectBtn).toHaveTextContent(/Ch\. 1/));
    fireEvent.click(selectBtn);

    const dialog = screen.getByRole('dialog', { name: 'Chapters' });
    expect(within(dialog).getByText('153')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'More chapters' }));

    await waitFor(() => expect(callCount).toBe(2));
    expect(within(dialog).getByText('153')).toBeInTheDocument();
    expect(within(dialog).getByText('First')).toBeInTheDocument();
    expect(within(dialog).queryByText(/No chapters match/i)).toBeNull();
  });

  it('paginates More/Earlier chapters and Current without changing the active reading chapter', async () => {
    const batch1 = [
      { id: 'p-c1', label: 'Chapter 1', chapter: '1', title: 'Beginnings' },
      { id: 'p-c2', label: 'Chapter 2', chapter: '2', title: 'Second' },
    ];
    const batch2 = [
      { id: 'p-c101', label: 'Chapter 101', chapter: '101', title: 'El Dorado' },
      { id: 'p-c102', label: 'Chapter 102', chapter: '102', title: 'Return' },
    ];
    const chapterOpenCalls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('chapter=')) {
        chapterOpenCalls.push(url);
        return Response.json({ pages: ['https://example.org/p1.jpg'] });
      }
      if (url.includes('offset=100')) {
        return Response.json({ list: batch2, total: 153, more: false });
      }
      return Response.json({ list: batch1, total: 153, more: true });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <OnlineChapters
        title="Frieren"
        storyId="frieren-pagination-browse"
        open={vi.fn()}
      />
    );

    const selectBtn = await screen.findByLabelText('Select chapter');
    await waitFor(() => expect(selectBtn).toHaveTextContent(/Ch\. 1/));
    expect(chapterOpenCalls).toHaveLength(1);

    fireEvent.click(selectBtn);
    const dialog = screen.getByRole('dialog', { name: 'Chapters' });
    expect(within(dialog).getByText('1–2 of 153')).toBeInTheDocument();

    // Paginate to More chapters: must NOT load c101 into the reader
    fireEvent.click(within(dialog).getByRole('button', { name: 'More chapters' }));
    await waitFor(() => expect(within(dialog).getByText('El Dorado')).toBeInTheDocument());
    expect(within(dialog).getByText('101–102 of 153')).toBeInTheDocument();
    expect(selectBtn).toHaveTextContent(/Ch\. 1/);
    expect(chapterOpenCalls).toHaveLength(1);

    // Jump to Current: returns modal to batch 1 without reloading Ch. 1
    fireEvent.click(within(dialog).getByRole('button', { name: /Current/i }));
    await waitFor(() => expect(within(dialog).getByText('Beginnings')).toBeInTheDocument());
    expect(within(dialog).getByText('1–2 of 153')).toBeInTheDocument();
    expect(chapterOpenCalls).toHaveLength(1);
  });
});
