import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultAddressService } from "@/server/services/address.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { assertTrustedMutationOrigin } from "@/server/services/request-context";
import { uuidParamSchema } from "@/server/validation/address";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    assertTrustedMutationOrigin(request);
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(404, "ADDRESS_NOT_FOUND", "Saved address was not found.");
    }

    const address = await defaultAddressService.setDefaultAddress(
      session.user.id,
      parsedId.data,
    );
    const response = apiOk({ address });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
