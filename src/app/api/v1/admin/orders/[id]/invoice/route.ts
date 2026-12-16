import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/server/auth/admin-guard";
import { handleApiError } from "@/server/services/http";
import {
  defaultInvoiceService,
  renderInvoiceHtml,
  renderInvoicePdfBuffer,
} from "@/server/services/invoice.service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminRequest(request);
    const { id } = await context.params;
    const url = new URL(request.url);
    const format = (url.searchParams.get("format") ?? "pdf").toLowerCase();

    const invoice = await defaultInvoiceService.getAuthorizedInvoiceByOrderId({
      orderId: id,
      requestingUserId: admin.user.id,
      isAdmin: true,
    });

    if (format === "html") {
      return new NextResponse(renderInvoiceHtml(invoice), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const pdfBytes = await renderInvoicePdfBuffer(invoice);
    const safeFilename = `${invoice.invoiceNumber.replace(/[^A-Za-z0-9._-]/g, "_")}.pdf`;
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
