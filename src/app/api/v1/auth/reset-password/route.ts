import { verifyTrustedOrigin } from "@/server/auth/csrf";
import { buildExpiredSessionCookieOptions } from "@/server/auth/cookies";
import { resolveClientIp } from "@/server/services/client-ip";
import { defaultPasswordRecoveryService } from "@/server/services/password-recovery.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { resetPasswordSchema } from "@/server/validation/auth";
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

    const input = resetPasswordSchema.parse(rawBody);

    if (!isDatabaseConfigured()) {
      return apiError(
        503,
        "DATABASE_UNAVAILABLE",
        "Authentication database is not configured in this environment.",
      );
    }

    const ipAddress = resolveClientIp(request);
    const result = await defaultPasswordRecoveryService.resetPasswordWithToken(
      { token: input.token, newPassword: input.newPassword },
      { ipAddress },
    );

    const response = apiOk({
      reset: result.reset,
      message: result.message,
    });
    const expired = buildExpiredSessionCookieOptions();
    response.cookies.set(expired.name, "", {
      httpOnly: expired.httpOnly,
      sameSite: expired.sameSite,
      secure: expired.secure,
      path: expired.path,
      expires: expired.expires,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
