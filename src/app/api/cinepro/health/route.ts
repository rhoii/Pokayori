import { checkCineProHealth } from '@/lib/media/cinepro';
import { getProviderHealthSnapshot } from '@/lib/media/providerHealth';
import { mediaSecurityHeaders } from '@/lib/media/proxySecurity';

export async function GET() {
  const health = await checkCineProHealth();
  const status = !health.configured ? 503 : health.ok ? 200 : 502;
  return Response.json(
    {
      ...health,
      providers: getProviderHealthSnapshot(),
    },
    {
      status,
      headers: mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' }),
    }
  );
}
