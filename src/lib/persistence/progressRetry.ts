// Limit quick retries, then probe occasionally so offline clients can recover.
export function progressRetryDelay(failures: number, status?: number, retryAfter?: string | null) {
  const cooldown = 300_000;
  if (status && ![408, 409, 425, 429, 500, 502, 503, 504].includes(status)) return cooldown;
  if (failures >= 4) return cooldown;
  const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : 0;
  const backoff = Math.min(30_000, 2_000 * 2 ** Math.max(0, failures - 1));
  return Math.min(cooldown, Math.max(backoff, seconds * 1000));
}

export class ProgressSyncError extends Error {
  constructor(public status: number, public retryAfter: string | null) {
    super('Progress sync unavailable');
  }
}

export function requireProgressResponse(response: Response) {
  if (!response.ok) throw new ProgressSyncError(response.status, response.headers.get('Retry-After'));
}
