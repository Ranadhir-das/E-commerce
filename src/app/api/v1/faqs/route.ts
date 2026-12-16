import { defaultCmsService } from "@/server/services/cms.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { faqListQuerySchema } from "@/server/validation/content";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const url = new URL(request.url);
    const query = faqListQuerySchema.parse({
      category: url.searchParams.get("category") ?? undefined,
      productId: url.searchParams.get("productId") ?? undefined,
    });

    const faqs = await defaultCmsService.listPublishedFaqs(query);
    return apiOk({ faqs });
  } catch (error) {
    return handleApiError(error);
  }
}
