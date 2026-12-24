'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { StoryDetailPayload } from '@/types/story';
import { storyPath } from '@/lib/catalog/storyUrl';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';
import { getChapterPage, peekChapterPage } from '@/lib/manga/chapterCatalogClient';

type Edition = { id: string; label: string; externalUrl: string | null };
type Chapter = {
  id: string; chapter: string | null; title: string | null; volume: string | null;
  label: string; publishAt?: string | null; externalUrl: string | null; alternatives?: Edition[];
};
type Provider = { id: string; displayName: string };
type Feed = { list: Chapter[]; more: boolean; availableProviders: Provider[]; error?: string };
const languages = [['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['pt-br', 'Portuguese (Brazil)'], ['id', 'Indonesian'], ['ja', 'Japanese']];
const NO_CHAPTERS: (Chapter & { offset: number })[] = [];

function hash(id: string) {
  let value = 0;
  for (const char of id) value = (Math.imul(value, 31) + char.charCodeAt(0)) | 0;
  return value;
}

export function ChapterBrowser({ story }: { story: StoryDetailPayload['story'] }) {
  const [provider, setProvider] = useState('mangakatana');
  const [language, setLanguage] = useState('en');
  const [ready, setReady] = useState(false);
  const [catalog, setCatalog] = useState<{ key: string; chapters: (Chapter & { offset: number })[] }>({ key: '', chapters: [] });
  const [providers, setProviders] = useState<Provider[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [descending, setDescending] = useState(true);
  const [limit, setLimit] = useState(30);
  const [volumes, setVolumes] = useState(false);
  const [saved, setSaved] = useState<{ last: string | null; read: Set<string>; started: Set<string> }>({ last: null, read: new Set(), started: new Set() });

  useEffect(() => {
    try {
      const key = 'pokayori:chapter:' + story.id;
      setProvider(localStorage.getItem(key + ':provider') || 'mangakatana');
      setLanguage(localStorage.getItem(key + ':language') || 'en');
    } catch {}
    setReady(true);
  }, [story.id]);

  const params = new URLSearchParams({ storyId: story.id, title: story.title, mediaType: story.mediaType, provider, language });
    if (story.nativeTitle) params.set('alternative', story.nativeTitle);
    if (story.alternativeTitles?.length) params.set('alternatives', story.alternativeTitles.join('|'));
    if (story.originalLanguage) params.set('originalLanguage', story.originalLanguage);
    if (story.year) params.set('year', String(story.year));
    if (story.author) params.set('author', story.author);
    if (story.malId) params.set('malId', String(story.malId));
    const aniId = /^anilist-(?:manga|manhwa)-(\d+)$/.exec(story.id)?.[1];
    if (aniId) params.set('anilistId', aniId);
  const catalogKey = params.toString();
  const chapters = catalog.key === catalogKey ? catalog.chapters : NO_CHAPTERS;

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    setLoading(true); setError(''); setLimit(30);
    const params = new URLSearchParams(catalogKey);
    let usable = false;
    const publish = (all: (Chapter & { offset: number })[], complete = false) => {
      const next = [...all];
      setCatalog(previous => previous.key === catalogKey && !complete && previous.chapters.length > next.length
        ? previous : { key: catalogKey, chapters: next });
    };
    async function load() {
      const all: (Chapter & { offset: number })[] = [];
      const ids = new Set<string>();
      // Restore every available cached page before waiting on a revalidation.
      const restored: (Chapter & { offset: number })[] = [];
      const cachedIds = new Set<string>();
      for (let offset = 0; offset <= 9900; offset += 100) {
        params.set('offset', String(offset));
        const cached = peekChapterPage(params.toString()) as Feed | undefined;
        if (!cached?.list.length) break;
        for (const chapter of cached.list) if (!cachedIds.has(chapter.id)) {
          cachedIds.add(chapter.id); restored.push({ ...chapter, offset });
        }
        setProviders(cached.availableProviders || []);
        if (!cached.more) break;
      }
      if (restored.length) {
        publish(restored);
        usable = true;
        setLoading(false);
      }
      for (let offset = 0; offset <= 9900; offset += 100) {
        params.set('offset', String(offset));
        const key = params.toString();
        const feed = await getChapterPage(key, controller.signal) as Feed;
        if (controller.signal.aborted) return;
        if (offset === 0) { all.length = 0; ids.clear(); }
        for (const chapter of feed.list) {
          if (!ids.has(chapter.id)) { ids.add(chapter.id); all.push({ ...chapter, offset }); }
        }
        usable = all.length > 0;
        publish(all, !feed.more); setProviders(feed.availableProviders || []);
        setLoading(false);
        if (!feed.more) break;
      }
      setLoading(false);
    }
    void load().catch((err: Error) => {
      if (!controller.signal.aborted) {
        setError(usable ? 'Some chapters could not be loaded.' : err.message || 'Could not load chapters.'); setLoading(false);
        if (!usable) void fetch('/api/chapters?providers=1', { signal: controller.signal }).then(r => r.json()).then(data => {
          if (!controller.signal.aborted && Array.isArray(data.providers)) setProviders(data.providers.filter((p: Provider & { enabled?: boolean }) => p.enabled));
        }).catch(() => {});
      }
    });
    return () => controller.abort();
  }, [ready, catalogKey, retry]);

  useEffect(() => {
    try {
      const last = localStorage.getItem('pokayori:chapter:' + story.id);
      const read = new Set<string>(), started = new Set<string>();
      for (const chapter of chapters) {
        for (const id of [chapter.id, ...(chapter.alternatives ?? []).map(alt => alt.id)]) {
          const suffix = story.id + ':' + hash(id);
          if (localStorage.getItem('pokayori:reader:done:' + suffix) === '1') read.add(chapter.id);
          else if (Number(localStorage.getItem('pokayori:reader:' + suffix)) > 0) started.add(chapter.id);
        }
      }
      setSaved({ last, read, started });
    } catch {}
  }, [chapters, story.id]);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    return chapters.filter(ch => !term || [ch.chapter, ch.title, ch.label].some(v => v?.toLowerCase().includes(term)))
      .sort((a, b) => {
        const av = a.chapter === null ? Infinity : Number(a.chapter);
        const bv = b.chapter === null ? Infinity : Number(b.chapter);
        const diff = (Number.isFinite(av) && Number.isFinite(bv) ? av - bv : 0) ||
          (a.chapter ?? '').localeCompare(b.chapter ?? '', undefined, { numeric: true }) ||
          (a.volume ?? '').localeCompare(b.volume ?? '', undefined, { numeric: true });
        return descending ? -diff : diff;
      });
  }, [chapters, query, descending]);
  const shown = results.slice(0, limit);
  const hasVolumes = chapters.some(ch => ch.volume);
  const groups = volumes && hasVolumes ? [...new Set(shown.map(ch => ch.volume))] : [undefined];
  const changeProvider = (value: string) => {
    setProvider(value); setVolumes(false);
    try { localStorage.setItem('pokayori:chapter:' + story.id + ':provider', value); } catch {}
  };
  const changeLanguage = (value: string) => {
    setLanguage(value);
    try { localStorage.setItem('pokayori:chapter:' + story.id + ':language', value); } catch {}
  };

  return <section aria-labelledby="chapter-browser-heading" className="chapter-browser space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="chapter-browser-heading" className="font-display text-xl font-semibold text-ink">Chapters</h2>
      <div className="flex flex-wrap gap-2 text-xs text-muted">
        <select aria-label="Chapter source" value={provider} onChange={e => changeProvider(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-2">
          {[...providers.filter(p => p.id !== provider), ...providers.filter(p => p.id === provider)].length
            ? [...providers].sort((a, b) => a.id === provider ? -1 : b.id === provider ? 1 : 0).map(p => <option key={p.id} value={p.id}>{p.displayName}</option>)
            : <option value={provider}>{provider}</option>}
        </select>
        {provider === 'mangadex' && <select aria-label="Chapter language" value={language} onChange={e => changeLanguage(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-2">
          {languages.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>}
      </div>
    </div>
    <div className="flex flex-wrap gap-2">
      <input aria-label="Search chapters" placeholder="Search chapters" value={query} onChange={e => { setQuery(e.target.value); setLimit(30); }} className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink" />
      <select aria-label="Chapter order" value={descending ? 'desc' : 'asc'} onChange={e => { setDescending(e.target.value === 'desc'); setLimit(30); }} className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink">
        <option value="desc">Descending</option><option value="asc">Ascending</option>
      </select>
      {hasVolumes && <button type="button" aria-pressed={volumes} onClick={() => setVolumes(v => !v)} className="rounded-lg border border-border px-3 text-sm text-accent">Group by volume</button>}
    </div>
    {loading && chapters.length === 0 && <div role="status" aria-label="Loading chapters" className="space-y-2 motion-reduce:animate-none">
      {[0, 1, 2].map(n => <div key={n} className="h-14 animate-pulse rounded-lg bg-surface motion-reduce:animate-none" />)}
    </div>}
    {error && <p role="alert" className="text-sm text-muted">{error} <button onClick={() => setRetry(n => n + 1)} className="text-accent underline">{chapters.length ? 'Load remaining chapters' : 'Retry'}</button></p>}
    {!loading && !error && results.length === 0 && <p className="text-sm text-muted">No chapters found.</p>}
    {groups.map((volume, index) => <div key={volume ?? index} className="space-y-2">
      {volume !== undefined && <h3 className="font-display text-lg text-ink">{volume ? 'Volume ' + volume : 'Other chapters'}</h3>}
      {shown.filter(ch => volume === undefined || ch.volume === volume).map(ch => {
        const last = saved.last === ch.id || Boolean(ch.alternatives?.some(alt => alt.id === saved.last));
        const status = saved.read.has(ch.id) ? 'Read' : saved.started.has(ch.id) || last ? 'In progress' : null;
        const params = new URLSearchParams({ open: '1', chapterId: ch.id, chapterProvider: provider, chapterLanguage: language, chapterOffset: String(ch.offset) });
        if (ch.chapter) params.set('chapter', ch.chapter);
        const href = storyPath(story) + '?' + params;
        const external = ch.externalUrl && sanitizeExternalUrl(ch.externalUrl);
        const row = <><span className="min-w-0"><span className="block font-medium text-ink">{ch.chapter ? 'Chapter ' + ch.chapter : ch.label}{ch.title && ' · ' + ch.title}</span>
          {ch.publishAt && !Number.isNaN(Date.parse(ch.publishAt)) && <span className="text-xs text-muted">{new Date(ch.publishAt).toLocaleDateString()}</span>}</span>
          {status && <span className="shrink-0 text-xs text-accent">{status}</span>}</>;
        const cls = 'flex items-center justify-between gap-3 rounded-lg border px-4 py-3 hover:bg-surface ' + (last ? 'border-accent bg-surface' : 'border-border');
        return <div key={ch.id} className="space-y-1">
          {external ? <a href={external} target="_blank" rel="noopener noreferrer" className={cls}>{row}</a>
            : <Link href={href} className={cls}>{row}</Link>}
          {Boolean(ch.alternatives?.length) && <details className="text-xs text-muted">
            <summary className="cursor-pointer">Other editions</summary>
            {ch.alternatives?.map(edition => {
              const externalEdition = edition.externalUrl && sanitizeExternalUrl(edition.externalUrl);
              const editionParams = new URLSearchParams(params);
              editionParams.set('chapterId', edition.id);
              return externalEdition ? <a key={edition.id} href={externalEdition} target="_blank" rel="noopener noreferrer" className="mr-3 text-accent">{edition.label}</a>
                : <Link key={edition.id} href={storyPath(story) + '?' + editionParams} className="mr-3 text-accent">{edition.label}</Link>;
            })}
          </details>}
        </div>;
      })}
    </div>)}
    {shown.length < results.length && <button type="button" onClick={() => setLimit(n => n + 30)} className="rounded-lg border border-border px-4 py-2 text-sm text-accent">Load more</button>}
    {loading && chapters.length > 0 && <p role="status" className="text-xs text-muted">Loading more chapters…</p>}
  </section>;
}
