const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

const normalizeTitle = (s: string) =>
  s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

async function request(path: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(9000);
  const combined = signal ? AbortSignal.any([timeout, signal]) : timeout;
  const response = await fetch('https://api.mangadex.org/' + path, {
    headers: { 'User-Agent': 'Pokayori/1.0' },
    signal: combined,
    cache: 'no-store',
  });
  if (!response.ok) throw new Error();
  return response.json();
}

type Series = {
  id: string;
  attributes: {
    title: Record<string, string>;
    altTitles: Record<string, string>[];
  };
};
type Entry = {
  id: string;
  attributes: {
    chapter: string | null;
    title: string | null;
    externalUrl?: string | null;
    pages: number;
  };
};

function findBestSeries(list: Series[], candidates: string[]): Series | undefined {
  const accepted = new Set(candidates.map(normalizeTitle).filter(Boolean));
  // 1. Exact normalized match
  const exact = list.find((s) =>
    [s.attributes.title, ...(s.attributes.altTitles || [])].some((group) =>
      Object.values(group || {}).some((t) => accepted.has(normalizeTitle(t)))
    )
  );
  if (exact) return exact;
  // 2. Substring match for longer titles
  return list.find((s) =>
    [s.attributes.title, ...(s.attributes.altTitles || [])].some((group) =>
      Object.values(group || {}).some((t) => {
        const norm = normalizeTitle(t);
        if (norm.length < 4) return false;
        for (const target of accepted) {
          if (target.length >= 4 && (norm.includes(target) || target.includes(norm))) {
            return true;
          }
        }
        return false;
      })
    )
  );
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const title = params.get('title')?.trim();
  const alternative = params.get('alternative')?.trim().slice(0, 200);
  const chapter = params.get('chapter');
  const offset = Number(params.get('offset'));
  const invalid = () => Response.json({ error: 'Invalid request' }, { status: 400 });

  try {
    if (chapter) {
      if (!uuid.test(chapter)) return invalid();
      const result = await request('at-home/server/' + chapter + '?forcePort443=true', req.signal);
      const base = new URL(result.baseUrl);
      if (
        base.protocol !== 'https:' ||
        (!base.hostname.endsWith('.mangadex.network') && !base.hostname.endsWith('.mangadex.org'))
      ) {
        throw new Error();
      }
      const pages = result.chapter.data.map(
        (file: string) =>
          base.origin +
          '/data/' +
          encodeURIComponent(result.chapter.hash) +
          '/' +
          encodeURIComponent(file)
      );
      if (!pages.length) throw new Error();
      return Response.json({ pages }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    if (!title || title.length > 200 || !Number.isInteger(offset) || offset < 0 || offset > 9900) {
      return invalid();
    }

    const searchTitles = [...new Set([title, alternative].filter((t): t is string => Boolean(t)))];
    let match: Series | undefined;
    for (const candidate of searchTitles) {
      const series = (await request(
        'manga?limit=10&title=' + encodeURIComponent(candidate),
        req.signal
      )) as { data?: Series[] };
      match = findBestSeries(series.data ?? [], searchTitles);
      if (match) break;
    }

    if (!match) {
      return Response.json({ list: [], more: false }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const feed = (await request(
      'manga/' + match.id + '/feed?translatedLanguage[]=en&order[chapter]=asc&limit=100&offset=' + offset,
      req.signal
    )) as { data?: Entry[]; total?: number };

    const list = (feed.data ?? [])
      .filter((c) => !c.attributes.externalUrl && c.attributes.pages > 0)
      .sort((a, b) => {
        const na = Number.parseFloat(a.attributes.chapter ?? '');
        const nb = Number.parseFloat(b.attributes.chapter ?? '');
        if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
        return (a.attributes.chapter ?? '').localeCompare(b.attributes.chapter ?? '', undefined, {
          numeric: true,
        });
      })
      .map((c) => ({
        id: c.id,
        chapter: c.attributes.chapter ?? null,
        label: ['Ch. ' + (c.attributes.chapter ?? 'Special'), c.attributes.title]
          .filter(Boolean)
          .join(' · '),
      }));

    return Response.json(
      { list, more: offset + 100 < Math.min(feed.total ?? 0, 10000) },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return Response.json({ error: 'MangaDex unavailable' }, { status: 502 });
  }
}
