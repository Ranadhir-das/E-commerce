import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const url = new URL(request.url);
    const page = Number(url.searchParams.get("page") ?? "1") || 1;
    const limit = Number(url.searchParams.get("limit") ?? "15") || 15;

    const result = await defaultOrderFulfilmentService.listCustomerOrders(
      session.user.id,
      { page, limit },
    );
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
