import { defaultCartService } from "@/server/services/cart.service";
import { apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  enforceCouponRateLimit,
  parseJsonBody,
  resolveCartActor,
} from "@/server/services/request-context";
import { cartCouponSchema } from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    const body = await parseJsonBody(request);
    const input = cartCouponSchema.parse(body);

    const { actor } = await resolveCartActor(request);
    if (input.code !== null) {
      const actorKey =
        actor.type === "user" ? actor.userId : (actor.rawToken ?? "anon");
      enforceCouponRateLimit(request, actorKey);
    }

    const cart = await defaultCartService.applyOrRemoveCoupon(actor, input.code);
    const response = apiOk({ cart });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
