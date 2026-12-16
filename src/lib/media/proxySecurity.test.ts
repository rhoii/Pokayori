// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import {
  isAllowedMediaContentType,
  isSafeUpstreamUrl,
  isValidM3u8Content,
  isValidRangeHeader,
  readBoundedText,
  rewriteHlsPlaylist,
} from './proxySecurity';
import {
  dedupeInFlight,
  isProviderCoolingDown,
  recordProviderFailure,
  recordProviderSuccess,
  resetProviderHealth,
  validateResolvedOptions,
} from './providerHealth';

describe('proxySecurity', () => {
  it('blocks SSRF targets, non-HTTPS, credentials, and obfuscated IPs', () => {
    expect(isSafeUpstreamUrl('http://cdn.example.com/master.m3u8')).toBeNull();
    expect(isSafeUpstreamUrl('https://localhost/master.m3u8')).toBeNull();
    expect(isSafeUpstreamUrl('https://127.0.0.1/master.m3u8')).toBeNull();
    expect(isSafeUpstreamUrl('https://169.254.169.254/latest/meta-data')).toBeNull();
    expect(isSafeUpstreamUrl('https://10.0.0.1/secret')).toBeNull();
    expect(isSafeUpstreamUrl('https://192.168.1.1/admin')).toBeNull();
    expect(isSafeUpstreamUrl('https://[::1]/secret')).toBeNull();
    expect(isSafeUpstreamUrl('https://0x7f000001/secret')).toBeNull();
    expect(isSafeUpstreamUrl('https://user:pass@cdn.example.com/a.m3u8')).toBeNull();
    expect(isSafeUpstreamUrl('https://internal.service.local/a.m3u8')).toBeNull();
  });

  it('allows valid HTTPS media URLs and explicit configured origins', () => {
    expect(isSafeUpstreamUrl('https://cdn.example.com/hls/master.m3u8')?.hostname).toBe(
      'cdn.example.com'
    );
    expect(
      isSafeUpstreamUrl('http://127.0.0.1:4000/proxy/seg.ts', {
        allowedOrigins: ['http://127.0.0.1:4000'],
      })?.origin
    ).toBe('http://127.0.0.1:4000');
    expect(
      isSafeUpstreamUrl('https://evil.example.net/a.m3u8', {
        allowedHostSuffixes: ['trustedcdn.com'],
      })
    ).toBeNull();
    expect(
      isSafeUpstreamUrl('https://edge.trustedcdn.com/a.m3u8', {
        allowedHostSuffixes: ['trustedcdn.com'],
      })?.hostname
    ).toBe('edge.trustedcdn.com');
  });

  it('restricts upstream content types and blocks HTML/JS/SVG', () => {
    expect(isAllowedMediaContentType('text/html; charset=utf-8', '/a.m3u8')).toBe(false);
    expect(isAllowedMediaContentType('application/javascript', '/a.js')).toBe(false);
    expect(isAllowedMediaContentType('image/svg+xml', '/a.svg')).toBe(false);
    expect(isAllowedMediaContentType('application/vnd.apple.mpegurl', '/master.m3u8')).toBe(true);
    expect(isAllowedMediaContentType('video/mp2t', '/seg01.ts')).toBe(true);
    expect(isAllowedMediaContentType('video/mp4', '/movie.mp4')).toBe(true);
    expect(isAllowedMediaContentType('text/vtt', '/en.vtt')).toBe(true);
  });

  it('rewrites relative HLS URLs and URI attributes against the final post-redirect URL', () => {
    const playlist = [
      '#EXTM3U',
      '#EXT-X-KEY:METHOD=AES-128,URI="keys/enc.key"',
      '#EXTINF:6.0,',
      'segments/001.ts',
    ].join('\n');
    const finalUrl = new URL('https://edge2.cdn.example.com/v2/streams/index.m3u8');
    const rewritten = rewriteHlsPlaylist(playlist, finalUrl, '/api/hls', 'https://megaplay.buzz/');
    expect(rewritten).toContain(
      'URI="/api/hls?url=https%3A%2F%2Fedge2.cdn.example.com%2Fv2%2Fstreams%2Fkeys%2Fenc.key&ref=https%3A%2F%2Fmegaplay.buzz%2F"'
    );
    expect(rewritten).toContain(
      '/api/hls?url=https%3A%2F%2Fedge2.cdn.example.com%2Fv2%2Fstreams%2Fsegments%2F001.ts&ref=https%3A%2F%2Fmegaplay.buzz%2F'
    );
    expect(isValidM3u8Content(playlist)).toBe(true);
    expect(isValidM3u8Content('<html><body>Error</body></html>')).toBe(false);
  });

  it('enforces playlist byte size limits and validates Range headers', async () => {
    const bigRes = new Response('A'.repeat(2048));
    const bounded = await readBoundedText(bigRes, 1024);
    expect(bounded.ok).toBe(false);

    const smallRes = new Response('#EXTM3U\n#EXTINF:4.0,\nseg.ts');
    const okRes = await readBoundedText(smallRes, 1024);
    expect(okRes.ok).toBe(true);

    expect(isValidRangeHeader('bytes=0-1023')).toBe(true);
    expect(isValidRangeHeader('bytes=500-')).toBe(true);
    expect(isValidRangeHeader('items=0-5')).toBe(false);
  });
});

describe('providerHealth', () => {
  beforeEach(() => {
    resetProviderHealth();
  });

  it('triggers cooldown after 3 consecutive failures and resets on success', () => {
    const t0 = 1_000_000;
    expect(isProviderCoolingDown('anikoto', t0)).toBe(false);
    recordProviderFailure('anikoto', 'err 1', t0);
    recordProviderFailure('anikoto', 'err 2', t0 + 10);
    expect(isProviderCoolingDown('anikoto', t0 + 20)).toBe(false);
    recordProviderFailure('anikoto', 'err 3', t0 + 30);
    expect(isProviderCoolingDown('anikoto', t0 + 40)).toBe(true);

    recordProviderSuccess('anikoto', t0 + 50);
    expect(isProviderCoolingDown('anikoto', t0 + 60)).toBe(false);
  });

  it('coalesces simultaneous in-flight lookups with dedupeInFlight', async () => {
    let calls = 0;
    const factory = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return 'resolved-value';
    };
    const [a, b] = await Promise.all([
      dedupeInFlight('same-key', factory),
      dedupeInFlight('same-key', factory),
    ]);
    expect(a).toBe('resolved-value');
    expect(b).toBe('resolved-value');
    expect(calls).toBe(1);
  });

  it('validates and deduplicates resolved playable options', () => {
    const cleaned = validateResolvedOptions([
      { url: '', label: 'Empty' },
      { url: 'javascript:alert(1)', label: 'XSS' },
      { url: 'http://insecure.example/1.mp4', label: 'HTTP' },
      { url: '/api/hls?url=https%3A%2F%2Fcdn.example%2Fa.m3u8', label: 'HLS 1' },
      { url: '/api/hls?url=https%3A%2F%2Fcdn.example%2Fa.m3u8', label: 'Duplicate' },
      { url: 'https://cdn.example/b.mp4', label: 'MP4' },
    ]);
    expect(cleaned).toHaveLength(2);
    expect(cleaned.map((c) => c.label)).toEqual(['HLS 1', 'MP4']);
  });
});
