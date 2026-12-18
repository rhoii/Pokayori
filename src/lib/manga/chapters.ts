import type { ChapterAlternative, NormalizedChapter } from './types';

export function parseChapterNumber(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatChapterLabel(
  chapter: Pick<NormalizedChapter, 'chapter' | 'volume' | 'title' | 'scanlationGroup' | 'externalUrl'>,
  includeGroup = false
): string {
  const numPart = chapter.chapter ? `Ch. ${chapter.chapter}` : 'Oneshot / Special';
  const volPart = chapter.volume ? `Vol. ${chapter.volume} · ` : '';
  const titlePart = chapter.title?.trim() ? ` · ${chapter.title.trim()}` : '';
  const groupPart =
    includeGroup && chapter.scanlationGroup ? ` [${chapter.scanlationGroup}]` : '';
  const externalPart = chapter.externalUrl ? ' (Official)' : '';
  return `${volPart}${numPart}${titlePart}${groupPart}${externalPart}`;
}

function compareEditions(a: NormalizedChapter, b: NormalizedChapter): number {
  // 1. Native-readable chapters always beat external-only links
  if (Boolean(a.externalUrl) !== Boolean(b.externalUrl)) {
    return a.externalUrl ? 1 : -1;
  }
  // 2. Chapters with a real title beat untitled ones
  const aTitled = Boolean(a.title?.trim());
  const bTitled = Boolean(b.title?.trim());
  if (aTitled !== bTitled) {
    return aTitled ? -1 : 1;
  }
  // 3. Prefer chapters with known page counts
  if ((a.pageCount > 0) !== (b.pageCount > 0)) {
    return a.pageCount > 0 ? -1 : 1;
  }
  // 4. Stable tie-break by publishAt ascending, then id
  const aTime = a.publishAt ? Date.parse(a.publishAt) : 0;
  const bTime = b.publishAt ? Date.parse(b.publishAt) : 0;
  if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
    return aTime - bTime;
  }
  return a.id.localeCompare(b.id);
}

/**
 * Sorts chapters numerically (including decimals and specials) and groups
 * equivalent translations/editions of the same chapter so users see unique
 * chapters while preserving alternative editions for recovery/switching.
 */
export function sortAndFormatChapters(chapters: NormalizedChapter[]): NormalizedChapter[] {
  const groups = new Map<string, NormalizedChapter[]>();

  for (const ch of chapters) {
    // Preserve distinct specials (chapter === null) and distinct volumes
    const key = ch.chapter !== null ? `${ch.volume ?? ''}::${ch.chapter}` : `__special__::${ch.id}`;
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(ch);
    } else {
      groups.set(key, [ch]);
    }
  }

  const unique: NormalizedChapter[] = [];
  for (const bucket of groups.values()) {
    const ordered = [...bucket].sort(compareEditions);
    const primary = ordered[0];
    const hasAlts = ordered.length > 1;
    const alternatives: ChapterAlternative[] = ordered.slice(1).map((alt) => ({
      id: alt.id,
      scanlationGroup: alt.scanlationGroup,
      scanlationGroupUrl: alt.scanlationGroupUrl,
      pageCount: alt.pageCount,
      externalUrl: alt.externalUrl,
      label: formatChapterLabel(alt, true),
    }));

    unique.push({
      ...primary,
      label: formatChapterLabel(primary, false),
      ...(hasAlts ? { alternatives } : {}),
    });
  }

  return unique.sort((a, b) => {
    const aNum = a.chapterNumber;
    const bNum = b.chapterNumber;

    if (aNum !== null && bNum !== null && aNum !== bNum) {
      return aNum - bNum;
    }
    if (aNum !== null && bNum === null) return -1;
    if (aNum === null && bNum !== null) return 1;

    const strCmp = (a.chapter ?? '').localeCompare(b.chapter ?? '', undefined, { numeric: true });
    if (strCmp !== 0) return strCmp;

    return a.id.localeCompare(b.id);
  });
}
