import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultCheckoutService } from "@/server/services/checkout.service";
import { apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { createOrderSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const body = await parseJsonBody(request);
    const parsed = createOrderSchema.parse(body);
    const idempotencyKey = request.headers.get("idempotency-key") ?? "";

    const result = await defaultCheckoutService.createOrder(
      session.user.id,
      {
        addressId: parsed.addressId,
        billingAddressId: parsed.billingAddressId,
        paymentMethod: parsed.paymentMethod,
        expectedTotalPaise: parsed.expectedTotalPaise,
      },
      idempotencyKey,
    );

    return apiOk(result, { status: result.idempotentReplay ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
