import { NextResponse } from 'next/server';
import { getStoryDetail } from '@/lib/catalog/catalog';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const detail = getStoryDetail(id);

  if (!detail) {
    return NextResponse.json({ error: 'Story not found' }, { status: 404 });
  }

  return NextResponse.json(detail);
}
