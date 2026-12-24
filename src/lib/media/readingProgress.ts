export type ReadingProgress = {
  chapterId: string;
  chapterNumber: string | null;
  page: number;
  pageCount: number;
  source: string | null;
  language: string | null;
  updatedAt: number;
};

export const readingProgressKey = (storyId: string) => `pokayori:chapter:${storyId}:reading-progress`;

export function readReadingProgress(storage: Storage, storyId: string): ReadingProgress | null {
  try {
    const raw = storage.getItem(readingProgressKey(storyId));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<ReadingProgress>;
    if (typeof value.chapterId !== 'string' || !value.chapterId ||
      !Number.isInteger(value.page) || (value.page ?? 0) < 1 ||
      !Number.isInteger(value.pageCount) || (value.pageCount ?? 0) < 1 ||
      !Number.isFinite(value.updatedAt)) return null;
    return {
      chapterId: value.chapterId,
      chapterNumber: typeof value.chapterNumber === 'string' ? value.chapterNumber : null,
      page: Math.min(value.page!, value.pageCount!),
      pageCount: value.pageCount!,
      source: typeof value.source === 'string' ? value.source : null,
      language: typeof value.language === 'string' ? value.language : null,
      updatedAt: value.updatedAt!,
    };
  } catch { return null; }
}

export function saveReadingProgress(storage: Storage, storyId: string, progress: ReadingProgress) {
  if (!storyId || !progress.chapterId || !Number.isInteger(progress.page) || progress.page < 1 ||
    !Number.isInteger(progress.pageCount) || progress.pageCount < 1) return;
  try {
    storage.setItem(readingProgressKey(storyId), JSON.stringify({
      ...progress,
      page: Math.min(progress.page, progress.pageCount),
      chapterNumber: progress.chapterNumber || null,
      source: progress.source || null,
      language: progress.language || null,
    } satisfies ReadingProgress));
  } catch { /* Keep the reader usable if browser storage is unavailable. */ }
}
