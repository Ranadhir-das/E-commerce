import { requireAdminRequest } from "@/server/auth/admin-guard";
import { defaultAdminReportsService } from "@/server/services/admin-reports.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { adminReportsQuerySchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const query = adminReportsQuerySchema.parse(
      Object.fromEntries(url.searchParams.entries()),
    );
    const report = await defaultAdminReportsService.getSalesReport(query);
    const response = apiOk({ report });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
