import { z } from "zod";
import { requireAdminMutation } from "@/server/auth/admin-guard";
import { defaultAdminContentService } from "@/server/services/admin-content.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { adminBannerSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid("Invalid banner identifier.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const validId = idSchema.parse(id);
    const body = await parseJsonBody(request);
    const input = adminBannerSchema.parse(body);
    const banner = await defaultAdminContentService.updateBanner(
      admin,
      validId,
      input,
    );
    const response = apiOk({ banner });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const validId = idSchema.parse(id);
    await defaultAdminContentService.deleteBanner(admin, validId);
    const response = apiOk({ deleted: true, id: validId });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
