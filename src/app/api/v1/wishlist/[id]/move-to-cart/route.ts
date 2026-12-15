import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultWishlistService } from "@/server/services/wishlist.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { assertTrustedMutationOrigin } from "@/server/services/request-context";
import {
  uuidSchema,
  wishlistMoveToCartSchema,
} from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const { id } = await context.params;
    const wishlistItemId = uuidSchema.parse(id);

    let rawBody: unknown = {};
    const text = await request.text();
    if (text.trim().length > 0) {
      try {
        rawBody = JSON.parse(text);
      } catch {
        rawBody = {};
      }
    }
    const parsed = wishlistMoveToCartSchema.parse(rawBody);

    const result = await defaultWishlistService.moveToCart(
      session.user.id,
      wishlistItemId,
      parsed.variantId,
    );

    const response = apiOk({
      cart: result.cart,
      items: result.wishlist,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
