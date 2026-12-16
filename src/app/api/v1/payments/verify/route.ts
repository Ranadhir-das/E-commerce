import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultPaymentService } from "@/server/services/payment.service";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { verifyPaymentSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const body = await parseJsonBody(request);
    const parsed = verifyPaymentSchema.parse(body);

    const verified = await defaultPaymentService.verifyOnlinePayment(
      session.user.id,
      parsed,
    );
    return apiOk(verified);
  } catch (error) {
    return handleApiError(error);
  }
}
