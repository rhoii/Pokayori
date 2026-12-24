import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgressSync } from './ProgressSync';
import type { ProgressDocument } from '@/lib/persistence/progressSnapshot';

describe('progress synchronization', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); });

  it('migrates existing bookmarks, then restores them after a browser reopen', async () => {
    let server: ProgressDocument = { version: 0, data: {} };
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options?: RequestInit) => {
      if (!options?.body) return Response.json(server);
      const body = JSON.parse(String(options.body)) as ProgressDocument;
      if (body.version !== server.version) return Response.json(server, { status: 409 });
      server = { version: server.version + 1, data: body.data };
      return Response.json(server);
    }));
    const watch = 'pokayori:play:movie:1:1';
    const chapter = 'pokayori:reader:manga:123';
    localStorage.setItem(watch, '321');
    localStorage.setItem(chapter, '8');
    const first = render(<ProgressSync><div>Home</div></ProgressSync>);
    await waitFor(() => expect(server.data).toEqual({ [watch]: '321', [chapter]: '8' }));
    first.unmount();
    localStorage.clear();
    render(<ProgressSync><div>Home</div></ProgressSync>);
    await waitFor(() => expect(localStorage.getItem(chapter)).toBe('8'));
    expect(localStorage.getItem(watch)).toBe('321');
  });

  it('keeps local progress during an outage and retries after the cooldown', async () => {
    vi.useFakeTimers();
    const key = 'pokayori:play:example:1:2';
    localStorage.setItem(key, '123');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503, headers: { 'Retry-After': '300' } }))
      .mockResolvedValueOnce(Response.json({ version: 0, data: {} }))
      .mockResolvedValueOnce(Response.json({ version: 1, data: { [key]: '123' } }));
    vi.stubGlobal('fetch', fetchMock);
    const view = render(<ProgressSync><div>App</div></ProgressSync>);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      for (let i = 0; i < 10; i++) {
        window.dispatchEvent(new Event('pokayori:progress-changed'));
        await vi.advanceTimersByTimeAsync(2000);
      }
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(key)).toBe('123');
    await act(async () => { await vi.advanceTimersByTimeAsync(280000); });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][1].method).toBe('POST');
    expect(localStorage.getItem(key)).toBe('123');
    view.unmount();
  });
});
