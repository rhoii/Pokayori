import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ExternalLink, MediaType, MoodTag, StoryItem, StoryReleaseStatus } from '@/types/story';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';

export interface ScrapeRunSummary {
  id: number;
  adapter: string;
  category: string;
  startedAt: string;
  finishedAt: string | null;
  itemsFound: number;
  itemsUpserted: number;
  errorsCount: number;
  status: 'running' | 'completed' | 'failed';
}

export function normalizeCanonicalKey(
  mediaType: MediaType,
  title: string,
  year: number | null
): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\uac00-\ud7af]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
  return `${mediaType}::${cleanTitle}::${year ?? 'na'}`;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mergeStringArrays(a?: string[] | null, b?: string[] | null): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of [...(a ?? []), ...(b ?? [])]) {
    const trimmed = val?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

function mergeExternalLinks(a: ExternalLink[], b: ExternalLink[]): ExternalLink[] {
  const seen = new Set<string>();
  const out: ExternalLink[] = [];
  for (const link of [...a, ...b]) {
    const safeUrl = sanitizeExternalUrl(link.url);
    if (!safeUrl || seen.has(safeUrl)) continue;
    seen.add(safeUrl);
    out.push({ ...link, url: safeUrl });
  }
  return out;
}

export class PokayoriDatabase {
  private db: DatabaseSync;

  constructor(dbPath?: string) {
    const targetPath = dbPath ?? path.join(process.cwd(), 'data', 'pokayori.sqlite');
    if (targetPath !== ':memory:') {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    }
    this.db = new DatabaseSync(targetPath);
    this.initSchema();
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS media_items (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL,
        canonical_key TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        native_title TEXT,
        alternative_titles_json TEXT NOT NULL DEFAULT '[]',
        media_type TEXT NOT NULL,
        year INTEGER,
        release_date TEXT,
        status TEXT NOT NULL DEFAULT 'ongoing',
        rating REAL,
        cover_image TEXT,
        banner_image TEXT,
        synopsis TEXT NOT NULL DEFAULT '',
        genres_json TEXT NOT NULL DEFAULT '[]',
        tags_json TEXT NOT NULL DEFAULT '[]',
        moods_json TEXT NOT NULL DEFAULT '[]',
        total_units INTEGER,
        unit_label TEXT NOT NULL DEFAULT 'eps',
        franchise_id TEXT,
        external_links_json TEXT NOT NULL DEFAULT '[]',
        source TEXT NOT NULL DEFAULT 'web',
        director TEXT,
        cast_json TEXT NOT NULL DEFAULT '[]',
        runtime_minutes INTEGER,
        author TEXT,
        artist TEXT,
        latest_chapter TEXT,
        original_language TEXT,
        source_url TEXT,
        source_name TEXT,
        last_scraped_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_media_items_type ON media_items(media_type);
      CREATE INDEX IF NOT EXISTS idx_media_items_title ON media_items(title);

      CREATE TABLE IF NOT EXISTS media_sources (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        media_id TEXT NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
        source_name TEXT NOT NULL,
        source_url TEXT NOT NULL,
        scraped_at TEXT NOT NULL,
        UNIQUE(media_id, source_url)
      );

      CREATE INDEX IF NOT EXISTS idx_media_sources_url ON media_sources(source_url);

      CREATE TABLE IF NOT EXISTS scrape_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        adapter TEXT NOT NULL,
        category TEXT NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        items_found INTEGER NOT NULL DEFAULT 0,
        items_upserted INTEGER NOT NULL DEFAULT 0,
        errors_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'running'
      );
    `);
  }

  private rowToStoryItem(row: Record<string, unknown>): StoryItem {
    return {
      id: String(row.id),
      slug: String(row.slug),
      title: String(row.title),
      nativeTitle: typeof row.native_title === 'string' ? row.native_title : null,
      alternativeTitles: safeJsonParse<string[]>(row.alternative_titles_json, []),
      mediaType: row.media_type as MediaType,
      year: typeof row.year === 'number' ? row.year : null,
      releaseDate: typeof row.release_date === 'string' ? row.release_date : null,
      status: (row.status as StoryReleaseStatus) ?? 'unknown',
      rating: typeof row.rating === 'number' ? row.rating : null,
      coverImage: typeof row.cover_image === 'string' ? row.cover_image : null,
      bannerImage: typeof row.banner_image === 'string' ? row.banner_image : null,
      synopsis: typeof row.synopsis === 'string' ? row.synopsis : '',
      genres: safeJsonParse<string[]>(row.genres_json, []),
      tags: safeJsonParse<string[]>(row.tags_json, []),
      moods: safeJsonParse<MoodTag[]>(row.moods_json, ['rainy-comfort']),
      totalUnits: typeof row.total_units === 'number' ? row.total_units : null,
      unitLabel: (row.unit_label as StoryItem['unitLabel']) ?? 'eps',
      franchiseId: typeof row.franchise_id === 'string' ? row.franchise_id : null,
      externalLinks: safeJsonParse<ExternalLink[]>(row.external_links_json, []),
      source: (row.source as StoryItem['source']) ?? 'web',
      director: typeof row.director === 'string' ? row.director : null,
      cast: safeJsonParse<string[]>(row.cast_json, []),
      runtimeMinutes: typeof row.runtime_minutes === 'number' ? row.runtime_minutes : null,
      author: typeof row.author === 'string' ? row.author : null,
      artist: typeof row.artist === 'string' ? row.artist : null,
      latestChapter: typeof row.latest_chapter === 'string' ? row.latest_chapter : null,
      originalLanguage: typeof row.original_language === 'string' ? row.original_language : null,
      sourceUrl: typeof row.source_url === 'string' ? row.source_url : null,
      sourceName: typeof row.source_name === 'string' ? row.source_name : null,
      lastScrapedAt: typeof row.last_scraped_at === 'string' ? row.last_scraped_at : null,
    };
  }

  /**
   * Deduplicates by source_url OR canonical_key, merging missing fields into the
   * existing record rather than creating duplicate rows.
   */
  public upsertMediaItem(incoming: StoryItem): { id: string; inserted: boolean } {
    const now = new Date().toISOString();
    const canonicalKey = normalizeCanonicalKey(incoming.mediaType, incoming.title, incoming.year);
    const safeSourceUrl = sanitizeExternalUrl(incoming.sourceUrl);

    let existingRow: Record<string, unknown> | undefined;

    if (safeSourceUrl) {
      const sourceMatch = this.db
        .prepare('SELECT media_id FROM media_sources WHERE source_url = ? LIMIT 1')
        .get(safeSourceUrl) as { media_id?: string } | undefined;
      if (sourceMatch?.media_id) {
        existingRow = this.db
          .prepare('SELECT * FROM media_items WHERE id = ? LIMIT 1')
          .get(sourceMatch.media_id) as Record<string, unknown> | undefined;
      }
    }

    if (!existingRow) {
      existingRow = this.db
        .prepare('SELECT * FROM media_items WHERE canonical_key = ? OR id = ? LIMIT 1')
        .get(canonicalKey, incoming.id) as Record<string, unknown> | undefined;
    }

    if (existingRow) {
      const existing = this.rowToStoryItem(existingRow);
      const merged: StoryItem = {
        ...existing,
        nativeTitle: existing.nativeTitle ?? incoming.nativeTitle,
        alternativeTitles: mergeStringArrays(
          existing.alternativeTitles,
          incoming.alternativeTitles
        ),
        year: existing.year ?? incoming.year,
        releaseDate: existing.releaseDate ?? incoming.releaseDate ?? null,
        status: incoming.status === 'unknown' ? existing.status : incoming.status,
        rating: incoming.rating ?? existing.rating,
        coverImage: existing.coverImage ?? incoming.coverImage,
        bannerImage: existing.bannerImage ?? incoming.bannerImage,
        synopsis:
          existing.synopsis.length >= incoming.synopsis.length
            ? existing.synopsis
            : incoming.synopsis,
        genres: mergeStringArrays(existing.genres, incoming.genres),
        tags: mergeStringArrays(existing.tags, incoming.tags),
        moods: (mergeStringArrays(existing.moods, incoming.moods) as MoodTag[]).slice(0, 4),
        totalUnits: incoming.source === 'anilist' && incoming.status !== 'unknown'
          ? incoming.totalUnits : incoming.totalUnits ?? existing.totalUnits,
        externalLinks: mergeExternalLinks(existing.externalLinks, incoming.externalLinks),
        director: existing.director ?? incoming.director ?? null,
        cast: mergeStringArrays(existing.cast, incoming.cast).slice(0, 12),
        runtimeMinutes: existing.runtimeMinutes ?? incoming.runtimeMinutes ?? null,
        author: existing.author ?? incoming.author ?? null,
        artist: existing.artist ?? incoming.artist ?? null,
        latestChapter: incoming.latestChapter ?? existing.latestChapter ?? null,
        originalLanguage: existing.originalLanguage ?? incoming.originalLanguage ?? null,
        sourceUrl: safeSourceUrl ?? existing.sourceUrl ?? null,
        sourceName: incoming.sourceName ?? existing.sourceName ?? null,
        lastScrapedAt: now,
      };

      this.db
        .prepare(
          `UPDATE media_items SET
            native_title = ?, alternative_titles_json = ?, year = ?, release_date = ?,
            status = ?, rating = ?, cover_image = ?, banner_image = ?, synopsis = ?,
            genres_json = ?, tags_json = ?, moods_json = ?, total_units = ?,
            external_links_json = ?, director = ?, cast_json = ?, runtime_minutes = ?,
            author = ?, artist = ?, latest_chapter = ?, original_language = ?,
            source_url = ?, source_name = ?, last_scraped_at = ?, updated_at = ?
          WHERE id = ?`
        )
        .run(
          merged.nativeTitle,
          JSON.stringify(merged.alternativeTitles ?? []),
          merged.year,
          merged.releaseDate ?? null,
          merged.status,
          merged.rating,
          merged.coverImage,
          merged.bannerImage,
          merged.synopsis,
          JSON.stringify(merged.genres),
          JSON.stringify(merged.tags ?? []),
          JSON.stringify(merged.moods),
          merged.totalUnits,
          JSON.stringify(merged.externalLinks),
          merged.director ?? null,
          JSON.stringify(merged.cast ?? []),
          merged.runtimeMinutes ?? null,
          merged.author ?? null,
          merged.artist ?? null,
          merged.latestChapter ?? null,
          merged.originalLanguage ?? null,
          merged.sourceUrl ?? null,
          merged.sourceName ?? null,
          now,
          now,
          existing.id
        );

      if (safeSourceUrl) {
        this.db
          .prepare(
            `INSERT OR IGNORE INTO media_sources (media_id, source_name, source_url, scraped_at)
             VALUES (?, ?, ?, ?)`
          )
          .run(existing.id, incoming.sourceName ?? incoming.source, safeSourceUrl, now);
      }

      return { id: existing.id, inserted: false };
    }

    const safeLinks = mergeExternalLinks(
      incoming.externalLinks,
      safeSourceUrl
        ? [{ label: `Source: ${incoming.sourceName ?? incoming.source}`, url: safeSourceUrl, kind: 'info' }]
        : []
    );

    this.db
      .prepare(
        `INSERT INTO media_items (
          id, slug, canonical_key, title, native_title, alternative_titles_json,
          media_type, year, release_date, status, rating, cover_image, banner_image,
          synopsis, genres_json, tags_json, moods_json, total_units, unit_label,
          franchise_id, external_links_json, source, director, cast_json, runtime_minutes,
          author, artist, latest_chapter, original_language, source_url, source_name,
          last_scraped_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        incoming.id,
        incoming.slug,
        canonicalKey,
        incoming.title,
        incoming.nativeTitle,
        JSON.stringify(mergeStringArrays(incoming.alternativeTitles)),
        incoming.mediaType,
        incoming.year,
        incoming.releaseDate ?? null,
        incoming.status,
        incoming.rating,
        incoming.coverImage,
        incoming.bannerImage,
        incoming.synopsis,
        JSON.stringify(mergeStringArrays(incoming.genres)),
        JSON.stringify(mergeStringArrays(incoming.tags)),
        JSON.stringify(incoming.moods.length > 0 ? incoming.moods : ['rainy-comfort']),
        incoming.totalUnits,
        incoming.unitLabel,
        incoming.franchiseId,
        JSON.stringify(safeLinks),
        incoming.source,
        incoming.director ?? null,
        JSON.stringify(mergeStringArrays(incoming.cast).slice(0, 12)),
        incoming.runtimeMinutes ?? null,
        incoming.author ?? null,
        incoming.artist ?? null,
        incoming.latestChapter ?? null,
        incoming.originalLanguage ?? null,
        safeSourceUrl,
        incoming.sourceName ?? incoming.source,
        now,
        now,
        now
      );

    if (safeSourceUrl) {
      this.db
        .prepare(
          `INSERT OR IGNORE INTO media_sources (media_id, source_name, source_url, scraped_at)
           VALUES (?, ?, ?, ?)`
        )
        .run(incoming.id, incoming.sourceName ?? incoming.source, safeSourceUrl, now);
    }

    return { id: incoming.id, inserted: true };
  }

  public listItems(mediaType?: MediaType): StoryItem[] {
    const rows = mediaType
      ? (this.db
          .prepare('SELECT * FROM media_items WHERE media_type = ? ORDER BY rating DESC, year DESC')
          .all(mediaType) as Record<string, unknown>[])
      : (this.db
          .prepare('SELECT * FROM media_items ORDER BY updated_at DESC')
          .all() as Record<string, unknown>[]);
    return rows.map((r) => this.rowToStoryItem(r));
  }

  public getItemById(id: string): StoryItem | null {
    const row = this.db
      .prepare('SELECT * FROM media_items WHERE id = ? OR slug = ? LIMIT 1')
      .get(id, id) as Record<string, unknown> | undefined;
    return row ? this.rowToStoryItem(row) : null;
  }

  public startScrapeRun(adapter: string, category: string): number {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO scrape_runs (adapter, category, started_at, status)
         VALUES (?, ?, ?, 'running')`
      )
      .run(adapter, category, now);
    return Number(res.lastInsertRowid);
  }

  public finishScrapeRun(
    runId: number,
    stats: { itemsFound: number; itemsUpserted: number; errorsCount: number; status: 'completed' | 'failed' }
  ) {
    this.db
      .prepare(
        `UPDATE scrape_runs
         SET finished_at = ?, items_found = ?, items_upserted = ?, errors_count = ?, status = ?
         WHERE id = ?`
      )
      .run(
        new Date().toISOString(),
        stats.itemsFound,
        stats.itemsUpserted,
        stats.errorsCount,
        stats.status,
        runId
      );
  }

  public getRecentRuns(limit = 10): ScrapeRunSummary[] {
    const rows = this.db
      .prepare('SELECT * FROM scrape_runs ORDER BY id DESC LIMIT ?')
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: Number(r.id),
      adapter: String(r.adapter),
      category: String(r.category),
      startedAt: String(r.started_at),
      finishedAt: typeof r.finished_at === 'string' ? r.finished_at : null,
      itemsFound: Number(r.items_found),
      itemsUpserted: Number(r.items_upserted),
      errorsCount: Number(r.errors_count),
      status: r.status as ScrapeRunSummary['status'],
    }));
  }

  public close() {
    this.db.close();
  }
}

let sharedDb: PokayoriDatabase | null = null;

export function getPokayoriDb(): PokayoriDatabase {
  if (!sharedDb) {
    sharedDb = new PokayoriDatabase();
  }
  return sharedDb;
}
