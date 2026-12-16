import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> },
) {
  try {
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const { orderNumber } = await context.params;
    const order = await defaultOrderFulfilmentService.getCustomerOrderByNumber(
      session.user.id,
      orderNumber,
    );
    const response = apiOk({ order });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
