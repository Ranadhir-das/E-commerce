import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultAddressService } from "@/server/services/address.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import {
  addressUpdateSchema,
  uuidParamSchema,
} from "@/server/validation/address";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(404, "ADDRESS_NOT_FOUND", "Saved address was not found.");
    }

    const address = await defaultAddressService.getAddress(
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

export async function PATCH(request: Request, context: RouteContext) {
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

    const body = await parseJsonBody(request);
    const input = addressUpdateSchema.parse(body);
    const address = await defaultAddressService.updateAddress(
      session.user.id,
      parsedId.data,
      input,
    );
    const response = apiOk({ address });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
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

    const deleted = await defaultAddressService.deleteAddress(
      session.user.id,
      parsedId.data,
    );
    const response = apiOk(deleted);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
