import { defaultCmsService } from "@/server/services/cms.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { bannerListQuerySchema } from "@/server/validation/content";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const url = new URL(request.url);
    const query = bannerListQuerySchema.parse({
      placement: url.searchParams.get("placement") ?? undefined,
    });

    const banners = await defaultCmsService.listActiveBanners(query.placement);
    return apiOk({ banners });
  } catch (error) {
    return handleApiError(error);
  }
}
