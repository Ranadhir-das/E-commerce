import { requireAdminMutation } from "@/server/auth/admin-guard";
import { defaultAdminCatalogueService } from "@/server/services/admin-catalogue.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { uuidParamSchema } from "@/server/validation/address";
import { adminProductImageAttachSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    }

    const body = await parseJsonBody(request);
    const input = adminProductImageAttachSchema.parse(body);
    const product = await defaultAdminCatalogueService.addProductImage(
      admin,
      parsedId.data,
      input,
    );
    const response = apiOk({ product }, { status: 201 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
