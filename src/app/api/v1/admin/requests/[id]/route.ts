import { requireAdminMutation } from "@/server/auth/admin-guard";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";
import { parseJsonBody } from "@/server/services/request-context";
import { adminOrderRequestReviewSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const input = adminOrderRequestReviewSchema.parse(body);

    const updated = await defaultOrderFulfilmentService.reviewAdminOrderRequest(
      admin,
      id,
      input,
    );
    return apiOk({ request: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
