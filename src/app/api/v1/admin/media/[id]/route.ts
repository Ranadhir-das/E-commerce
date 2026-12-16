import { requireAdminMutation } from "@/server/auth/admin-guard";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import { defaultMediaService } from "@/server/services/media.service";
import { uuidParamSchema } from "@/server/validation/address";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(404, "MEDIA_NOT_FOUND", "Media asset was not found.");
    }

    const result = await defaultMediaService.deleteAsset(admin, parsedId.data);
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
