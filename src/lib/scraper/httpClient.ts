import { checkRobotsAllowed } from '@/lib/scraper/robots';
import { DomainRateLimiter, sharedRateLimiter } from '@/lib/scraper/rateLimiter';

export const SCRAPER_USER_AGENT =
  'PokayoriMetadataBot/1.0 (+https://pokayori.local/about; metadata-only)';

export interface CompliantFetchOptions {
  skipRobotsCheck?: boolean;
  minDelayMs?: number;
  maxRetries?: number;
  timeoutMs?: number;
  headers?: Record<string, string>;
  rateLimiter?: DomainRateLimiter;
}

/**
 * Fetches publicly accessible URLs while enforcing robots.txt, per-domain
 * rate limiting, timeouts, and exponential backoff on HTTP 429/503.
 */
export async function compliantFetch(
  url: string,
  options: CompliantFetchOptions = {}
): Promise<Response> {
  const {
    skipRobotsCheck = false,
    minDelayMs = 1000,
    maxRetries = 2,
    timeoutMs = 8000,
    headers = {},
    rateLimiter = sharedRateLimiter,
  } = options;

  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') {
    throw new Error(`Refused non-HTTPS URL: ${url}`);
  }

  let crawlDelayMs = 0;
  if (!skipRobotsCheck) {
    const robots = await checkRobotsAllowed(url);
    if (!robots.allowed) {
      throw new Error(`Blocked by robots.txt: ${url}`);
    }
    crawlDelayMs = robots.crawlDelayMs;
  }

  let attempt = 0;
  while (attempt <= maxRetries) {
    await rateLimiter.waitForTurn(parsed.hostname, Math.max(minDelayMs, crawlDelayMs));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': SCRAPER_USER_AGENT,
          Accept: 'application/json, text/html;q=0.9',
          ...headers,
        },
        signal: controller.signal,
      });

      if ((res.status === 429 || res.status === 503) && attempt < maxRetries) {
        const retryAfter = Number.parseInt(res.headers.get('retry-after') ?? '', 10);
        const backoffMs = Number.isFinite(retryAfter)
          ? Math.min(15_000, retryAfter * 1000)
          : 1500 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, backoffMs));
        attempt += 1;
        continue;
      }

      return res;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`Exceeded max retries for ${url}`);
}
