import { verifyTrustedOrigin } from "@/server/auth/csrf";
import { buildSessionCookieOptions } from "@/server/auth/cookies";
import { extractAnonymousCartToken } from "@/server/auth/cart-cookie";
import { defaultSessionService } from "@/server/auth/session-service";
import { defaultCartService } from "@/server/services/cart.service";
import { clearAnonymousCartCookie } from "@/server/services/request-context";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { loginInputSchema } from "@/server/validation/auth";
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

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
    }

    const input = loginInputSchema.parse(rawBody);

    if (!isDatabaseConfigured()) {
      return apiError(
        503,
        "DATABASE_UNAVAILABLE",
        "Authentication database is not configured in this environment.",
      );
    }

    const forwarded = request.headers.get("x-forwarded-for");
    const ipAddress = forwarded?.split(",")[0]?.trim() ?? null;
    const userAgent = request.headers.get("user-agent");

    const result = await defaultSessionService.loginWithPassword(input, {
      ipAddress,
      userAgent,
    });

    const rawAnonCartToken = extractAnonymousCartToken(
      request.headers.get("cookie"),
    );
    const cartMerge = rawAnonCartToken
      ? await defaultCartService.mergeAnonymousCartIntoUserCart(
          result.user.id,
          rawAnonCartToken,
        )
      : null;

    const response = apiOk({
      user: result.user,
      cartMerge: cartMerge?.mergeSummary ?? null,
    });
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
