import { requireAdminMutation } from "@/server/auth/admin-guard";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { defaultReviewService } from "@/server/services/review.service";
import { adminReviewModerateSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const input = adminReviewModerateSchema.parse(body);

    const review = await defaultReviewService.moderateReview(admin, id, input);
    return apiOk({ review });
  } catch (error) {
    return handleApiError(error);
  }
}
