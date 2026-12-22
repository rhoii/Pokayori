import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProgressSync } from './ProgressSync';
import type { ProgressDocument } from '@/lib/persistence/progressSnapshot';

let server: ProgressDocument;
beforeEach(() => {
  localStorage.clear();
  server = { version: 0, data: {} };
  vi.stubGlobal('fetch', vi.fn(async (_url: string, options?: RequestInit) => {
    if (!options?.body) return Response.json(server);
    const body = JSON.parse(String(options.body)) as ProgressDocument;
    if (body.version !== server.version) return Response.json(server, { status: 409 });
    server = { version: server.version + 1, data: body.data };
    return Response.json(server);
  }));
});
afterEach(() => vi.unstubAllGlobals());

it('migrates existing bookmarks, then restores them after a browser reopen', async () => {
  const watch = 'pokayori:play:movie:1:1';
  const chapter = 'pokayori:reader:manga:123';
  localStorage.setItem(watch, '321'); localStorage.setItem(chapter, '8');
  const first = render(<ProgressSync><div>Home</div></ProgressSync>);
  await waitFor(() => expect(server.data).toEqual({ [watch]: '321', [chapter]: '8' }));
  first.unmount();
  localStorage.clear(); // Browser data restored using the still-valid server identity.
  render(<ProgressSync><div>Home</div></ProgressSync>);
  await waitFor(() => expect(localStorage.getItem(chapter)).toBe('8'));
  expect(localStorage.getItem(watch)).toBe('321');
});
