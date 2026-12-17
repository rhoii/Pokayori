export type StreamingErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_CONFIGURATION'
  | 'INVALID_RESPONSE'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_UNREACHABLE'
  | 'PROVIDER_TIMEOUT'
  | 'NO_SOURCES'
  | 'NO_HLS_SOURCES'
  | 'EPISODE_NOT_FOUND'
  | 'LANGUAGE_UNAVAILABLE'
  | 'SOURCE_EXPIRED'
  | 'MANIFEST_ERROR'
  | 'SEGMENT_ERROR'
  | 'PLAYBACK_ERROR'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'UPSTREAM_ERROR'
  | 'ALL_PROVIDERS_FAILED';

export class StreamingError extends Error {
  readonly code: StreamingErrorCode;
  readonly provider?: string;
  readonly statusCode: number;

  constructor(
    code: StreamingErrorCode,
    message: string,
    options?: { provider?: string; statusCode?: number }
  ) {
    super(message);
    this.name = 'StreamingError';
    this.code = code;
    this.provider = options?.provider;
    this.statusCode = options?.statusCode ?? 502;
  }
}

export function sanitizeErrorMessage(err: unknown): string {
  if (err instanceof StreamingError) return err.message;
  if (err instanceof Error) {
    if (err.name === 'AbortError' || err.name === 'TimeoutError') {
      return 'The streaming provider took too long to respond.';
    }
    // Strip URLs or tokens before surfacing to clients
    return err.message.replace(/https?:\/\/\S+/gi, '[redacted-url]').slice(0, 160);
  }
  return 'Could not resolve a playable stream.';
}
