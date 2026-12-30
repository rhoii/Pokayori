'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, BookOpen, Check, ExternalLink, Layers, RotateCw, Search, X } from 'lucide-react';
import type { StoryDetailPayload } from '@/types/story';
import { storyPath } from '@/lib/catalog/storyUrl';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';
import { getChapterPage, peekChapterPage } from '@/lib/manga/chapterCatalogClient';
import { Select } from '@/components/ui/Select';

type Edition = { id: string; label: string; externalUrl: string | null };
type Chapter = {
  id: string;
  chapter: string | null;
  title: string | null;
  volume: string | null;
  label: string;
  publishAt?: string | null;
  scanlationGroup?: string | null;
  externalUrl: string | null;
  alternatives?: Edition[];
};
type Provider = { id: string; displayName: string };
type Feed = { list: Chapter[]; more: boolean; availableProviders: Provider[]; error?: string };

const LANGUAGE_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'pt-br', label: 'Portuguese (Brazil)' },
  { value: 'id', label: 'Indonesian' },
  { value: 'ja', label: 'Japanese' },
];

const NO_CHAPTERS: (Chapter & { offset: number })[] = [];

function hash(id: string) {
  let value = 0;
  for (const char of id) value = (Math.imul(value, 31) + char.charCodeAt(0)) | 0;
  return value;
}

function formatChapterDate(iso?: string | null): { short: string; full: string } | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  const full = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const diffDays = Math.floor((Date.now() - ms) / 86_400_000);
  if (diffDays >= 0) {
    if (diffDays === 0) return { short: 'Today', full };
    if (diffDays === 1) return { short: 'Yesterday', full };
    if (diffDays < 7) return { short: `${diffDays}d ago`, full };
  }
  const sameYear = date.getUTCFullYear() === new Date().getUTCFullYear();
  const short = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
  return { short, full };
}

