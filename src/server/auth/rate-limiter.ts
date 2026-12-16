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

/**
 * Process-local sliding-window rate limiter (ADR-015 / ADR-021).
 * Note: Suitable for single-instance modular monolith deployment; when horizontally
 * scaled or placed behind a reverse proxy in production, complement with edge/Nginx
 * limit_req_zone rules and TRUST_PROXY_HEADERS="true" (documented in ARCHITECTURE.md).
 */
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
  windowMs: 15 * 60 * 1000, // 5 attempts per 15 minutes per email+IP key
});

export const defaultRegisterRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 10,
  windowMs: 15 * 60 * 1000, // 10 registrations per 15 minutes per IP
});

export const defaultForgotPasswordRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 5,
  windowMs: 15 * 60 * 1000, // 5 requests per 15 minutes per email or IP
});

export const defaultResetPasswordRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 10,
  windowMs: 15 * 60 * 1000, // 10 attempts per 15 minutes per IP
});

export const defaultEnquiryRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 6,
  windowMs: 15 * 60 * 1000, // 6 enquiry submissions per 15 minutes per IP
});

export const defaultAdminUploadRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 30,
  windowMs: 10 * 60 * 1000, // 30 admin media uploads per 10 minutes per admin
});
