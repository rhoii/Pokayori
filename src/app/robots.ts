import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const isPrivate = process.env.POKAYORI_PRIVATE_MODE === '1';

  if (isPrivate) {
    return {
      rules: {
        userAgent: '*',
        disallow: '/',
      },
    };
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/shelf', '/settings'],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