export function ChapterBrowser({ story }: { story: StoryDetailPayload['story'] }) {
  const [provider, setProvider] = useState('mangakatana');
  const [language, setLanguage] = useState('en');
  const [ready, setReady] = useState(false);
  const [catalog, setCatalog] = useState<{ key: string; chapters: (Chapter & { offset: number })[] }>({
    key: '',
    chapters: [],
  });
  const [providers, setProviders] = useState<Provider[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [descending, setDescending] = useState(true);
  const [limit, setLimit] = useState(30);
  const [volumes, setVolumes] = useState(false);
  const [saved, setSaved] = useState<{ last: string | null; read: Set<string>; started: Set<string> }>({
    last: null,
    read: new Set(),
    started: new Set(),
  });

  useEffect(() => {
    try {
      const key = 'pokayori:chapter:' + story.id;
      setProvider(localStorage.getItem(key + ':provider') || 'mangakatana');
      setLanguage(localStorage.getItem(key + ':language') || 'en');
    } catch {}
    setReady(true);
  }, [story.id]);

  const params = new URLSearchParams({
    storyId: story.id,
    title: story.title,
    mediaType: story.mediaType,
    provider,
    language,
  });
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
    setLoading(true);
    setError('');
    setLimit(30);
    const params = new URLSearchParams(catalogKey);
    let usable = false;
    const publish = (all: (Chapter & { offset: number })[], complete = false) => {
      const next = [...all];
      setCatalog((previous) =>
        previous.key === catalogKey && !complete && previous.chapters.length > next.length
          ? previous
          : { key: catalogKey, chapters: next }
      );
    };
    async function load() {
      const all: (Chapter & { offset: number })[] = [];
      const ids = new Set<string>();
      const restored: (Chapter & { offset: number })[] = [];
      const cachedIds = new Set<string>();
      for (let offset = 0; offset <= 9900; offset += 100) {
        params.set('offset', String(offset));
        const cached = peekChapterPage(params.toString()) as Feed | undefined;
        if (!cached?.list.length) break;
        for (const chapter of cached.list) {
          if (!cachedIds.has(chapter.id)) {
            cachedIds.add(chapter.id);
            restored.push({ ...chapter, offset });
          }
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
        const feed = (await getChapterPage(key, controller.signal)) as Feed;
        if (controller.signal.aborted) return;
        if (offset === 0) {
          all.length = 0;
          ids.clear();
        }
        for (const chapter of feed.list) {
          if (!ids.has(chapter.id)) {
            ids.add(chapter.id);
            all.push({ ...chapter, offset });
          }
        }
        usable = all.length > 0;
        publish(all, !feed.more);
        setProviders(feed.availableProviders || []);
        setLoading(false);
        if (!feed.more) break;
      }
      setLoading(false);
    }
    void load().catch((err: Error) => {
      if (!controller.signal.aborted) {
        setError(usable ? 'Some chapters could not be loaded.' : err.message || 'Could not load chapters.');
        setLoading(false);
        if (!usable) {
          void fetch('/api/chapters?providers=1', { signal: controller.signal })
            .then((r) => r.json())
            .then((data) => {
              if (!controller.signal.aborted && Array.isArray(data.providers)) {
                setProviders(data.providers.filter((p: Provider & { enabled?: boolean }) => p.enabled));
              }
            })
            .catch(() => {});
        }
      }
    });
    return () => controller.abort();
  }, [ready, catalogKey, retry]);

  useEffect(() => {
    try {
      const last = localStorage.getItem('pokayori:chapter:' + story.id);
      const read = new Set<string>();
      const started = new Set<string>();
      for (const chapter of chapters) {
        for (const id of [chapter.id, ...(chapter.alternatives ?? []).map((alt) => alt.id)]) {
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
    return chapters
      .filter((ch) => !term || [ch.chapter, ch.title, ch.label].some((v) => v?.toLowerCase().includes(term)))
      .sort((a, b) => {
        const av = a.chapter === null ? Infinity : Number(a.chapter);
        const bv = b.chapter === null ? Infinity : Number(b.chapter);
        const diff =
          (Number.isFinite(av) && Number.isFinite(bv) ? av - bv : 0) ||
          (a.chapter ?? '').localeCompare(b.chapter ?? '', undefined, { numeric: true }) ||
          (a.volume ?? '').localeCompare(b.volume ?? '', undefined, { numeric: true });
        return descending ? -diff : diff;
      });
  }, [chapters, query, descending]);

  const shown = results.slice(0, limit);
  const remainingCount = Math.max(0, results.length - shown.length);
  const hasVolumes = chapters.some((ch) => ch.volume);
  const groups = volumes && hasVolumes ? [...new Set(shown.map((ch) => ch.volume))] : [undefined];

  const providerOptions = useMemo(() => {
    if (!providers.length) return [{ value: provider, label: provider === 'mangakatana' ? 'Kagura' : provider }];
    return providers.map((p) => ({ value: p.id, label: p.displayName }));
  }, [providers, provider]);

  const changeProvider = (value: string) => {
    setProvider(value);
    setVolumes(false);
    try {
      localStorage.setItem('pokayori:chapter:' + story.id + ':provider', value);
    } catch {}
  };
  const changeLanguage = (value: string) => {
    setLanguage(value);
    try {
      localStorage.setItem('pokayori:chapter:' + story.id + ':language', value);
    } catch {}
  };

  return (
    <section aria-labelledby="chapter-browser-heading" className="chapter-browser space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 id="chapter-browser-heading" className="font-display text-2xl font-semibold tracking-tight text-ink">
            Chapters
          </h2>
          {chapters.length > 0 && (
            <span className="text-xs font-medium tabular-nums text-muted">
              {query.trim()
                ? `${results.length} of ${chapters.length}`
                : `${chapters.length} ${chapters.length === 1 ? 'chapter' : 'chapters'}`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Chapter source"
            size="sm"
            value={provider}
            options={providerOptions}
            onValueChange={changeProvider}
          />
          {provider === 'mangadex' && (
            <Select
              aria-label="Chapter language"
              size="sm"
              value={language}
              options={LANGUAGE_OPTIONS}
              onValueChange={changeLanguage}
            />
          )}
        </div>
      </div>

      {/* Cohesive search & sort toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex min-w-[200px] flex-1 items-center rounded-xl border border-border-subtle bg-surface px-3 transition-colors focus-within:border-accent/60">
          <Search size={15} className="shrink-0 text-muted" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search chapters"
            placeholder="Find chapter number or title…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(30);
            }}
            className="h-10 w-full appearance-none border-0 bg-transparent pl-2.5 pr-7 text-sm text-ink placeholder:text-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear chapter search"
              onClick={() => {
                setQuery('');
                setLimit(30);
              }}
              className="absolute right-2 flex h-6 w-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-ink"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setDescending((v) => !v);
            setLimit(30);
          }}
          aria-label={descending ? 'Sort oldest first' : 'Sort newest first'}
          className="pk-touch-target inline-flex h-10 items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:border-accent/50 hover:bg-elevated"
        >
          <ArrowDownUp size={14} className="text-muted" aria-hidden="true" />
          <span>{descending ? 'Newest first' : 'Oldest first'}</span>
        </button>

        {hasVolumes && (
          <button
            type="button"
            aria-pressed={volumes}
            onClick={() => setVolumes((v) => !v)}
            className={`pk-touch-target inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors ${
              volumes
                ? 'border-accent/50 bg-accent-subtle text-accent'
                : 'border-border-subtle bg-surface text-muted hover:border-accent/40 hover:text-ink'
            }`}
          >
            <Layers size={14} aria-hidden="true" />
            <span>Volumes</span>
          </button>
        )}
      </div>

      {/* Loading skeleton */}
      {loading && chapters.length === 0 && (
        <div
          role="status"
          aria-label="Loading chapters"
          className="divide-y divide-border-subtle/70 overflow-hidden rounded-xl border border-border-subtle bg-surface/40"
        >
          {Array.from({ length: 6 }, (_, n) => (
            <div key={n} className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div className="flex items-center gap-4">
                <div className="pk-shimmer h-4 w-14 rounded bg-elevated" />
                <div className="pk-shimmer h-4 w-44 rounded bg-elevated" />
              </div>
              <div className="pk-shimmer h-3.5 w-20 rounded bg-elevated" />
            </div>
          ))}
        </div>
      )}

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface/60 px-4 py-3 text-sm text-muted"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-elevated px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent-subtle"
          >
            <RotateCw size={12} aria-hidden="true" />
            <span>{chapters.length ? 'Load remaining' : 'Retry'}</span>
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && results.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border-subtle bg-surface/40 py-10 text-center text-sm text-muted">
          <BookOpen size={20} className="text-muted/70" aria-hidden="true" />
          <p>{query.trim() ? `No chapters match "${query.trim()}".` : 'No chapters available from this source yet.'}</p>
        </div>
      )}

      {/* Grouped / flat chapter ledger */}
      <div className="space-y-6">
        {groups.map((volume, index) => {
          const groupRows = shown.filter((ch) => volume === undefined || ch.volume === volume);
          if (!groupRows.length) return null;
          return (
            <div key={volume ?? index} className="space-y-2.5">
              {volume !== undefined && (
                <div className="flex items-center gap-3 px-1">
                  <h3 className="font-display text-base font-semibold text-ink">
                    {volume ? `Volume ${volume}` : 'Other chapters'}
                  </h3>
                  <span className="h-px flex-1 bg-border-subtle" aria-hidden="true" />
                  <span className="text-[11px] tabular-nums text-muted">
                    {groupRows.length} {groupRows.length === 1 ? 'ch.' : 'chs.'}
                  </span>
                </div>
              )}

              <div className="divide-y divide-border-subtle/70 overflow-hidden rounded-xl border border-border-subtle bg-surface/45">
                {groupRows.map((ch) => {
                  const last = saved.last === ch.id || Boolean(ch.alternatives?.some((alt) => alt.id === saved.last));
                  const isRead = saved.read.has(ch.id);
                  const isStarted = !isRead && (saved.started.has(ch.id) || last);
                  const rowParams = new URLSearchParams({
                    open: '1',
                    chapterId: ch.id,
                    chapterProvider: provider,
                    chapterLanguage: language,
                    chapterOffset: String(ch.offset),
                  });
                  if (ch.chapter) rowParams.set('chapter', ch.chapter);
                  const href = storyPath(story) + '?' + rowParams;
                  const external = ch.externalUrl && sanitizeExternalUrl(ch.externalUrl);
                  const releaseDate = formatChapterDate(ch.publishAt);
                  const chapterTag =
                    ch.chapter === '0'
                      ? 'Oneshot'
                      : ch.chapter
                        ? `Ch. ${ch.chapter}`
                        : 'Special';
                  const rowTitle = ch.title || (ch.chapter === '0' ? 'Oneshot' : ch.chapter ? `Chapter ${ch.chapter}` : ch.label);

                  const rowContent = (
                    <>
                      {last && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-accent"
                        />
                      )}

                      <div className="flex min-w-0 flex-1 items-baseline gap-3 sm:gap-4">
                        <span
                          className={`w-[4.75rem] shrink-0 text-xs font-semibold tabular-nums ${
                            last ? 'text-accent' : isRead ? 'text-muted/70' : 'text-muted'
                          }`}
                        >
                          {chapterTag}
                        </span>
                        <span
                          className={`min-w-0 flex-1 truncate text-sm transition-colors group-hover:text-accent ${
                            last
                              ? 'font-semibold text-ink'
                              : isRead
                                ? 'font-normal text-muted'
                                : 'font-medium text-ink'
                          }`}
                        >
                          {rowTitle}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 text-xs">
                        {releaseDate && (
                          <time
                            dateTime={ch.publishAt ?? undefined}
                            title={`Released ${releaseDate.full}`}
                            className="tabular-nums text-muted/85"
                          >
                            {releaseDate.short}
                          </time>
                        )}
                        {isStarted ? (
                          <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-semibold text-accent">
                            Reading
                          </span>
                        ) : isRead ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
                            <Check size={12} className="text-accent" aria-hidden="true" />
                            <span className="hidden sm:inline">Read</span>
                          </span>
                        ) : null}
                        {external && <ExternalLink size={13} className="text-muted" aria-hidden="true" />}
                      </div>
                    </>
                  );

                  const rowCls =
                    'group relative flex items-center justify-between gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-elevated/60 ' +
                    (last ? 'bg-elevated/45' : '');

                  return (
                    <div key={ch.id}>
                      {external ? (
                        <a href={external} target="_blank" rel="noopener noreferrer" className={rowCls}>
                          {rowContent}
                        </a>
                      ) : (
                        <Link href={href} className={rowCls}>
                          {rowContent}
                        </Link>
                      )}
                      {Boolean(ch.alternatives?.length) && (
                        <details className="border-t border-border-subtle/40 bg-bg/30 px-4 py-2 text-xs text-muted">
                          <summary className="cursor-pointer select-none font-medium text-muted hover:text-ink">
                            Other editions ({ch.alternatives!.length})
                          </summary>
                          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5 pl-1">
                            {ch.alternatives?.map((edition) => {
                              const externalEdition = edition.externalUrl && sanitizeExternalUrl(edition.externalUrl);
                              const editionParams = new URLSearchParams(rowParams);
                              editionParams.set('chapterId', edition.id);
                              return externalEdition ? (
                                <a
                                  key={edition.id}
                                  href={externalEdition}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-accent hover:underline"
                                >
                                  <span>{edition.label}</span>
                                  <ExternalLink size={11} aria-hidden="true" />
                                </a>
                              ) : (
                                <Link
                                  key={edition.id}
                                  href={storyPath(story) + '?' + editionParams}
                                  className="text-accent hover:underline"
                                >
                                  {edition.label}
                                </Link>
                              );
                            })}
                          </div>
                        </details>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination & loading more footer */}
      {(remainingCount > 0 || (loading && chapters.length > 0)) && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {remainingCount > 0 && (
            <button
              type="button"
              onClick={() => setLimit((n) => n + 40)}
              className="pk-touch-target inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:border-accent/60 hover:bg-elevated hover:text-accent"
            >
              <span>Show more chapters</span>
              <span className="tabular-nums text-muted">({remainingCount} more)</span>
            </button>
          )}
          {loading && chapters.length > 0 && (
            <p role="status" className="text-xs text-muted">
              Loading more chapters…
            </p>
          )}
        </div>
      )}
    </section>
  );
}
