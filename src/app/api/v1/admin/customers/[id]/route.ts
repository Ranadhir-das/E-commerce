import { z } from "zod";
import {
  requireAdminMutation,
  requireAdminRequest,
} from "@/server/auth/admin-guard";
import { defaultAdminCustomersService } from "@/server/services/admin-customers.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { adminCustomerStatusSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid("Invalid customer identifier.");

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdminRequest(request);
    const { id } = await context.params;
    const validId = idSchema.parse(id);
    const customer = await defaultAdminCustomersService.getCustomerById(validId);
    const response = apiOk({ customer });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const validId = idSchema.parse(id);
    const body = await parseJsonBody(request);
    const input = adminCustomerStatusSchema.parse(body);
    const result = await defaultAdminCustomersService.updateCustomerStatus(
      admin,
      validId,
      {
        status: input.status,
        reason: input.reason ?? null,
      },
    );
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
