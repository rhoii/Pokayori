import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ExploreClient } from '@/components/catalog/ExploreClient';
import { FORMAT_PAGES, isFormatPage } from '@/lib/catalog/formatPages';

type Props = { params: Promise<{ format: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { format } = await params;
  if (!isFormatPage(format)) return {};
  return { title: FORMAT_PAGES[format].title, description: FORMAT_PAGES[format].description };
}

export default async function FormatPage({ params }: Props) {
  const { format } = await params;
  if (!isFormatPage(format)) notFound();
  return <ExploreClient key={format} initialStories={[]} fixedMedia={format} />;
}
