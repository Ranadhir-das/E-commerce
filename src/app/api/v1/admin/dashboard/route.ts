import { requireAdminRequest } from "@/server/auth/admin-guard";
import { defaultAdminDashboardService } from "@/server/services/admin-dashboard.service";
import { apiOk, handleApiError } from "@/server/services/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const metrics = await defaultAdminDashboardService.getDashboardMetrics();
    const response = apiOk(metrics);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
