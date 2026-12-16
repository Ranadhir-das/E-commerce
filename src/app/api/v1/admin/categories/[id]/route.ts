import { requireAdminMutation } from "@/server/auth/admin-guard";
import { defaultAdminCatalogueService } from "@/server/services/admin-catalogue.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { uuidParamSchema } from "@/server/validation/address";
import { adminCategorySchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(404, "CATEGORY_NOT_FOUND", "Category not found.");
    }

    const body = await parseJsonBody(request);
    const input = adminCategorySchema.parse(body);
    const category = await defaultAdminCatalogueService.updateCategory(
      admin,
      parsedId.data,
      input,
    );
    const response = apiOk({ category });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(404, "CATEGORY_NOT_FOUND", "Category not found.");
    }

    const result = await defaultAdminCatalogueService.deleteCategory(
      admin,
      parsedId.data,
    );
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
