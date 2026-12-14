'use client';

import { OnlineChapters } from './OnlineChapters';
import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';

type Chapter = { urls: string[]; bookmark: string };

function Pages({ chapter }: { chapter: Chapter }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState<number[]>([]);
  const count = chapter.urls.length;

  function jump(number: number) {
    const box = viewport.current;
    const target = box?.children[number - 1];
    if (box && target) box.scrollTop = target.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
  }

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(chapter.bookmark));
      if (saved > 1 && saved <= chapter.urls.length) jump(saved);
    } catch { /* Storage can be disabled. */ }
  }, [chapter]);

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Button variant="secondary" disabled={page === 1} onClick={() => jump(page - 1)}>Previous</Button>
        <span className="text-sm">{page} / {count}</span>
        <Button variant="secondary" disabled={page === count} onClick={() => jump(page + 1)}>Next</Button>
      </div>
      <div ref={viewport} tabIndex={0} aria-label="Chapter pages" role="region"
        className="h-[72vh] overflow-y-auto rounded-xl bg-black"
        onScroll={event => {
          const box = event.currentTarget;
          const line = box.getBoundingClientRect().top + 2;
          let index = 0;
          while (index < count - 1 && box.children[index].getBoundingClientRect().bottom <= line) index++;
          if (index + 1 === page) return;
          setPage(index + 1);
          try { localStorage.setItem(chapter.bookmark, String(index + 1)); } catch { /* Session only */ }
        }}>
        {chapter.urls.map((url, i) => (
          <div key={i} className="mx-auto max-w-3xl last:min-h-full">
            {failed.includes(i) ? (
              <p className="p-6 text-center text-white">Page {i + 1} could not load. Check the file or direct image link.</p>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} loading="lazy" referrerPolicy="no-referrer" alt={'Page ' + (i + 1)}
                className="block min-h-32 w-full text-white"
                onError={() => setFailed(previous => [...previous, i])} />
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export function ChapterReader({ storyId, title, onlineOnly=false }: { storyId: string; title?: string; onlineOnly?:boolean }) {
  const [chapter, setChapter] = useState<Chapter>();
  const [error, setError] = useState('');
  const [links, setLinks] = useState('');

  useEffect(() => () => {
    chapter?.urls.forEach(url => {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    });
  }, [chapter]);

  function open(urls: string[], identity: string) {
    let hash = 0;
    for (const char of identity) hash = Math.imul(hash, 31) + char.charCodeAt(0) | 0;
    setError('');
    setChapter({ urls, bookmark: 'pokayori:reader:' + storyId + ':' + hash });
  }

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-surface p-4 text-ink">
      <h2 className="font-display text-xl font-semibold">Chapter reader</h2>
      {title && <OnlineChapters title={title} storyId={storyId} open={open} />}
      {!onlineOnly && <>
      <p className="text-sm text-muted">Choose one chapter of images. Files stay on this device and open in filename order. Reopen the same set to resume.</p>
      <input type="file" multiple aria-label="Choose chapter images" accept="image/jpeg,image/png,image/webp,image/avif"
        className="w-full text-sm file:mr-3 file:rounded-xl file:bg-bg file:p-3 file:text-ink"
        onChange={event => {
          const files = Array.from(event.target.files ?? []).sort((a,b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
          event.target.value = '';
          if (files.length) open(files.map(file => URL.createObjectURL(file)), JSON.stringify(files.map(f => [f.name, f.size, f.lastModified])));
        }} />
      <details>
        <summary className="cursor-pointer text-sm">Read from direct image links</summary>
        <textarea aria-label="Image links" className="my-3 w-full rounded-xl bg-bg p-3 text-sm" rows={3}
          placeholder="One HTTPS image link per line, in reading order" value={links} onChange={e => setLinks(e.target.value)} />
        <Button onClick={() => {
          const urls = links.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
          if (!urls.length || !urls.every(value => {
            try {
              const url = new URL(value);
              return url.protocol === 'https:' && !url.username && !url.password;
            } catch { return false; }
          })) return setError('Enter one valid HTTPS image link per line.');
          open(urls, urls.join('\n'));
        }}>Load pages</Button>
        {error && <p role="alert">{error}</p>}
      </details>
      </>}
      {chapter && <Pages key={chapter.bookmark} chapter={chapter} />}
    </section>
  );
}

