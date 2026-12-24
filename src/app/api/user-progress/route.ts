import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { progressDatabaseUrl, readDeviceProgress, writeDeviceProgress } from '@/lib/persistence/progressDatabase';
import { validProgressSnapshot } from '@/lib/persistence/progressSnapshot';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const cookieName = process.env.NODE_ENV === 'production' ? '__Host-pokayori_device' : 'pokayori_device';
const headers = { 'Cache-Control': 'private, no-store' };
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const tokenFrom = (request: NextRequest) => {
  const token = request.cookies.get(cookieName)?.value;
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
};
const unavailable = (configured: boolean) => NextResponse.json(
  { error: configured ? 'Persistent storage unavailable' : 'Persistent storage is not configured' },
  { status: 503, headers: { ...headers, 'Retry-After': configured ? '10' : '300' } }
);
const storageFailure = (error: unknown) => {
  // Database error messages can contain credentials or connection details.
  const code = typeof error === 'object' && error !== null && 'code' in error &&
    typeof error.code === 'string' && /^[A-Z0-9_]{1,30}$/.test(error.code) ? error.code : 'UNKNOWN';
  console.error('[user-progress] database operation failed', { code });
  return unavailable(true);
};

export async function GET(request: NextRequest) {
  if (!progressDatabaseUrl()) return unavailable(false);
  const existing = tokenFrom(request);
  const token = existing ?? randomBytes(32).toString('base64url');
  try {
    const document = await readDeviceProgress(digest(token));
    const response = NextResponse.json(document, { headers });
    if (!existing) response.cookies.set(cookieName, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 });
    return response;
  } catch (error) { return storageFailure(error); }
}

export async function POST(request: NextRequest) {
  if (!progressDatabaseUrl()) return unavailable(false);
  // Cookie-authenticated writes must originate from this application.
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid origin' }, { status: 403, headers });
  const token = tokenFrom(request);
  if (!token) return NextResponse.json({ error: 'Browser identity required' }, { status: 401, headers });
  try {
    if (Number(request.headers.get('content-length') || 0) > 1600000) return NextResponse.json({ error: 'Too large' }, { status: 413, headers });
    const body = await request.text();
    if (body.length > 1600000) return NextResponse.json({ error: 'Too large' }, { status: 413, headers });
    let parsed: unknown;
    try { parsed = JSON.parse(body); } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers }); }
    if (!parsed || typeof parsed !== 'object') return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers });
    const { version, data } = parsed as { version?: number; data?: unknown };
    if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0 || !validProgressSnapshot(data)) {
      return NextResponse.json({ error: 'Invalid progress' }, { status: 400, headers });
    }
    const saved = await writeDeviceProgress(digest(token), version, data);
    if (!saved) return NextResponse.json(await readDeviceProgress(digest(token)), { status: 409, headers });
    return NextResponse.json(saved, { headers });
  } catch (error) {
    return storageFailure(error);
  }
}
