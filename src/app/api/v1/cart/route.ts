import { defaultCartService } from "@/server/services/cart.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { resolveCartActor } from "@/server/services/request-context";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { actor } = await resolveCartActor(request);
    const cart = await defaultCartService.getCart(actor);
    const response = apiOk({ cart });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
