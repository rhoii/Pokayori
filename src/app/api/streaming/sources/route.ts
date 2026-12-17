import { NextRequest, NextResponse } from 'next/server';
import { getProviderManager } from '@/lib/streaming/provider-manager';
import { validateStreamingRequest } from '@/lib/streaming/source-validator';
import { getStreamingConfig } from '@/lib/streaming/config';

export const dynamic = 'force-dynamic';

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const limit = getStreamingConfig().rateLimitPerMinute;
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

export async function GET(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'local';

  if (!checkRateLimit(clientIp)) {
    return NextResponse.json(
      { ok: false, error: 'Too many stream requests. Please wait a moment.', attempts: [] },
      { status: 429, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const sp = request.nextUrl.searchParams;
  const parsed = validateStreamingRequest({
    mediaType: sp.get('mediaType') || sp.get('type'),
    tmdbId: sp.get('tmdbId') || sp.get('id'),
    imdbId: sp.get('imdbId'),
    anilistId: sp.get('anilistId'),
    malId: sp.get('malId'),
    title: sp.get('title'),
    season: sp.get('season'),
    episode: sp.get('episode'),
    preferredLanguage: sp.get('preferredLanguage') || sp.get('lang'),
    preferredProvider: sp.get('preferredProvider') || sp.get('provider'),
  });

  if (!parsed.ok) {
    return NextResponse.json(
      { ok: false, error: parsed.error, attempts: [] },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const hlsOnly = sp.get('hlsOnly') === '1' || sp.get('hlsOnly') === 'true';
  const manager = getProviderManager();
  const result = await manager.resolveSources(parsed.request, request.signal, { hlsOnly });

  return NextResponse.json(result, {
    status: result.ok ? 200 : 502,
    headers: { 'Cache-Control': 'no-store' },
  });
}
