export interface RobotsPolicy {
  disallow: string[];
  allow: string[];
  crawlDelayMs: number;
}

const DEFAULT_POLICY: RobotsPolicy = {
  disallow: [],
  allow: [],
  crawlDelayMs: 0,
};

const POLICY_CACHE = new Map<string, { policy: RobotsPolicy; expiresAt: number }>();
const CACHE_TTL_MS = 60 * 60 * 1000;

export function parseRobotsTxt(content: string, userAgent = 'PokayoriMetadataBot'): RobotsPolicy {
  const lines = content.split(/\r?\n/);
  const targetUa = userAgent.toLowerCase();

  let activeSection: 'none' | 'wildcard' | 'specific' = 'none';
  const wildcard: RobotsPolicy = { disallow: [], allow: [], crawlDelayMs: 0 };
  const specific: RobotsPolicy = { disallow: [], allow: [], crawlDelayMs: 0 };
  let hasSpecific = false;

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0]?.trim();
    if (!line) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'user-agent') {
      const ua = val.toLowerCase();
      if (ua === targetUa || targetUa.startsWith(ua)) {
        activeSection = 'specific';
        hasSpecific = true;
      } else if (ua === '*') {
        activeSection = 'wildcard';
      } else {
        activeSection = 'none';
      }
      continue;
    }

    const bucket =
      activeSection === 'specific'
        ? specific
        : activeSection === 'wildcard'
          ? wildcard
          : null;
    if (!bucket) continue;

    if (key === 'disallow' && val) {
      bucket.disallow.push(val);
    } else if (key === 'allow' && val) {
      bucket.allow.push(val);
    } else if (key === 'crawl-delay') {
      const seconds = Number.parseFloat(val);
      if (Number.isFinite(seconds) && seconds > 0) {
        bucket.crawlDelayMs = Math.min(30_000, Math.round(seconds * 1000));
      }
    }
  }

  return hasSpecific ? specific : wildcard;
}

export function isPathAllowedByPolicy(pathname: string, policy: RobotsPolicy): boolean {
  let longestAllow = -1;
  let longestDisallow = -1;

  for (const rule of policy.allow) {
    if (pathname.startsWith(rule) && rule.length > longestAllow) {
      longestAllow = rule.length;
    }
  }
  for (const rule of policy.disallow) {
    if (rule === '/' && longestDisallow < 1) {
      longestDisallow = 1;
    } else if (pathname.startsWith(rule) && rule.length > longestDisallow) {
      longestDisallow = rule.length;
    }
  }

  if (longestDisallow === -1) return true;
  return longestAllow >= longestDisallow;
}

export async function getRobotsPolicy(origin: string): Promise<RobotsPolicy> {
  const cached = POLICY_CACHE.get(origin);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.policy;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { 'User-Agent': 'PokayoriMetadataBot/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) {
      POLICY_CACHE.set(origin, { policy: DEFAULT_POLICY, expiresAt: Date.now() + CACHE_TTL_MS });
      return DEFAULT_POLICY;
    }
    const text = await res.text();
    const policy = parseRobotsTxt(text);
    POLICY_CACHE.set(origin, { policy, expiresAt: Date.now() + CACHE_TTL_MS });
    return policy;
  } catch {
    return DEFAULT_POLICY;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkRobotsAllowed(
  urlStr: string
): Promise<{ allowed: boolean; crawlDelayMs: number }> {
  const parsed = new URL(urlStr);
  const policy = await getRobotsPolicy(parsed.origin);
  return {
    allowed: isPathAllowedByPolicy(parsed.pathname, policy),
    crawlDelayMs: policy.crawlDelayMs,
  };
}

export function clearRobotsCache() {
  POLICY_CACHE.clear();
}
