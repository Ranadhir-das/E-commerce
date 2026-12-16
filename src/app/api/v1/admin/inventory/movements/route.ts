import { requireAdminRequest } from "@/server/auth/admin-guard";
import { defaultAdminInventoryService } from "@/server/services/admin-inventory.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { uuidParamSchema } from "@/server/validation/address";
import { adminPaginationQuerySchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const base = adminPaginationQuerySchema.parse({
      page: url.searchParams.get("page") ?? undefined,
      limit: url.searchParams.get("limit") ?? "25",
    });
    const variantRaw = url.searchParams.get("variantId");
    const variantId =
      variantRaw && uuidParamSchema.safeParse(variantRaw).success
        ? variantRaw
        : undefined;

    const result = await defaultAdminInventoryService.listMovements({
      page: base.page,
      limit: base.limit,
      variantId,
    });
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
