import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/server/auth/admin-guard";
import { defaultAdminReportsService } from "@/server/services/admin-reports.service";
import { handleApiError } from "@/server/services/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const admin = await requireAdminRequest(request);
    const exported = await defaultAdminReportsService.exportCustomersCsv(admin);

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
