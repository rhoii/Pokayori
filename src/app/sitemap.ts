import type { MetadataRoute } from 'next';
import { CURATED_STORIES } from '@/data/curatedCatalog';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const now = new Date();

  return [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${siteUrl}/explore`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    ...CURATED_STORIES.map((story) => ({
      url: `${siteUrl}/story/${story.id}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
  ];
}
