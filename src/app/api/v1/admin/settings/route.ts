import {
  requireAdminMutation,
  requireAdminRequest,
} from "@/server/auth/admin-guard";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { defaultStoreSettingsService } from "@/server/services/store-settings.service";
import { adminCommerceSettingsSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const settings = await defaultStoreSettingsService.getAdminStoreSettings();
    const response = apiOk({ settings });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminMutation(request);
    const body = await parseJsonBody(request);
    const input = adminCommerceSettingsSchema.parse(body);
    const settings = await defaultStoreSettingsService.updateStoreSettings(
      admin,
      input,
    );
    const response = apiOk({ settings });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
