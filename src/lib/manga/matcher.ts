import type { NormalizedMangaSeries, SeriesMatchQuery } from './types';

export function normalizeMangaTitle(raw: string): string {
  return raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function compactMangaTitle(raw: string): string {
  return normalizeMangaTitle(raw).replace(/\s+/g, '');
}

function bigrams(str: string): Map<string, number> {
  const map = new Map<string, number>();
  if (str.length < 2) return map;
  for (let i = 0; i < str.length - 1; i++) {
    const bg = str.slice(i, i + 2);
    map.set(bg, (map.get(bg) ?? 0) + 1);
  }
  return map;
}

export function diceSimilarity(a: string, b: string): number {
  const ca = compactMangaTitle(a);
  const cb = compactMangaTitle(b);
  if (!ca || !cb) return 0;
  if (ca === cb) return 1;
  if (ca.length < 2 || cb.length < 2) return 0;

  const ba = bigrams(ca);
  const bb = bigrams(cb);
  let overlap = 0;
  for (const [k, count] of ba) {
    const other = bb.get(k);
    if (other) overlap += Math.min(count, other);
  }
  return (2 * overlap) / (ca.length - 1 + (cb.length - 1));
}

const SPINOFF_TERMS = [
  'anthology',
  'spinoff',
  'spin off',
  'another story',
  'side story',
  'gaiden',
  'doujinshi',
  'fan colored',
  'official colored',
  'parody',
  '4 koma',
  'yonkoma',
];

function hasAnyTerm(normalized: string, terms: string[]): boolean {
  return terms.some((t) => normalized.includes(t));
}

export function scoreSeriesCandidate(
  candidate: NormalizedMangaSeries,
  query: SeriesMatchQuery
): number {
  // 1. Confirmed cross-platform identifier match (strongest signal)
  if (query.anilistId && candidate.externalIds.anilist === query.anilistId) {
    return 1000;
  }
  if (query.malId && candidate.externalIds.mal === query.malId) {
    return 980;
  }

  const queryTitles = [query.title, ...(query.alternativeTitles ?? [])]
    .map((t) => t.trim())
    .filter(Boolean);
  const candidateTitles = [candidate.title, ...candidate.alternativeTitles]
    .map((t) => t.trim())
    .filter(Boolean);

  const queryCompacts = new Set(queryTitles.map(compactMangaTitle).filter(Boolean));
  const candidateCompacts = candidateTitles.map(compactMangaTitle).filter(Boolean);

  let score = 0;
  let exactTitleMatch = false;
  let substringMatch = false;
  let bestDice = 0;

  for (const qt of queryTitles) {
    const qc = compactMangaTitle(qt);
    for (const ct of candidateTitles) {
      const cc = compactMangaTitle(ct);
      if (!qc || !cc) continue;
      if (qc === cc) {
        exactTitleMatch = true;
        bestDice = 1;
      } else {
        const sim = diceSimilarity(qt, ct);
        if (sim > bestDice) bestDice = sim;
      }
    }
  }

  if (exactTitleMatch) {
    score += 130;
  } else {
    // Substring match for longer titles (e.g. "Frieren" matching "Frieren: Beyond Journey's End")
    for (const cc of candidateCompacts) {
      if (cc.length < 5) continue;
      for (const qc of queryCompacts) {
        if (qc.length >= 5 && (cc.includes(qc) || qc.includes(cc))) {
          substringMatch = true;
          break;
        }
      }
      if (substringMatch) break;
    }
    score += Math.round(bestDice * 85);
    if (substringMatch) score += 35;
  }

  // Must have meaningful title similarity or clear prefix/substring overlap
  if (!exactTitleMatch && !substringMatch && bestDice < 0.45) {
    return -100;
  }

  // 2. Original language / format alignment (prevents manga vs manhwa cross-matches)
  const normalizeLang = (raw: string | null | undefined): string | null => {
    const lower = raw?.trim().toLowerCase();
    if (!lower) return null;
    if (lower === 'zh' || lower === 'zh-cn' || lower === 'zh-hk' || lower === 'cn') return 'zh';
    if (lower === 'ja' || lower === 'jp') return 'ja';
    if (lower === 'ko' || lower === 'kr') return 'ko';
    return lower;
  };
  const expectedLang =
    normalizeLang(query.originalLanguage) ??
    (query.mediaType === 'manhwa'
      ? 'ko'
      : query.mediaType === 'manhua'
        ? 'zh'
        : query.mediaType === 'manga'
          ? 'ja'
          : null);

  const candLang = normalizeLang(candidate.originalLanguage);
  if (expectedLang && candLang) {
    if (candLang === expectedLang) {
      score += 35;
    } else if (
      (expectedLang === 'ko' && candLang === 'ja') ||
      (expectedLang === 'ja' && candLang === 'ko')
    ) {
      score -= 45;
    } else {
      score -= 15;
    }
  }

  // 3. Publication year alignment (prevents matching later spin-offs / remakes)
  if (query.year && candidate.year) {
    const diff = Math.abs(query.year - candidate.year);
    if (diff === 0) score += 25;
    else if (diff === 1) score += 12;
    else if (diff >= 4) score -= 25;
  }

  // 4. Author / Artist alignment
  const queryCreators = [query.author, query.artist]
    .filter((c): c is string => Boolean(c && c.trim()))
    .map(compactMangaTitle)
    .filter((c) => c.length >= 3);

  if (queryCreators.length > 0) {
    const candCreators = [...candidate.authors, ...candidate.artists]
      .map(compactMangaTitle)
      .filter((c) => c.length >= 3);
    const creatorMatched = queryCreators.some((qc) =>
      candCreators.some((cc) => cc === qc || cc.includes(qc) || qc.includes(cc))
    );
    if (creatorMatched) score += 40;
  }

  // 5. Spin-off / anthology / colored penalty unless explicitly requested
  const normalizedQueryAll = queryTitles.map(normalizeMangaTitle).join(' ');
  const normalizedCandPrimary = normalizeMangaTitle(candidate.title);
  if (
    hasAnyTerm(normalizedCandPrimary, SPINOFF_TERMS) &&
    !hasAnyTerm(normalizedQueryAll, SPINOFF_TERMS)
  ) {
    score -= 65;
  }

  return score;
}

export function selectBestSeriesMatch(
  candidates: NormalizedMangaSeries[],
  query: SeriesMatchQuery,
  minScore = 55
): NormalizedMangaSeries | null {
  let best: NormalizedMangaSeries | null = null;
  let bestScore = -Infinity;

  for (const candidate of candidates) {
    const score = scoreSeriesCandidate(candidate, query);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  if (!best || bestScore < minScore) {
    return null;
  }
  return best;
}
