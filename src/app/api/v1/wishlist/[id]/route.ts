import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultWishlistService } from "@/server/services/wishlist.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { assertTrustedMutationOrigin } from "@/server/services/request-context";
import { uuidSchema } from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const { id } = await context.params;
    const wishlistItemId = uuidSchema.parse(id);

    await defaultWishlistService.removeItem(session.user.id, wishlistItemId);
    const items = await defaultWishlistService.listWishlist(session.user.id);
    const response = apiOk({ removedId: wishlistItemId, items });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
