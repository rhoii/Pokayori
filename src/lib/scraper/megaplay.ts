import crypto from 'node:crypto';
import vm from 'node:vm';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export interface MegaPlayTrack {
  file: string;
  label?: string;
  kind?: string;
}

export interface MegaPlayDetails {
  origin: string;
  sources: { url: string; variant: 'modern' | 'legacy' }[];
  tracks: MegaPlayTrack[];
  intro?: { start: number; end: number } | null;
  outro?: { start: number; end: number } | null;
}

function decodeScriptString(value: string): string {
  return value.replace(
    /\\u([\dA-Fa-f]{4})|\\x([\dA-Fa-f]{2})|\\([\\'"bnfrtv0])/g,
    (_, unicode: string, hex: string, escaped: string) => {
      if (unicode) return String.fromCharCode(Number.parseInt(unicode, 16));
      if (hex) return String.fromCharCode(Number.parseInt(hex, 16));
      const map: Record<string, string> = {
        b: '\b',
        n: '\n',
        f: '\f',
        r: '\r',
        t: '\t',
        v: '\v',
        '0': '\0',
      };
      return map[escaped] ?? escaped;
    }
  );
}

function getScriptStrings(script: string): string[] {
  const strings: string[] = [];
  let index = 0;
  let previous = '';
  while (index < script.length) {
    const char = script[index];
    if (char === '/' && script[index + 1] === '/') {
      index = script.indexOf('\n', index + 2);
      if (index < 0) break;
      continue;
    }
    if (char === '/' && script[index + 1] === '*') {
      index = script.indexOf('*/', index + 2);
      if (index < 0) break;
      index += 2;
      continue;
    }
    if (char === '/' && /[=(:,[!&|?{};]/.test(previous)) {
      index += 1;
      let inClass = false;
      while (index < script.length) {
        if (script[index] === '\\') {
          index += 2;
          continue;
        }
        if (script[index] === '[') inClass = true;
        if (script[index] === ']') inClass = false;
        if (script[index] === '/' && !inClass) {
          index += 1;
          while (/[a-z]/i.test(script[index] ?? '')) index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      const quote = char;
      let value = '';
      index += 1;
      while (index < script.length && script[index] !== quote) {
        if (script[index] === '\\' && index + 1 < script.length) value += script[index++];
        value += script[index++];
      }
      strings.push(decodeScriptString(value));
      index += 1;
      continue;
    }
    if (char === '`') {
      index += 1;
      while (index < script.length && script[index] !== '`') index += script[index] === '\\' ? 2 : 1;
      index += 1;
      continue;
    }
    if (!/\s/.test(char)) previous = char;
    index += 1;
  }
  return [...new Set(strings)];
}

function getMegaPlayRoutes(script: string) {
  const routes = getScriptStrings(script)
    .filter((value) => /^stream\/getSources[\w/-]*$/i.test(value))
    .sort((left, right) => left.length - right.length);
  const legacy = routes[0] ?? null;
  const modern = routes.find((route) => route !== legacy && route.startsWith(legacy)) ?? null;
  return { legacy, modern };
}

function decryptMegaPlaySource(value: unknown, script: string): string | null {
  if (typeof value !== 'string' || !value) return null;
  const encrypted = Buffer.from(value, 'base64url');
  if (!encrypted.length || encrypted.length % 16) return null;
  const values = getScriptStrings(script).filter(
    (item) => Buffer.byteLength(item) > 0 && Buffer.byteLength(item) <= 32
  );
  const ivs = values.filter((item) => Buffer.byteLength(item) === 16);
  for (const keyValue of values) {
    const key = Buffer.alloc(32);
    Buffer.from(keyValue).copy(key);
    for (const ivValue of ivs) {
      try {
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, Buffer.from(ivValue));
        const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
        const data = JSON.parse(decrypted.toString('utf8')) as {
          file?: unknown;
          url?: unknown;
          sources?: { file?: unknown } | { file?: unknown }[];
        };
        const source =
          data?.file ??
          data?.url ??
          (Array.isArray(data?.sources) ? data.sources[0]?.file : data?.sources?.file);
        if (typeof source === 'string' && source) return source;
      } catch {
        continue;
      }
    }
  }
  return null;
}

function getMegaPlaySigningKey(script: string): string | null {
  const objectName = script.match(/\blet\s+([A-Za-z_$][\w$]*)\s*;\s*!\s*function\s*\(\)\s*\{/i)?.[1];
  const entry = script.match(/\bconst\s+[A-Za-z_$][\w$]*\s*=\s*new URLSearchParams\b/);
  if (!objectName || !entry || entry.index === undefined) return null;

  const encoderIndex = script.indexOf('new TextEncoder();return');
  if (encoderIndex < 0) return null;

  const keyVar = script
    .slice(encoderIndex, encoderIndex + 1600)
    .match(/new TextEncoder\(\);return[\s\S]{0,1200}?\]\(([A-Za-z_$][\w$]*)\),\{/i)?.[1];
  if (!keyVar) return null;

  const keyExpression = script.match(
    new RegExp(`(?:const|let|var)\\s+${keyVar}\\s*=\\s*(${objectName}\\.[A-Za-z_$][\\w$]*\\(\\d+\\))`)
  )?.[1];
  if (!keyExpression) return null;

  try {
    const context: Record<string, unknown> = {
      console,
      decodeURI,
      encodeURI,
      Math,
      String,
      Array,
      Object,
      RegExp,
      Error,
      SyntaxError,
    };
    context.globalThis = context;
    vm.runInNewContext(
      `${script.slice(0, entry.index)};globalThis.__megaPlaySigningKey=${keyExpression};`,
      context,
      { timeout: 3000 }
    );
    return typeof context.__megaPlaySigningKey === 'string' ? context.__megaPlaySigningKey : null;
  } catch {
    return null;
  }
}

function signMegaPlayUrl(value: string | null, signingKey: string | null): string | null {
  if (!value || !signingKey || /[?&]token=/i.test(value)) return value;
  const match = value.match(/\/([a-f0-9]{32})\/([a-f0-9]{32})\//i);
  if (!match) return value;

  const pathKey = `${match[1].toLowerCase()}/${match[2].toLowerCase()}`;
  const payload = `${Math.floor(Date.now() / 1000) + 90}|${pathKey}`;
  const signature = crypto.createHmac('sha256', signingKey).update(payload).digest('base64url');
  const token = `${Buffer.from(payload).toString('base64url')}.${signature}`;
  const endpoint = new URL(value);
  endpoint.searchParams.set('token', token);
  return endpoint.href;
}

function buildSourceUrl(origin: string, path: string, fileId: string) {
  const endpoint = new URL(path, origin);
  endpoint.searchParams.append('id', fileId);
  endpoint.searchParams.append('id', fileId);
  return endpoint;
}

const SCRIPT_CACHE_TTL_MS = 15 * 60 * 1000;
const scriptCache = new Map<string, { text: string | null; expiresAt: number }>();
const scriptInFlight = new Map<string, Promise<string | null>>();
const signingKeyCache = new Map<string, { key: string | null; expiresAt: number }>();
const routesCache = new Map<string, { legacy: string | null; modern: string | null; expiresAt: number }>();

async function fetchCachedScript(url: string, referer: string): Promise<string | null> {
  const now = Date.now();
  const cached = scriptCache.get(url);
  if (cached && cached.expiresAt > now) return cached.text;

  const existing = scriptInFlight.get(url);
  if (existing) return existing;

  const pending = (async () => {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': DEFAULT_USER_AGENT, Referer: referer },
        signal: AbortSignal.timeout(6000),
      });
      const text = res.ok ? await res.text() : null;
      scriptCache.set(url, { text, expiresAt: Date.now() + (text ? SCRIPT_CACHE_TTL_MS : 2 * 60 * 1000) });
      return text;
    } catch {
      scriptCache.set(url, { text: null, expiresAt: Date.now() + 2 * 60 * 1000 });
      return null;
    } finally {
      scriptInFlight.delete(url);
    }
  })();

  scriptInFlight.set(url, pending);
  return pending;
}

export async function extractMegaPlayDetails(
  embedUrl: string,
  referer?: string
): Promise<MegaPlayDetails> {
  const pageUrl = new URL(embedUrl);
  const pageRes = await fetch(pageUrl, {
    headers: {
      'User-Agent': DEFAULT_USER_AGENT,
      Accept: 'text/html,*/*',
      Referer: referer ?? `${pageUrl.origin}/`,
    },
    signal: AbortSignal.timeout(7000),
    cache: 'no-store',
  });
  if (!pageRes.ok) throw new Error(`MegaPlay HTTP ${pageRes.status}`);
  const pageHtml = await pageRes.text();
  const fileId = pageHtml.match(/data-id=["']([^"']+)["']/i)?.[1];
  if (!fileId) throw new Error('MegaPlay file id not found');

  const sameOriginScripts = [...pageHtml.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)]
    .map((match) => new URL(match[1], pageUrl))
    .filter((u) => u.origin === pageUrl.origin)
    .map((u) => u.href);
  const priorityScripts = sameOriginScripts.filter((u) =>
    /\/(?:e1-player|newclient|app\.main)/i.test(u)
  );
  const remainingScripts = sameOriginScripts.filter((u) => !priorityScripts.includes(u));

  let scriptUrls = priorityScripts.length ? priorityScripts : sameOriginScripts;
  let scripts = await Promise.all(scriptUrls.map((url) => fetchCachedScript(url, pageUrl.href)));

  let scriptIdx = scripts.findIndex(
    (value): value is string => !!value && /getSources/i.test(value) && /AES-CBC/i.test(value)
  );
  let signingIdx = scripts.findIndex(
    (value): value is string =>
      !!value && value.includes('[a-f0-9]{32}') && value.includes('token=')
  );
  if ((scriptIdx < 0 || signingIdx < 0) && priorityScripts.length && remainingScripts.length) {
    const extraScripts = await Promise.all(
      remainingScripts.map((url) => fetchCachedScript(url, pageUrl.href))
    );
    scriptUrls = [...scriptUrls, ...remainingScripts];
    scripts = [...scripts, ...extraScripts];
    if (scriptIdx < 0) {
      scriptIdx = scripts.findIndex(
        (value): value is string => !!value && /getSources/i.test(value) && /AES-CBC/i.test(value)
      );
    }
    if (signingIdx < 0) {
      signingIdx = scripts.findIndex(
        (value): value is string =>
          !!value && value.includes('[a-f0-9]{32}') && value.includes('token=')
      );
    }
  }
  const script = scriptIdx >= 0 ? scripts[scriptIdx] : null;
  const scriptUrl = scriptIdx >= 0 ? scriptUrls[scriptIdx] : '';
  const signingScript = signingIdx >= 0 ? scripts[signingIdx] : null;
  const signingUrl = signingIdx >= 0 ? scriptUrls[signingIdx] : '';
  if (!script) throw new Error('MegaPlay client script not found');

  const now = Date.now();
  let routes = scriptUrl ? routesCache.get(scriptUrl) : undefined;
  if (!routes || routes.expiresAt <= now) {
    const parsed = getMegaPlayRoutes(script);
    routes = { ...parsed, expiresAt: now + SCRIPT_CACHE_TTL_MS };
    if (scriptUrl) routesCache.set(scriptUrl, routes);
  }
  const { legacy, modern } = routes;
  if (!legacy && !modern) throw new Error('MegaPlay source routes not found');

  const sourceHeaders = {
    'User-Agent': DEFAULT_USER_AGENT,
    Accept: 'application/json,*/*',
    Referer: pageUrl.href,
    'X-Requested-With': 'XMLHttpRequest',
  };
  type SourcePayload = {
    sources?: { file?: string };
    enc?: string;
    tracks?: MegaPlayTrack[];
    intro?: { start?: number; end?: number } | null;
    outro?: { start?: number; end?: number } | null;
  };
  const fetchSource = async (route: string | null): Promise<SourcePayload | null> => {
    if (!route) return null;
    try {
      const res = await fetch(buildSourceUrl(pageUrl.origin, route, fileId), {
        headers: sourceHeaders,
        signal: AbortSignal.timeout(6000),
        cache: 'no-store',
      });
      return res.ok ? ((await res.json()) as SourcePayload) : null;
    } catch {
      return null;
    }
  };

  let signingKey: string | null = null;
  if (signingScript) {
    const cachedKey = signingUrl ? signingKeyCache.get(signingUrl) : undefined;
    if (cachedKey && cachedKey.expiresAt > now) {
      signingKey = cachedKey.key;
    } else {
      signingKey = getMegaPlaySigningKey(signingScript);
      if (signingUrl) signingKeyCache.set(signingUrl, { key: signingKey, expiresAt: now + SCRIPT_CACHE_TTL_MS });
    }
  }

  const modernData = await fetchSource(modern);
  const modernUrl = signMegaPlayUrl(
    modernData?.sources?.file ?? decryptMegaPlaySource(modernData?.enc, script),
    signingKey
  );
  const legacyData = !modernUrl ? await fetchSource(legacy) : null;
  const legacyUrl = !modernUrl
    ? signMegaPlayUrl(
        legacyData?.sources?.file ?? decryptMegaPlaySource(legacyData?.enc, script),
        signingKey
      )
    : null;

  const rawSources: { url: string; variant: 'modern' | 'legacy' }[] = [];
  if (modernUrl) rawSources.push({ url: modernUrl, variant: 'modern' });
  if (legacyUrl && legacyUrl !== modernUrl) rawSources.push({ url: legacyUrl, variant: 'legacy' });
  if (!rawSources.length) throw new Error('MegaPlay response has no sources');

  const metadata = modernData ?? legacyData ?? {};
  const toRange = (r?: { start?: number; end?: number } | null) =>
    r && Number.isFinite(r.start) && Number.isFinite(r.end) && Number(r.end) > Number(r.start)
      ? { start: Number(r.start), end: Number(r.end) }
      : null;

  return {
    origin: pageUrl.origin,
    sources: rawSources,
    tracks: Array.isArray(metadata.tracks) ? metadata.tracks : [],
    intro: toRange(metadata.intro),
    outro: toRange(metadata.outro),
  };
}
