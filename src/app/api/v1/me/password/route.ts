import { buildSessionCookieOptions } from "@/server/auth/cookies";
import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultAccountService } from "@/server/services/account.service";
import { resolveClientIp } from "@/server/services/client-ip";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { changePasswordSchema } from "@/server/validation/auth";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const body = await parseJsonBody(request);
    const input = changePasswordSchema.parse(body);

    const ipAddress = resolveClientIp(request);
    const userAgent = request.headers.get("user-agent");

    const rotated = await defaultAccountService.changePassword(
      session,
      {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
      },
      { ipAddress, userAgent },
    );

    const response = apiOk({
      changed: true,
      message: "Password updated. Other active sessions have been signed out.",
    });
    const cookie = buildSessionCookieOptions(rotated.expiresAt);
    response.cookies.set(cookie.name, rotated.rawToken, {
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
