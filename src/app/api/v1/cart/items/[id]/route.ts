import { defaultCartService } from "@/server/services/cart.service";
import { apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
  resolveCartActor,
} from "@/server/services/request-context";
import {
  cartItemUpdateSchema,
  uuidSchema,
} from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertTrustedMutationOrigin(request);
    const { id } = await context.params;
    const cartItemId = uuidSchema.parse(id);

    const body = await parseJsonBody(request);
    const input = cartItemUpdateSchema.parse(body);

    const { actor } = await resolveCartActor(request);
    const cart = await defaultCartService.updateItemQuantity(
      actor,
      cartItemId,
      input.quantity,
    );

    const response = apiOk({ cart });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertTrustedMutationOrigin(request);
    const { id } = await context.params;
    const cartItemId = uuidSchema.parse(id);

    const { actor } = await resolveCartActor(request);
    const cart = await defaultCartService.removeItem(actor, cartItemId);

    const response = apiOk({ cart });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
