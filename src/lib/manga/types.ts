export type MangaProviderId = 'mangadex' | 'atsumaru' | 'komga' | 'mangakatana';

export type MangaProviderErrorCode =
  | 'INVALID_REQUEST'
  | 'NOT_FOUND'
  | 'EXTERNAL_ONLY'
  | 'NO_PAGES'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'UPSTREAM_ERROR';

export interface MangaProviderInfo {
  id: MangaProviderId;
  displayName: string; // Gintama-inspired server name (e.g. Tsukuyo, Otose)
  sourceName: string; // Upstream source name for attribution (e.g. MangaDex, Komga)
  attributionUrl: string;
  enabled: boolean;
  priority: number;
  selfHosted?: boolean;
  unavailableReason?: string;
}

export interface SeriesMatchQuery {
  title: string;
  alternativeTitles?: string[];
  mediaType?: 'manga' | 'manhwa' | 'manhua';
  originalLanguage?: string | null;
  year?: number | null;
  author?: string | null;
  artist?: string | null;
  anilistId?: number | null;
  malId?: number | null;
}

export interface NormalizedMangaSeries {
  providerId: MangaProviderId;
  seriesId: string;
  title: string;
  alternativeTitles: string[];
  originalLanguage: string | null;
  coverImage: string | null;
  description: string | null;
  status: string | null;
  year: number | null;
  authors: string[];
  artists: string[];
  externalIds: {
    anilist?: number;
    mal?: number;
    kitsu?: string;
    mangaUpdates?: string;
  };
}

export interface ChapterAlternative {
  id: string;
  scanlationGroup: string | null;
  scanlationGroupUrl: string | null;
  pageCount: number;
  externalUrl: string | null;
  label: string;
}

export interface NormalizedChapter {
  id: string;
  providerId: MangaProviderId;
  seriesId: string;
  chapter: string | null;
  chapterNumber: number | null;
  title: string | null;
  volume: string | null;
  language: string;
  scanlationGroup: string | null;
  scanlationGroupUrl: string | null;
  pageCount: number;
  publishAt: string | null;
  externalUrl: string | null;
  label: string;
  alternatives?: ChapterAlternative[];
}

export interface NormalizedChapterFeed {
  provider: MangaProviderInfo;
  series: NormalizedMangaSeries | null;
  chapters: NormalizedChapter[];
  total: number;
  offset: number;
  more: boolean;
}

export interface NormalizedChapterPages {
  provider: MangaProviderInfo;
  chapterId: string;
  pages: string[];
  dataSaverPages: string[];
  pageCount: number;
  expiresAt: number;
}

export class MangaProviderError extends Error {
  readonly code: MangaProviderErrorCode;
  readonly status: number;
  readonly retryAfterSeconds?: number;

  constructor(
    code: MangaProviderErrorCode,
    message: string,
    status = 502,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'MangaProviderError';
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface MangaChapterProvider {
  readonly info: MangaProviderInfo;
  matchSeries(query: SeriesMatchQuery, signal?: AbortSignal): Promise<NormalizedMangaSeries | null>;
  getChapters(
    series: NormalizedMangaSeries,
    options: { language?: string; offset?: number; limit?: number },
    signal?: AbortSignal
  ): Promise<NormalizedChapterFeed>;
  getChapterPages(
    chapterId: string,
    signal?: AbortSignal,
    options?: { bypassCache?: boolean }
  ): Promise<NormalizedChapterPages>;
}
