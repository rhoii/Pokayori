import fs from 'node:fs';
import path from 'node:path';
import { runMetadataScrape } from '../src/lib/scraper/orchestrator';
import type { ScrapeCategory } from '../src/lib/scraper/types';

// Load .env.local if present so TMDB_API_KEY works from CLI
function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv: string[]) {
  let category: ScrapeCategory = 'all';
  let limit = 10;
  const urls: string[] = [];

  for (const arg of argv) {
    if (arg.startsWith('--category=')) {
      const val = arg.split('=')[1] as ScrapeCategory;
      if (['all', 'movie', 'tv', 'anime', 'manga', 'manhwa'].includes(val)) {
        category = val;
      }
    } else if (arg.startsWith('--limit=')) {
      const n = Number.parseInt(arg.split('=')[1] ?? '', 10);
      if (Number.isFinite(n) && n > 0) limit = n;
    } else if (arg.startsWith('--url=')) {
      const u = arg.slice('--url='.length).trim();
      if (u) urls.push(u);
    }
  }

  return { category, limit, urls };
}

async function main() {
  loadEnvLocal();
  const { category, limit, urls } = parseArgs(process.argv.slice(2));

  console.log(`\nPokayori Metadata Scraper — category=${category}, limit=${limit}`);
  if (urls.length > 0) console.log(`Custom public URLs: ${urls.join(', ')}`);

  const report = await runMetadataScrape({ category, limit, urls });

  console.log('\n--- Scrape Summary ---');
  console.log(`Adapters run : ${report.adaptersRun.join(', ') || 'none'}`);
  console.log(`Items found  : ${report.totalFound}`);
  console.log(`Inserted     : ${report.totalInserted}`);
  console.log(`Merged/Upd.  : ${report.totalUpdated}`);
  console.log(`Errors/Notes : ${report.errors.length}`);
  if (report.errors.length > 0) {
    for (const err of report.errors) {
      console.log(`  - ${err}`);
    }
  }
  console.log('SQLite DB    : data/pokayori.sqlite\n');
}

main().catch((err) => {
  console.error('Fatal scrape error:', err);
  process.exit(1);
});
