import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultPaymentService } from "@/server/services/payment.service";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { createPaymentAttemptSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const body = await parseJsonBody(request);
    const parsed = createPaymentAttemptSchema.parse(body);

    const initiated = await defaultPaymentService.initiateOnlinePayment(
      session.user.id,
      parsed.orderId,
    );
    return apiOk(initiated, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
