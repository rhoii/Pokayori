import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from './route';
import { readDeviceProgress, writeDeviceProgress } from '@/lib/persistence/progressDatabase';

vi.mock('@/lib/persistence/progressDatabase', () => ({
  progressDatabaseUrl: () => process.env.POKAYORI_DATABASE_URL,
  readDeviceProgress: vi.fn(), writeDeviceProgress: vi.fn()
}));
const token = 'a'.repeat(43);
const request = (body: unknown, origin = 'https://pokayori.example') => new NextRequest('https://pokayori.example/api/user-progress', {
  method: 'POST', headers: { origin, cookie: `pokayori_device=${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
});
describe('progress endpoint', () => {
  beforeEach(() => { vi.stubEnv('POKAYORI_DATABASE_URL', 'postgresql://test'); vi.stubEnv('NODE_ENV', 'test'); });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
  it('issues an opaque browser credential and returns uncached data', async () => {
    vi.mocked(readDeviceProgress).mockResolvedValue({ version: 0, data: {} });
    const response = await GET(new NextRequest('https://pokayori.example/api/user-progress'));
    expect(response.cookies.get('pokayori_device')?.httpOnly).toBe(true);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(vi.mocked(readDeviceProgress).mock.calls[0][0]).toMatch(/^[a-f0-9]{64}$/);
  });
  it('rejects cross-origin and invalid writes and reports version conflicts', async () => {
    expect((await POST(request({ version: 0, data: {} }, 'https://evil.example'))).status).toBe(403);
    expect((await POST(request({ version: 0, data: { secret: 'x' } }))).status).toBe(400);
    vi.mocked(writeDeviceProgress).mockResolvedValue(null);
    vi.mocked(readDeviceProgress).mockResolvedValue({ version: 2, data: {} });
    const response = await POST(request({ version: 1, data: {} }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ version: 2, data: {} });
  });
  it('leaves local-only installations working when no database is configured', async () => {
    vi.stubEnv('POKAYORI_DATABASE_URL', '');
    const response = await GET(new NextRequest('https://pokayori.example/api/user-progress'));
    expect(response.status).toBe(503);
    expect(response.headers.get('Retry-After')).toBe('300');
  });
});
