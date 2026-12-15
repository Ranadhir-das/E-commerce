import "server-only";
import { getServerEnv } from "@/config/env";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export interface OriginVerificationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Verifies trusted Origin/Referer on state-changing HTTP requests to defend against CSRF.
 * External webhooks (e.g., Razorpay in Gate F) bypass this helper and use HMAC-SHA256 verification.
 */
export function verifyTrustedOrigin(
  request: Pick<Request, "method" | "headers">,
  configuredAppUrl: string = getServerEnv().APP_URL,
): OriginVerificationResult {
  const method = request.method.toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return { allowed: true };
  }

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(configuredAppUrl).origin;
  } catch {
    return { allowed: false, reason: "INVALID_APP_URL" };
  }

  const originHeader = request.headers.get("origin");
  if (originHeader) {
    return originHeader === expectedOrigin
      ? { allowed: true }
      : { allowed: false, reason: "ORIGIN_MISMATCH" };
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      return refererOrigin === expectedOrigin
        ? { allowed: true }
        : { allowed: false, reason: "REFERER_MISMATCH" };
    } catch {
      return { allowed: false, reason: "INVALID_REFERER" };
    }
  }

  return { allowed: false, reason: "MISSING_ORIGIN_AND_REFERER" };
}
