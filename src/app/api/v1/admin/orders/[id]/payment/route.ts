import { requireAdminMutation } from "@/server/auth/admin-guard";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultPaymentService } from "@/server/services/payment.service";
import { parseJsonBody } from "@/server/services/request-context";
import { adminCodPaymentUpdateSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const input = adminCodPaymentUpdateSchema.parse(body);

    const updated = await defaultPaymentService.recordCodPaymentStatus(
      admin,
      id,
      input,
    );
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
