import { requireAdminMutation } from "@/server/auth/admin-guard";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";
import { parseJsonBody } from "@/server/services/request-context";
import { adminRefundSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const input = adminRefundSchema.parse(body);

    const result = await defaultOrderFulfilmentService.recordAdminRefund(
      admin,
      id,
      input,
    );
    return apiOk(result, { status: result.idempotentReplay ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
