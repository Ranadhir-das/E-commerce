import "server-only";
import type { NextResponse } from "next/server";
import { verifyTrustedOrigin } from "@/server/auth/csrf";
import { getSessionFromRequest } from "@/server/auth/guards";
import {
  buildCartCookieOptions,
  buildExpiredCartCookieOptions,
  extractAnonymousCartToken,
} from "@/server/auth/cart-cookie";
import { SlidingWindowRateLimiter } from "@/server/auth/rate-limiter";
import type { CartActor } from "@/server/services/cart.service";
import { DomainError } from "@/server/services/domain-errors";

// Process-local mutation rate limiter for public anonymous/coupon endpoints (same ADR-015 policy)
const couponRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 20,
  windowMs: 10 * 60 * 1000,
});

export function assertTrustedMutationOrigin(request: Request): void {
  const check = verifyTrustedOrigin(request);
  if (!check.allowed) {
    throw new DomainError(
      403,
      "CSRF_ORIGIN_REJECTED",
      "Request origin could not be verified.",
    );
  }
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new DomainError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
}

export async function resolveCartActor(request: Request): Promise<{
  actor: CartActor;
  rawAnonymousToken: string | null;
}> {
  const session = await getSessionFromRequest(request);
  const rawAnonymousToken = extractAnonymousCartToken(
    request.headers.get("cookie"),
  );

  if (session) {
    return {
      actor: { type: "user", userId: session.user.id },
      rawAnonymousToken,
    };
  }

  return {
    actor: { type: "anonymous", rawToken: rawAnonymousToken },
    rawAnonymousToken,
  };
}

export function attachAnonymousCartCookie(
  response: NextResponse,
  rawToken: string,
  expiresAt?: Date,
): void {
  const cookie = buildCartCookieOptions(expiresAt);
  response.cookies.set(cookie.name, rawToken, {
    httpOnly: cookie.httpOnly,
    sameSite: cookie.sameSite,
    secure: cookie.secure,
    path: cookie.path,
    expires: cookie.expires,
  });
}

export function clearAnonymousCartCookie(response: NextResponse): void {
  const expired = buildExpiredCartCookieOptions();
  response.cookies.set(expired.name, "", {
    httpOnly: expired.httpOnly,
    sameSite: expired.sameSite,
    secure: expired.secure,
    path: expired.path,
    expires: expired.expires,
  });
}

export function enforceCouponRateLimit(request: Request, actorKey: string): void {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || "local";
  const key = `coupon:${ip}:${actorKey}`;
  const result = couponRateLimiter.consume(key);
  if (!result.allowed) {
    throw new DomainError(
      429,
      "RATE_LIMITED",
      "Too many coupon attempts. Please wait a few minutes and try again.",
    );
  }
}
