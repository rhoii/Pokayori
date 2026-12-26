export interface BufferedRange {
  start: number;
  end: number;
}

export function readBufferedRanges(buffered: TimeRanges, duration: number): BufferedRange[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  try {
    const ranges: BufferedRange[] = [];
    for (let i = 0; i < buffered.length; i += 1) {
      const rawStart = buffered.start(i);
      const rawEnd = buffered.end(i);
      if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) continue;
      const start = Math.max(0, Math.min(duration, rawStart));
      const end = Math.max(start, Math.min(duration, rawEnd));
      if (end > start) ranges.push({ start, end });
    }
    ranges.sort((a, b) => a.start - b.start || a.end - b.end);

    const normalized: BufferedRange[] = [];
    for (const range of ranges) {
      const previous = normalized.at(-1);
      if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
      else normalized.push({ ...range });
    }
    return normalized;
  } catch {
    return [];
  }
}

/** The active contiguous buffer window around the playhead after a seek. */
export function bufferedRangeAtTime(ranges: BufferedRange[], time: number): BufferedRange[] {
  if (!Number.isFinite(time)) return [];
  const range = ranges.find(({ start, end }) => time >= start && time <= end);
  return range ? [range] : [];
}

export function isTimeBuffered(buffered: TimeRanges, time: number) {
  try {
    for (let i = 0; i < buffered.length; i += 1) {
      if (time >= buffered.start(i) - 0.1 && time <= buffered.end(i) + 0.1) return true;
    }
  } catch {
    return false;
  }
  return false;
}
