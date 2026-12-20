import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/covers/mangadex/[id]/[file]/route';
import { mangaDexCoverPath } from './mangadexCoverPath';

const id = '5db21760-63e3-40be-a0af-c2b1b50e525b';
const file = 'b71d27ec-1804-4adf-b3c6-ba3fa6d94a0e.png';
const request = () => GET(new Request('https://pokayori.test'), { params: Promise.resolve({ id, file }) });
afterEach(() => vi.unstubAllGlobals());

describe('MangaDex cover route', () => {
  it('serves only validated public cover images from the fixed CDN', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), {
      headers: { 'content-type': 'image/jpeg' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await request();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(fetchMock).toHaveBeenCalledWith('https://uploads.mangadex.org/covers/' + id + '/' + file + '.512.jpg', expect.objectContaining({ redirect: 'error' }));
    expect(mangaDexCoverPath(id, '../evil')).toBeNull();
    expect(mangaDexCoverPath('https://example.com', file)).toBeNull();
  });

  it('rejects HTML challenge responses and oversized files', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('<html>challenge</html>', { headers: { 'content-type': 'text/html' } }))
      .mockResolvedValueOnce(new Response('large', { headers: { 'content-type': 'image/jpeg', 'content-length': '6000000' } }));
    vi.stubGlobal('fetch', fetchMock);
    expect((await request()).status).toBe(404);
    expect((await request()).status).toBe(404);
  });
});
