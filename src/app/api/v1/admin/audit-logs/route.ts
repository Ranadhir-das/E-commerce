import { requireAdminRequest } from "@/server/auth/admin-guard";
import { defaultAuditLogService } from "@/server/services/audit.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { adminPaginationQuerySchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const base = adminPaginationQuerySchema.parse({
      page: url.searchParams.get("page") ?? undefined,
      limit: url.searchParams.get("limit") ?? "25",
    });

    const result = await defaultAuditLogService.listAuditLogs({
      page: base.page,
      limit: base.limit,
      action: url.searchParams.get("action") ?? undefined,
      entityType: url.searchParams.get("entityType") ?? undefined,
      actorUserId: url.searchParams.get("actorUserId") ?? undefined,
    });

    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
