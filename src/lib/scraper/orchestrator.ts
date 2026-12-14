import { getPokayoriDb, type PokayoriDatabase } from '@/lib/db/sqlite';
import { HtmlMetadataAdapter } from '@/lib/scraper/adapters/htmlMetadataAdapter';
import { JikanMetadataAdapter } from '@/lib/scraper/adapters/jikanAdapter';
import { TmdbMetadataAdapter } from '@/lib/scraper/adapters/tmdbAdapter';
import type { MetadataScraperAdapter, ScrapeOptions } from '@/lib/scraper/types';

export interface OrchestratorReport {
  totalFound: number;
  totalInserted: number;
  totalUpdated: number;
  errors: string[];
  adaptersRun: string[];
}

export function getDefaultAdapters(): MetadataScraperAdapter[] {
  return [
    new JikanMetadataAdapter(),
    new TmdbMetadataAdapter(),
    new HtmlMetadataAdapter(),
  ];
}

export async function runMetadataScrape(
  options: ScrapeOptions,
  db: PokayoriDatabase = getPokayoriDb(),
  adapters: MetadataScraperAdapter[] = getDefaultAdapters()
): Promise<OrchestratorReport> {
  const report: OrchestratorReport = {
    totalFound: 0,
    totalInserted: 0,
    totalUpdated: 0,
    errors: [],
    adaptersRun: [],
  };

  for (const adapter of adapters) {
    if (
      options.category !== 'all' &&
      !adapter.supportedCategories.includes(options.category)
    ) {
      continue;
    }
    if (adapter.name === 'html-structured-metadata' && (!options.urls || options.urls.length === 0)) {
      continue;
    }

    report.adaptersRun.push(adapter.name);
    const runId = db.startScrapeRun(adapter.name, options.category);

    try {
      const result = await adapter.collect(options);
      let upserted = 0;

      for (const item of result.items) {
        const res = db.upsertMediaItem(item);
        upserted += 1;
        if (res.inserted) report.totalInserted += 1;
        else report.totalUpdated += 1;
      }

      report.totalFound += result.items.length;
      report.errors.push(...result.errors);

      db.finishScrapeRun(runId, {
        itemsFound: result.items.length,
        itemsUpserted: upserted,
        errorsCount: result.errors.length,
        status: 'completed',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Adapter ${adapter.name} failed`;
      report.errors.push(msg);
      db.finishScrapeRun(runId, {
        itemsFound: 0,
        itemsUpserted: 0,
        errorsCount: 1,
        status: 'failed',
      });
    }
  }

  return report;
}
