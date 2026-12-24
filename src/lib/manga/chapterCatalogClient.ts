type CatalogPage = { list: unknown[]; more: boolean };
type Entry<T> = { value: T; at: number };
const pages = new Map<string, Entry<CatalogPage>>();
const pending = new Map<string, { promise: Promise<CatalogPage>; controller: AbortController; users: number; timer?: ReturnType<typeof setTimeout> }>();
const FRESH = 120_000;
const STALE = 1_800_000;

export function peekChapterPage(key: string): CatalogPage | undefined {
  const entry = pages.get(key);
  return entry && Date.now() - entry.at < STALE ? entry.value : undefined;
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

async function fetchPage(key: string, signal: AbortSignal): Promise<CatalogPage> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch('/api/chapters?' + key, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
      });
      if (response.ok) {
        const data = await response.json();
        if (!Array.isArray(data.list)) throw new Error('Invalid chapter response.');
        return data;
      }
      const data = await response.json().catch(() => ({}));
      const error = new Error(data.error || 'Could not load chapters.');
      const retryable = [429, 502, 503, 504].includes(response.status);
      const retryAfter = Number(response.headers.get('Retry-After') || 0) * 1000;
      if (!retryable || attempt >= 2 || retryAfter > 5000) throw Object.assign(error, { permanent: true });
      await wait(Math.max(retryAfter, 400 * 2 ** attempt), signal);
    } catch (error) {
      if (signal.aborted || attempt >= 2 || (error as { permanent?: boolean })?.permanent ||
        !(error instanceof TypeError || (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)))) throw error;
      await wait(400 * 2 ** attempt, signal);
    }
  }
}

export async function getChapterPage(key: string, signal: AbortSignal): Promise<CatalogPage> {
  signal.throwIfAborted();
  const entry = pages.get(key);
  if (entry && Date.now() - entry.at < FRESH) return entry.value;
  let work = pending.get(key);
  if (!work) {
    const controller = new AbortController();
    const promise = fetchPage(key, controller.signal).then(value => {
      if (value.list.length) {
        pages.delete(key);
        if (pages.size >= 300) pages.delete(pages.keys().next().value!);
        pages.set(key, { value, at: Date.now() });
      }
      return value;
    }).catch(error => {
      const cached = peekChapterPage(key);
      if (cached && !controller.signal.aborted) return cached;
      throw error;
    }).finally(() => { if (pending.get(key) === work) pending.delete(key); });
    work = { promise, controller, users: 0 };
    pending.set(key, work);
  }
  if (work.timer) clearTimeout(work.timer);
  work.users++;
  const shared = work;
  return new Promise<CatalogPage>((resolve, reject) => {
    let done = false;
    const release = () => {
      if (done) return;
      done = true;
      signal.removeEventListener('abort', abort);
      shared.users--;
      if (!shared.users) shared.timer = setTimeout(() => {
        if (!shared.users && pending.get(key) === shared) {
          pending.delete(key);
          shared.controller.abort();
        }
      }, 0);
    };
    const abort = () => { release(); reject(signal.reason); };
    signal.addEventListener('abort', abort, { once: true });
    shared.promise.then(value => { if (!done) { release(); resolve(value); } },
      error => { if (!done) { release(); reject(error); } });
  });
}
