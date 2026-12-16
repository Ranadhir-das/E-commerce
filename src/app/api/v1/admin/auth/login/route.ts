import { verifyTrustedOrigin } from "@/server/auth/csrf";
import { buildSessionCookieOptions } from "@/server/auth/cookies";
import { defaultSessionService } from "@/server/auth/session-service";
import { hashIpAddress } from "@/server/auth/tokens";
import { getPrismaClient, isDatabaseConfigured } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { resolveClientIp } from "@/server/services/client-ip";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { loginInputSchema } from "@/server/validation/auth";

export const dynamic = "force-dynamic";

/**
 * Dedicated administrator login endpoint reusing the existing User, Session,
 * PasswordHasher, CSRF, and rate-limiting architecture.
 * Explicitly rejects CUSTOMER accounts and never allows public admin registration.
 */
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

    const ipAddress = resolveClientIp(request);
    const userAgent = request.headers.get("user-agent");

    const result = await defaultSessionService.loginWithPassword(input, {
      ipAddress,
      userAgent,
    });

    if (result.user.role !== "ADMIN") {
      // Immediately revoke the newly created non-admin session and reject access
      await defaultSessionService.revokeSession(result.session.id);
      return apiError(
        403,
        "ADMIN_ACCESS_REQUIRED",
        "Administrator privileges are required to sign in to the administration panel.",
      );
    }

    await recordAuditLog(getPrismaClient(), {
      actorUserId: result.user.id,
      actorRole: result.user.role,
      action: "ADMIN_LOGIN_SUCCESS",
      entityType: "Session",
      entityId: result.session.id,
      metadata: {
        ipHashPrefix: hashIpAddress(ipAddress).slice(0, 12),
      },
    });

    const response = apiOk({ user: result.user });
    const cookie = buildSessionCookieOptions(result.session.expiresAt);
    response.cookies.set(cookie.name, result.rawToken, {
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
      secure: cookie.secure,
      path: cookie.path,
      expires: cookie.expires,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
