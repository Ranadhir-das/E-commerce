import { defaultCatalogueService } from "@/server/services/catalogue.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { productListQuerySchema } from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawParams = Object.fromEntries(searchParams.entries());
    const query = productListQuerySchema.parse(rawParams);

    const result = await defaultCatalogueService.listPublicProducts(query);
    const response = apiOk(
      { products: result.items },
      { meta: result.meta },
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
