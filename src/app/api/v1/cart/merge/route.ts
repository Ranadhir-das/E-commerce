import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { extractAnonymousCartToken } from "@/server/auth/cart-cookie";
import { defaultCartService } from "@/server/services/cart.service";
import { apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  clearAnonymousCartCookie,
} from "@/server/services/request-context";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const rawAnonToken = extractAnonymousCartToken(request.headers.get("cookie"));

    const result = await defaultCartService.mergeAnonymousCartIntoUserCart(
      session.user.id,
      rawAnonToken,
    );

    const response = apiOk({
      cart: result.cart,
      mergeSummary: result.mergeSummary,
    });
    if (rawAnonToken) {
      clearAnonymousCartCookie(response);
    }
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
