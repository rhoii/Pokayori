export class ChapterCatalogCache<T> {
  private entries = new Map<string, { value: T; at: number }>();
  private pending = new Map<string, Promise<T>>();
  constructor(private freshMs: number, private staleMs: number, private maxEntries = 300) {}

  async get(key: string, load: () => Promise<T>, cacheable: (value: T) => boolean,
    transient: (error: unknown) => boolean): Promise<T> {
    const cached = this.entries.get(key);
    if (cached && Date.now() - cached.at < this.freshMs) return cached.value;
    const existing = this.pending.get(key);
    if (existing) return existing;
    const task = Promise.resolve().then(load).then(value => {
      if (cacheable(value)) {
        this.entries.delete(key);
        if (this.entries.size >= this.maxEntries) this.entries.delete(this.entries.keys().next().value!);
        this.entries.set(key, { value, at: Date.now() });
      }
      return value;
    }).catch(error => {
      if (cached && Date.now() - cached.at < this.staleMs && transient(error)) return cached.value;
      throw error;
    }).finally(() => { this.pending.delete(key); });
    this.pending.set(key, task);
    return task;
  }
}

export function isTransientChapterError(error: unknown) {
  const status = typeof error === 'object' && error !== null && 'status' in error ? Number(error.status) : 0;
  return status === 429 || status === 502 || status === 503 || status === 504 ||
    (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError' || error instanceof TypeError));
}
