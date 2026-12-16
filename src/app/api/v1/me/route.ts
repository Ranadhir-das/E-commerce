import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultAccountService } from "@/server/services/account.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { updateProfileSchema } from "@/server/validation/auth";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const profile = await defaultAccountService.getProfile(session.user.id);
    const response = apiOk({ profile });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const body = await parseJsonBody(request);
    const input = updateProfileSchema.parse(body);

    const profile = await defaultAccountService.updateProfile(
      session.user.id,
      input,
    );
    const response = apiOk({ profile });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
