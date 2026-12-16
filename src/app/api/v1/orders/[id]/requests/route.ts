import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { customerOrderRequestSchema } from "@/server/validation/commerce";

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
    const parsed = customerOrderRequestSchema.parse(body);

    const created =
      await defaultOrderFulfilmentService.submitCustomerOrderRequest(
        session.user.id,
        id,
        parsed,
      );
    return apiOk({ request: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
