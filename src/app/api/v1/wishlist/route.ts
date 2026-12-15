import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { defaultWishlistService } from "@/server/services/wishlist.service";
import { apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { wishlistAddSchema } from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const items = await defaultWishlistService.listWishlist(session.user.id);
    const response = apiOk({ items });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const body = await parseJsonBody(request);
    const input = wishlistAddSchema.parse(body);

    const result = await defaultWishlistService.addItem(session.user.id, input);
    const response = apiOk(
      { item: result.item, created: result.created },
      { status: result.created ? 201 : 200 },
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
