import { verifyTrustedOrigin } from "@/server/auth/csrf";
import { buildExpiredSessionCookieOptions } from "@/server/auth/cookies";
import { getSessionFromRequest } from "@/server/auth/guards";
import { defaultSessionService } from "@/server/auth/session-service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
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

    if (isDatabaseConfigured()) {
      const current = await getSessionFromRequest(request);
      if (current) {
        await defaultSessionService.revokeSession(current.session.id);
      }
    }

    const response = apiOk({ loggedOut: true });
    const expiredCookie = buildExpiredSessionCookieOptions();
    response.cookies.set(expiredCookie.name, "", {
      httpOnly: expiredCookie.httpOnly,
      sameSite: expiredCookie.sameSite,
      secure: expiredCookie.secure,
      path: expiredCookie.path,
      expires: expiredCookie.expires,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
