import { requireAdminRequest } from "@/server/auth/admin-guard";
import { defaultAdminInventoryService } from "@/server/services/admin-inventory.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { adminPaginationQuerySchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const base = adminPaginationQuerySchema.parse({
      page: url.searchParams.get("page") ?? undefined,
      limit: url.searchParams.get("limit") ?? "25",
      q: url.searchParams.get("q") ?? undefined,
    });
    const stockRaw = url.searchParams.get("stock");
    const stockFilter =
      stockRaw === "low_stock" ||
      stockRaw === "out_of_stock" ||
      stockRaw === "in_stock"
        ? stockRaw
        : "all";

    const result = await defaultAdminInventoryService.listInventory({
      page: base.page,
      limit: base.limit,
      q: base.q,
      stockFilter,
    });
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
