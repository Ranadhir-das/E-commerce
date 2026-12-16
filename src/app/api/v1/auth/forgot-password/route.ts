import { verifyTrustedOrigin } from "@/server/auth/csrf";
import { resolveClientIp } from "@/server/services/client-ip";
import { defaultPasswordRecoveryService } from "@/server/services/password-recovery.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { forgotPasswordSchema } from "@/server/validation/auth";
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

    const input = forgotPasswordSchema.parse(rawBody);

    if (!isDatabaseConfigured()) {
      return apiError(
        503,
        "DATABASE_UNAVAILABLE",
        "Authentication database is not configured in this environment.",
      );
    }

    const ipAddress = resolveClientIp(request);
    const result = await defaultPasswordRecoveryService.requestPasswordReset(
      input,
      { ipAddress },
    );

    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
