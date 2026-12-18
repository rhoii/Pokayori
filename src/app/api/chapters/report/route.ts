const MANGADEX_REPORT_URL = 'https://api.mangadex.network/report';

function isReportableAtHomeUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length > 512) return false;
  try {
    const parsed = new URL(raw);
    // Per MangaDex@Home docs, only report *.mangadex.network nodes (never uploads.mangadex.org)
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('.mangadex.network');
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  if (!isReportableAtHomeUrl(body.url)) {
    return Response.json({ ok: false, skipped: true }, { status: 200 });
  }

  const payload = {
    url: body.url,
    success: Boolean(body.success),
    cached: Boolean(body.cached),
    bytes: typeof body.bytes === 'number' && Number.isFinite(body.bytes) && body.bytes >= 0 ? Math.floor(body.bytes) : 0,
    duration:
      typeof body.duration === 'number' && Number.isFinite(body.duration) && body.duration >= 0
        ? Math.min(60_000, Math.floor(body.duration))
        : 0,
  };

  try {
    await fetch(MANGADEX_REPORT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Pokayori/1.0 (+https://mangadex.org)',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
  } catch {
    // Telemetry is best-effort and must never interrupt reading
  }

  return Response.json({ ok: true }, { status: 200 });
}
