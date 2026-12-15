import "server-only";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(key: string, nowMs?: number): RateLimitResult;
  reset(key: string): void;
}

export class SlidingWindowRateLimiter implements RateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly buckets = new Map<string, number[]>();

  constructor(options: {
    maxRequests: number;
    windowMs: number;
    maxKeys?: number;
  }) {
    this.maxRequests = options.maxRequests;
    this.windowMs = options.windowMs;
    this.maxKeys = options.maxKeys ?? 5000;
  }

  consume(key: string, nowMs: number = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.windowMs;
    const existing = this.buckets.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - nowMs);
      this.buckets.set(key, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    recent.push(nowMs);
    this.buckets.set(key, recent);
    this.evictIfNeeded(nowMs);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  private evictIfNeeded(nowMs: number): void {
    if (this.buckets.size <= this.maxKeys) {
      return;
    }
    const cutoff = nowMs - this.windowMs;
    for (const [k, timestamps] of this.buckets.entries()) {
      if (timestamps.length === 0 || (timestamps[timestamps.length - 1] ?? 0) <= cutoff) {
        this.buckets.delete(k);
      }
      if (this.buckets.size <= this.maxKeys) {
        break;
      }
    }
  }
}

export const defaultLoginRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 5,
  windowMs: 15 * 60 * 1000, // 5 attempts per 15 minutes per key
});
