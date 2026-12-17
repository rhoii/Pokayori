import { NextResponse } from 'next/server';
import { getProviderManager } from '@/lib/streaming/provider-manager';

export const dynamic = 'force-dynamic';

export async function GET() {
  const manager = getProviderManager();
  const providers = await manager.checkAllHealth();
  const healthyCount = providers.filter((p) => p.enabled && p.health.status === 'healthy').length;

  return NextResponse.json(
    {
      ok: healthyCount > 0,
      healthyCount,
      totalProviders: providers.length,
      providers,
      checkedAt: Date.now(),
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
