import { requireAdminMutation } from "@/server/auth/admin-guard";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";
import { parseJsonBody } from "@/server/services/request-context";
import { adminFulfilmentUpdateSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const input = adminFulfilmentUpdateSchema.parse(body);

    const order =
      await defaultOrderFulfilmentService.transitionAdminFulfilmentStatus(
        admin,
        id,
        input,
      );
    return apiOk({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
