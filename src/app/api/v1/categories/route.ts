import { defaultCatalogueService } from "@/server/services/catalogue.service";
import { apiOk, handleApiError } from "@/server/services/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const categories = await defaultCatalogueService.listPublicCategories();
    const response = apiOk({ categories });
    response.headers.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
