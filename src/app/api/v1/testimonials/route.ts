import { defaultCmsService } from "@/server/services/cms.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }
    const testimonials = await defaultCmsService.listVerifiedTestimonials();
    return apiOk({ testimonials });
  } catch (error) {
    return handleApiError(error);
  }
}
