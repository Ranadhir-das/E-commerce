import { defaultCmsService } from "@/server/services/cms.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { slugParamSchema } from "@/server/validation/content";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const { slug } = await context.params;
    const parsedSlug = slugParamSchema.safeParse(slug);
    if (!parsedSlug.success) {
      return apiError(404, "PAGE_NOT_FOUND", "Page not found.");
    }

    const page = await defaultCmsService.getPublishedPageBySlug(parsedSlug.data);
    if (!page) {
      return apiError(404, "PAGE_NOT_FOUND", "Page not found.");
    }

    return apiOk({ page });
  } catch (error) {
    return handleApiError(error);
  }
}
