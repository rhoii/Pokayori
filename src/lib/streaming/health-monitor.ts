import type { ProviderHealth } from './types';
import { getStreamingConfig } from './config';

interface HealthRecord {
  health: ProviderHealth;
  consecutiveFailures: number;
  cooldownUntil: number;
}

export class ProviderHealthMonitor {
  private readonly records = new Map<string, HealthRecord>();

  getHealth(providerId: string): ProviderHealth {
    const rec = this.records.get(providerId);
    if (!rec) {
      return { status: 'healthy', checkedAt: 0 };
    }
    if (rec.cooldownUntil > 0 && Date.now() >= rec.cooldownUntil) {
      return {
        status: 'degraded',
        latencyMs: rec.health.latencyMs,
        checkedAt: rec.health.checkedAt,
        reason: 'Cooldown elapsed; ready to retry',
      };
    }
    return rec.health;
  }

  isInCooldown(providerId: string): boolean {
    const rec = this.records.get(providerId);
    if (!rec) return false;
    return rec.cooldownUntil > Date.now();
  }

  recordSuccess(providerId: string, latencyMs: number): void {
    const prev = this.records.get(providerId);
    const previousLatency = prev?.health.latencyMs;
    const smoothedLatency =
      previousLatency !== undefined
        ? Math.round(previousLatency * 0.7 + latencyMs * 0.3)
        : Math.round(latencyMs);

    this.records.set(providerId, {
      health: {
        status: smoothedLatency > 6000 ? 'degraded' : 'healthy',
        latencyMs: smoothedLatency,
        checkedAt: Date.now(),
      },
      consecutiveFailures: 0,
      cooldownUntil: 0,
    });
  }

  recordFailure(providerId: string, reason: string, latencyMs?: number): void {
    const cfg = getStreamingConfig();
    const prev = this.records.get(providerId);
    const failures = (prev?.consecutiveFailures ?? 0) + 1;
    const enterCooldown = failures >= cfg.failureThreshold;
    this.records.set(providerId, {
      health: {
        status: enterCooldown ? 'unavailable' : 'degraded',
        latencyMs: latencyMs !== undefined ? Math.round(latencyMs) : prev?.health.latencyMs,
        checkedAt: Date.now(),
        reason,
      },
      consecutiveFailures: failures,
      cooldownUntil: enterCooldown ? Date.now() + cfg.cooldownMs : 0,
    });
  }

  recordCheck(providerId: string, health: ProviderHealth): void {
    const prev = this.records.get(providerId);
    this.records.set(providerId, {
      health,
      consecutiveFailures: health.status === 'healthy' ? 0 : prev?.consecutiveFailures ?? 1,
      cooldownUntil: health.status === 'unavailable' ? Date.now() + getStreamingConfig().cooldownMs : 0,
    });
  }

  reset(): void {
    this.records.clear();
  }
}
