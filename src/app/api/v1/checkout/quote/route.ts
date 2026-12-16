import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultCheckoutService } from "@/server/services/checkout.service";
import { apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { checkoutQuoteSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const body = await parseJsonBody(request);
    const parsed = checkoutQuoteSchema.parse(body);

    const quote = await defaultCheckoutService.getCheckoutQuote(
      session.user.id,
      parsed,
    );
    return apiOk(quote);
  } catch (error) {
    return handleApiError(error);
  }
}
