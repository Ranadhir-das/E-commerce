import {
  requireAdminMutation,
  requireAdminRequest,
} from "@/server/auth/admin-guard";
import { defaultAdminCatalogueService } from "@/server/services/admin-catalogue.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { uuidParamSchema } from "@/server/validation/address";
import { adminProductSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    await requireAdminRequest(request);
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    }

    const product = await defaultAdminCatalogueService.getProductById(
      parsedId.data,
    );
    if (!product) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    }

    const response = apiOk({ product });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    }

    const body = await parseJsonBody(request);
    const input = adminProductSchema.parse(body);
    const product = await defaultAdminCatalogueService.updateProduct(
      admin,
      parsedId.data,
      input,
    );
    const response = apiOk({ product });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Safe product archival (never destructive deletion, preserving cart/order history).
 */
export async function DELETE(request: Request, context: RouteContext) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    }

    const product = await defaultAdminCatalogueService.archiveProduct(
      admin,
      parsedId.data,
    );
    const response = apiOk({ product });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
