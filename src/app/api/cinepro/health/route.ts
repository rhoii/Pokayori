import { checkCineProHealth } from '@/lib/media/cinepro';

export async function GET() {
  const health = await checkCineProHealth();
  const status = !health.configured ? 503 : health.ok ? 200 : 502;
  return Response.json(health, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
