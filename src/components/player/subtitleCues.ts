export interface ParsedSubtitleCue {
  start: number;
  end: number;
  text: string;
}

export interface HlsSubtitleTrack {
  src: string;
  label: string;
  language?: string;
}

function parseHlsAttributes(input: string) {
  const values: Record<string, string> = {};
  const pattern = /(?:^|,)([A-Z0-9-]+)=(?:"([^"]*)"|([^,]*))/gi;
  for (const match of input.matchAll(pattern)) values[match[1].toUpperCase()] = (match[2] ?? match[3] ?? '').trim();
  return values;
}

/** Returns subtitle renditions advertised by the selected HLS stream's own master playlist. */
export function parseHlsSubtitleTracks(input: string, manifestUrl: string): HlsSubtitleTrack[] {
  const tracks: HlsSubtitleTrack[] = [];
  for (const line of input.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const marker = '#EXT-X-MEDIA:';
    const start = line.trim().indexOf(marker);
    if (start < 0) continue;
    const attributes = parseHlsAttributes(line.trim().slice(start + marker.length));
    if (attributes.TYPE?.toUpperCase() !== 'SUBTITLES' || !attributes.URI) continue;
    try {
      const url = new URL(attributes.URI, manifestUrl);
      tracks.push({
        src: url.origin === new URL(manifestUrl).origin ? `${url.pathname}${url.search}${url.hash}` : url.href,
        label: attributes.NAME || attributes.LANGUAGE || 'Subtitles',
        ...(attributes.LANGUAGE ? { language: attributes.LANGUAGE.toLowerCase() } : {}),
      });
    } catch {
      // Ignore malformed renditions and keep any valid tracks from this playlist.
    }
  }
  return tracks;
}

function parseTimestamp(value: string) {
  const normalized = value.replace(',', '.').trim();
  const parts = normalized.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const seconds = Number(parts[parts.length - 1]);
  const minutes = Number(parts[parts.length - 2]);
  const hours = parts.length === 3 ? Number(parts[0]) : 0;
  if (![seconds, minutes, hours].every(Number.isFinite) || seconds < 0 || minutes < 0 || hours < 0) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

function parseAssTimestamp(value: string) {
  const match = /^(\d+):(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const fracRaw = match[4] ?? '0';
  const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
  if (![hours, minutes, seconds, frac].every(Number.isFinite)) return null;
  return hours * 3600 + minutes * 60 + seconds + frac;
}

function cleanAssText(raw: string): string {
  // Skip vector drawing commands (e.g. {\p1}m 0 0 l 10 10)
  if (/\{\\p[1-9]\d*/i.test(raw)) return '';
  return raw
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\N/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .trim();
}

function parseAssCues(input: string): ParsedSubtitleCue[] {
  const lines = input.replace(/^\uFEFF/, '').split(/\r?\n/);
  const cues: ParsedSubtitleCue[] = [];
  let inEvents = false;
  let startIdx = 1;
  let endIdx = 2;
  let textIdx = 9;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\[Events\]$/i.test(line)) {
      inEvents = true;
      continue;
    }
    if (/^\[[^\]]+\]$/.test(line)) {
      inEvents = false;
      continue;
    }
    if (!inEvents) continue;

    if (/^Format:/i.test(line)) {
      const cols = line
        .slice('Format:'.length)
        .split(',')
        .map((c) => c.trim().toLowerCase());
      const s = cols.indexOf('start');
      const e = cols.indexOf('end');
      const t = cols.indexOf('text');
      if (s >= 0) startIdx = s;
      if (e >= 0) endIdx = e;
      if (t >= 0) textIdx = t;
      continue;
    }

    if (!/^Dialogue:/i.test(line)) continue;
    const payload = line.slice('Dialogue:'.length).trimStart();
    // Split only up to textIdx so commas inside dialogue text remain intact.
    const parts: string[] = [];
    let rest = payload;
    for (let i = 0; i < textIdx; i += 1) {
      const comma = rest.indexOf(',');
      if (comma < 0) break;
      parts.push(rest.slice(0, comma).trim());
      rest = rest.slice(comma + 1);
    }
    if (parts.length < Math.max(startIdx, endIdx) + 1) continue;
    const start = parseAssTimestamp(parts[startIdx]);
    const end = parseAssTimestamp(parts[endIdx]);
    const text = cleanAssText(rest);
    if (start !== null && end !== null && end > start && text) {
      cues.push({ start, end, text });
    }
  }

  return cues.sort((a, b) => a.start - b.start);
}

export function parseSubtitleCues(input: string): ParsedSubtitleCue[] {
  const cleaned = input.replace(/^\uFEFF/, '');
  const trimmed = cleaned.trimStart();
  if (!trimmed || /^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed) || /^[\[{]/.test(trimmed)) {
    // Reject HTML/JSON/empty payloads explicitly, except ASS/SSA sections like [Script Info] or [Events].
    if (!/^\[(?:Script Info|V4\+? Styles|Events)\]/i.test(trimmed)) {
      return [];
    }
  }

  if (/^\[(?:Script Info|V4\+? Styles|Events)\]/im.test(cleaned) && /^Dialogue:/im.test(cleaned)) {
    return parseAssCues(cleaned);
  }

  const blocks = cleaned.replace(/\r/g, '').split(/\n\s*\n/);
  const cues: ParsedSubtitleCue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    if (!lines.length || /^(?:WEBVTT|NOTE\b|STYLE\b|REGION\b)/i.test(lines[0])) continue;
    const timingIndex = lines.findIndex((line) => line.includes('-->'));
    if (timingIndex < 0) continue;
    const [from, toRaw] = lines[timingIndex].split('-->');
    const start = parseTimestamp(from);
    const end = parseTimestamp(toRaw?.trim().split(/\s+/, 1)[0] ?? '');
    const text = lines.slice(timingIndex + 1).join('\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
      .trim();
    if (start !== null && end !== null && end > start && text) cues.push({ start, end, text });
  }
  return cues.sort((a, b) => a.start - b.start);
}

export function activeSubtitleText(cues: ParsedSubtitleCue[], time: number) {
  return cues.filter((cue) => time >= cue.start && time < cue.end).map((cue) => cue.text);
}
