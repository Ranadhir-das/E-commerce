import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { customerCancelOrderSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const parsed = customerCancelOrderSchema.parse(body);

    const order = await defaultOrderFulfilmentService.cancelOrder(
      { type: "CUSTOMER", userId: session.user.id },
      id,
      { reason: parsed.reason },
    );
    return apiOk({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
