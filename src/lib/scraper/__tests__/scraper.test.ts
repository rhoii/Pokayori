import { describe, it, expect } from 'vitest';
import { PokayoriDatabase } from '@/lib/db/sqlite';
import { isPathAllowedByPolicy, parseRobotsTxt } from '@/lib/scraper/robots';
import { extractMetadataFromHtml } from '@/lib/scraper/adapters/htmlMetadataAdapter';
import { runMetadataScrape } from '@/lib/scraper/orchestrator';
import type { MetadataScraperAdapter } from '@/lib/scraper/types';

describe('Compliant Metadata Scraper & SQLite Storage', () => {
  it('parses robots.txt Disallow, Allow, and Crawl-delay rules accurately', () => {
    const robots = `
User-agent: *
Disallow: /private/
Allow: /private/public-info
Crawl-delay: 2

User-agent: PokayoriMetadataBot
Disallow: /admin/
Crawl-delay: 1.5
    `;

    const policy = parseRobotsTxt(robots, 'PokayoriMetadataBot');
    expect(policy.crawlDelayMs).toBe(1500);
    expect(isPathAllowedByPolicy('/admin/panel', policy)).toBe(false);
    expect(isPathAllowedByPolicy('/movies/parasite', policy)).toBe(true);

    const generic = parseRobotsTxt(robots, 'OtherBot');
    expect(generic.crawlDelayMs).toBe(2000);
    expect(isPathAllowedByPolicy('/private/secret', generic)).toBe(false);
    expect(isPathAllowedByPolicy('/private/public-info/page', generic)).toBe(true);
  });

  it('extracts structured Movie & TV metadata from HTML JSON-LD and Open Graph', () => {
    const html = `
      <html>
        <head>
          <meta property="og:image" content="https://example.org/poster.jpg" />
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "Movie",
              "name": "Parasite",
              "alternateName": ["Gisaengchung"],
              "datePublished": "2019-05-30",
              "duration": "PT2H12M",
              "genre": ["Thriller", "Drama"],
              "director": { "@type": "Person", "name": "Bong Joon-ho" },
              "actor": [
                { "@type": "Person", "name": "Song Kang-ho" },
                { "@type": "Person", "name": "Choi Woo-shik" }
              ],
              "aggregateRating": { "ratingValue": "8.6" },
              "description": "Greed and class discrimination threaten a symbiotic relationship."
            }
          </script>
        </head>
        <body></body>
      </html>
    `;

    const item = extractMetadataFromHtml(html, 'https://example.org/movies/parasite');
    expect(item).not.toBeNull();
    expect(item?.title).toBe('Parasite');
    expect(item?.mediaType).toBe('movie');
    expect(item?.year).toBe(2019);
    expect(item?.runtimeMinutes).toBe(132);
    expect(item?.director).toBe('Bong Joon-ho');
    expect(item?.cast).toEqual(['Song Kang-ho', 'Choi Woo-shik']);
    expect(item?.sourceUrl).toBe('https://example.org/movies/parasite');
  });

  it('deduplicates and merges partial records in SQLite without duplicating rows', () => {
    const db = new PokayoriDatabase(':memory:');

    const first = db.upsertMediaItem({
      id: 'web-movie-parasite',
      slug: 'web-movie-parasite',
      title: 'Parasite',
      nativeTitle: null,
      mediaType: 'movie',
      year: 2019,
      status: 'completed',
      rating: 8.5,
      coverImage: null,
      bannerImage: null,
      synopsis: 'Short synopsis.',
      genres: ['Thriller'],
      moods: ['late-night-thriller'],
      totalUnits: 132,
      unitLabel: 'min',
      franchiseId: null,
      externalLinks: [],
      source: 'web',
      sourceUrl: 'https://source-a.example/parasite',
      sourceName: 'Source A',
    });

    const second = db.upsertMediaItem({
      id: 'tmdb-movie-496243',
      slug: 'tmdb-movie-496243',
      title: 'Parasite',
      nativeTitle: '기생충',
      alternativeTitles: ['Gisaengchung'],
      mediaType: 'movie',
      year: 2019,
      status: 'completed',
      rating: 8.8,
      coverImage: 'https://image.tmdb.org/t/p/w500/poster.jpg',
      bannerImage: null,
      synopsis: 'A much richer full synopsis describing the Kim and Park families.',
      genres: ['Drama'],
      moods: ['slow-burn-cinema'],
      totalUnits: 132,
      unitLabel: 'min',
      franchiseId: null,
      externalLinks: [{ label: 'TMDB', url: 'https://www.themoviedb.org/movie/496243', kind: 'info' }],
      source: 'tmdb',
      director: 'Bong Joon-ho',
      cast: ['Song Kang-ho'],
      runtimeMinutes: 132,
      sourceUrl: 'https://www.themoviedb.org/movie/496243',
      sourceName: 'TMDB',
    });

    expect(first.inserted).toBe(true);
    expect(second.inserted).toBe(false);

    const all = db.listItems();
    expect(all.length).toBe(1);
    expect(all[0].director).toBe('Bong Joon-ho');
    expect(all[0].nativeTitle).toBe('기생충');
    expect(all[0].genres).toEqual(['Thriller', 'Drama']);
    expect(all[0].coverImage).toBe('https://image.tmdb.org/t/p/w500/poster.jpg');
    db.close();
  });

  it('isolates adapter errors and records scrape_runs in SQLite', async () => {
    const db = new PokayoriDatabase(':memory:');
    const failingAdapter: MetadataScraperAdapter = {
      name: 'failing-demo',
      supportedCategories: ['manga'],
      collect: async () => {
        throw new Error('Upstream timeout');
      },
    };

    const report = await runMetadataScrape(
      { category: 'manga', limit: 5 },
      db,
      [failingAdapter]
    );

    expect(report.errors).toContain('Upstream timeout');
    const runs = db.getRecentRuns(5);
    expect(runs.length).toBe(1);
    expect(runs[0].status).toBe('failed');
    db.close();
  });
});
