import { requireAdminRequest } from "@/server/auth/admin-guard";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultReviewService } from "@/server/services/review.service";
import { adminReviewsQuerySchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const query = adminReviewsQuerySchema.parse(
      Object.fromEntries(url.searchParams.entries()),
    );
    const result = await defaultReviewService.listAdminReviews(query);
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
