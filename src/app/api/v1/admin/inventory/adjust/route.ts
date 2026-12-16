import { requireAdminMutation } from "@/server/auth/admin-guard";
import { defaultAdminInventoryService } from "@/server/services/admin-inventory.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { adminInventoryAdjustSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const admin = await requireAdminMutation(request);
    const body = await parseJsonBody(request);
    const input = adminInventoryAdjustSchema.parse(body);

    const adjusted = await defaultAdminInventoryService.adjustStock(admin, input);
    const response = apiOk(adjusted);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
