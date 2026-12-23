export class AniListCatalogError extends Error {
  constructor(message: string, public readonly transient: boolean) {
    super(message);
    this.name = 'AniListCatalogError';
  }
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);

/** Catalog-only requests. At most two attempts, including network timeouts. */
export async function fetchAniListCatalog<T>(body: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    let delay = 300;
    let retryAllowed = true;
    try {
      const response = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body,
        signal: controller.signal,
      });
      if (!response.ok) {
        const retryAfter = Number(response.headers?.get('retry-after'));
        if (Number.isFinite(retryAfter) && retryAfter > 0) {
          delay = retryAfter * 1000;
          retryAllowed = delay <= 1000;
        }
        throw new AniListCatalogError(`AniList catalog HTTP ${response.status}`, RETRYABLE.has(response.status));
      }
      return await response.json() as T;
    } catch (error) {
      const failure = error instanceof AniListCatalogError ? error
        : new AniListCatalogError(controller.signal.aborted ? 'AniList catalog timeout' : 'AniList catalog network or response error',
          controller.signal.aborted || error instanceof TypeError);
      if (attempt >= 1 || !failure.transient || !retryAllowed) throw failure;
    } finally {
      clearTimeout(timeout);
    }
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}
