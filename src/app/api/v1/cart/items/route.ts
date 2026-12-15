import { defaultCartService } from "@/server/services/cart.service";
import { apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  attachAnonymousCartCookie,
  parseJsonBody,
  resolveCartActor,
} from "@/server/services/request-context";
import { cartItemAddSchema } from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    const body = await parseJsonBody(request);
    const input = cartItemAddSchema.parse(body);

    const { actor } = await resolveCartActor(request);
    const result = await defaultCartService.addItem(actor, input);

    const response = apiOk({ cart: result.cart }, { status: 201 });
    if (result.newAnonymousToken) {
      attachAnonymousCartCookie(
        response,
        result.newAnonymousToken,
        result.anonymousExpiresAt,
      );
    }
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
