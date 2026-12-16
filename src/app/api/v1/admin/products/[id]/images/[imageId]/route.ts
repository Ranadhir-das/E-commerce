import { requireAdminMutation } from "@/server/auth/admin-guard";
import { defaultAdminCatalogueService } from "@/server/services/admin-catalogue.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { uuidParamSchema } from "@/server/validation/address";
import { adminProductImageUpdateSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; imageId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const admin = await requireAdminMutation(request);
    const { id, imageId } = await context.params;
    const parsedProductId = uuidParamSchema.safeParse(id);
    const parsedImageId = uuidParamSchema.safeParse(imageId);
    if (!parsedProductId.success || !parsedImageId.success) {
      return apiError(404, "IMAGE_NOT_FOUND", "Product image not found.");
    }

    const body = await parseJsonBody(request);
    const input = adminProductImageUpdateSchema.parse(body);
    const product = await defaultAdminCatalogueService.updateProductImage(
      admin,
      parsedProductId.data,
      parsedImageId.data,
      input,
    );
    const response = apiOk({ product });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const admin = await requireAdminMutation(request);
    const { id, imageId } = await context.params;
    const parsedProductId = uuidParamSchema.safeParse(id);
    const parsedImageId = uuidParamSchema.safeParse(imageId);
    if (!parsedProductId.success || !parsedImageId.success) {
      return apiError(404, "IMAGE_NOT_FOUND", "Product image not found.");
    }

    const product = await defaultAdminCatalogueService.removeProductImage(
      admin,
      parsedProductId.data,
      parsedImageId.data,
    );
    const response = apiOk({ product });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
