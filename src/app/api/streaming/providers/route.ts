import { NextRequest, NextResponse } from 'next/server';
import { getProviderManager } from '@/lib/streaming/provider-manager';
import type { StreamMediaType } from '@/lib/streaming/types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const rawType = request.nextUrl.searchParams.get('mediaType');
  const mediaType: StreamMediaType | undefined =
    rawType === 'movie' || rawType === 'tv' || rawType === 'anime' ? rawType : undefined;

  const manager = getProviderManager();
  const providers = manager.listProviders(mediaType);

  return NextResponse.json(
    { ok: true, providers },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
