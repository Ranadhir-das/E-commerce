import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { apiError, apiOk, handleApiError } from "@/server/services/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    if (!isDatabaseConfigured()) {
      return apiError(
        401,
        "UNAUTHENTICATED",
        "Authentication is required to access this resource.",
      );
    }

    const session = await getSessionFromRequest(request);
    const active = assertAuthenticated(session);
    const response = apiOk({ user: active.user });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
