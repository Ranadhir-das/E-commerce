import { requireAdminRequest } from "@/server/auth/admin-guard";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";
import { adminOrdersQuerySchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const query = adminOrdersQuerySchema.parse(
      Object.fromEntries(url.searchParams.entries()),
    );
    const result = await defaultOrderFulfilmentService.listAdminOrders(query);
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
