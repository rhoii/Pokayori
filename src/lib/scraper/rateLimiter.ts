export class DomainRateLimiter {
  private lastRequestAt = new Map<string, number>();
  private defaultDelayMs: number;

  constructor(defaultDelayMs = 1000) {
    this.defaultDelayMs = defaultDelayMs;
  }

  public async waitForTurn(hostname: string, minDelayMs?: number): Promise<void> {
    const requiredDelay = Math.max(this.defaultDelayMs, minDelayMs ?? 0);
    const last = this.lastRequestAt.get(hostname) ?? 0;
    const elapsed = Date.now() - last;

    if (elapsed < requiredDelay) {
      const waitMs = requiredDelay - elapsed;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    this.lastRequestAt.set(hostname, Date.now());
  }
}

export const sharedRateLimiter = new DomainRateLimiter(1100);
