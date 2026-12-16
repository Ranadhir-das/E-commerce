import { getServerEnv } from "@/config/env";
import { verifyTrustedOrigin } from "@/server/auth/csrf";
import { buildSessionCookieOptions } from "@/server/auth/cookies";
import { extractAnonymousCartToken } from "@/server/auth/cart-cookie";
import { defaultRegisterRateLimiter } from "@/server/auth/rate-limiter";
import { defaultSessionService } from "@/server/auth/session-service";
import { hashIpAddress } from "@/server/auth/tokens";
import { defaultCartService } from "@/server/services/cart.service";
import { resolveClientIp } from "@/server/services/client-ip";
import { defaultEmailService } from "@/server/services/email.service";
import { clearAnonymousCartCookie } from "@/server/services/request-context";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { registerCustomerRequestSchema } from "@/server/validation/auth";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const originCheck = verifyTrustedOrigin(request);
    if (!originCheck.allowed) {
      return apiError(
        403,
        "CSRF_ORIGIN_REJECTED",
        "Request origin could not be verified.",
      );
    }

    const ipAddress = resolveClientIp(request);
    const rateCheck = defaultRegisterRateLimiter.consume(
      `register:ip:${hashIpAddress(ipAddress)}`,
    );
    if (!rateCheck.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Too many registration attempts. Please try again later.",
        { headers: { "Retry-After": String(rateCheck.retryAfterSeconds) } },
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
    }

    const input = registerCustomerRequestSchema.parse(rawBody);

    if (!isDatabaseConfigured()) {
      return apiError(
        503,
        "DATABASE_UNAVAILABLE",
        "Authentication database is not configured in this environment.",
      );
    }

    const userAgent = request.headers.get("user-agent");
    const result = await defaultSessionService.registerCustomerWithSession(
      {
        name: input.name,
        email: input.email,
        mobile: input.mobile,
        password: input.password,
      },
      { ipAddress, userAgent },
    );

    const rawAnonCartToken = extractAnonymousCartToken(
      request.headers.get("cookie"),
    );
    const cartMerge = rawAnonCartToken
      ? await defaultCartService.mergeAnonymousCartIntoUserCart(
          result.user.id,
          rawAnonCartToken,
        )
      : null;

    // Best-effort welcome email using trusted APP_URL (never breaks registration if SMTP is deferred)
    try {
      const accountUrl = new URL("/account", getServerEnv().APP_URL).toString();
      await defaultEmailService.sendWelcomeEmail({
        to: result.user.email,
        recipientName: result.user.name,
        accountUrl,
      });
    } catch {
      // Intentionally non-fatal during registration
    }

    const response = apiOk(
      {
        user: result.user,
        cartMerge: cartMerge?.mergeSummary ?? null,
      },
      { status: 201 },
    );
    const cookie = buildSessionCookieOptions(result.session.expiresAt);
    response.cookies.set(cookie.name, result.rawToken, {
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
      secure: cookie.secure,
      path: cookie.path,
      expires: cookie.expires,
    });
    if (rawAnonCartToken) {
      clearAnonymousCartCookie(response);
    }
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
