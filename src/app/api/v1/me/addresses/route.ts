import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultAddressService } from "@/server/services/address.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { addressCreateSchema } from "@/server/validation/address";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const addresses = await defaultAddressService.listAddresses(session.user.id);
    const response = apiOk({ addresses });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const body = await parseJsonBody(request);
    const input = addressCreateSchema.parse(body);

    const address = await defaultAddressService.createAddress(
      session.user.id,
      input,
    );
    const response = apiOk({ address }, { status: 201 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
