import { defaultCatalogueService } from "@/server/services/catalogue.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { slugSchema } from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug: rawSlug } = await context.params;
    const parsedSlug = slugSchema.safeParse(rawSlug.toLowerCase());
    if (!parsedSlug.success) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    }

    const product = await defaultCatalogueService.getPublicProductBySlug(
      parsedSlug.data,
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
