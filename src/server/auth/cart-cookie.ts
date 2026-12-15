import "server-only";
import { getServerEnv, type ServerEnv } from "@/config/env";
import { resolveSessionCookieSecureFlag } from "@/server/auth/cookies";
import { extractCookieValue } from "@/server/auth/guards";

export const ANONYMOUS_CART_COOKIE_NAME = "sasa_cart";
export const ANONYMOUS_CART_TTL_DAYS = 30;

export interface CartCookieOptions {
  name: string;
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires: Date;
}

export function computeCartExpiryDate(now: Date = new Date()): Date {
  return new Date(now.getTime() + ANONYMOUS_CART_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function buildCartCookieOptions(
  expiresAt: Date = computeCartExpiryDate(),
  env: ServerEnv = getServerEnv(),
): CartCookieOptions {
  return {
    name: ANONYMOUS_CART_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax",
    secure: resolveSessionCookieSecureFlag(env),
    path: "/",
    expires: expiresAt,
  };
}

export function buildExpiredCartCookieOptions(
  env: ServerEnv = getServerEnv(),
): CartCookieOptions {
  return buildCartCookieOptions(new Date(0), env);
}

export function extractAnonymousCartToken(
  cookieHeader: string | null,
): string | null {
  const value = extractCookieValue(cookieHeader, ANONYMOUS_CART_COOKIE_NAME);
  if (!value || value.length < 32 || value.length > 128) {
    return null;
  }
  return value;
}
