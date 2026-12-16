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
      return apiError(404, "POST_NOT_FOUND", "Article not found.");
    }

    const result = await defaultCmsService.getPublishedBlogPostBySlug(
      parsedSlug.data,
    );
    if (!result) {
      return apiError(404, "POST_NOT_FOUND", "Article not found.");
    }

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
