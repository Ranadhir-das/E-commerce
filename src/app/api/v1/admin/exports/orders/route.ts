import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/server/auth/admin-guard";
import { defaultAdminReportsService } from "@/server/services/admin-reports.service";
import { handleApiError } from "@/server/services/http";
import { adminReportsQuerySchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const admin = await requireAdminRequest(request);
    const url = new URL(request.url);
    const query = adminReportsQuerySchema.parse(
      Object.fromEntries(url.searchParams.entries()),
    );
    const exported = await defaultAdminReportsService.exportOrdersCsv(
      admin,
      query,
    );

    return new NextResponse(exported.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exported.filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
