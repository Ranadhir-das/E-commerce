import { NextResponse } from "next/server";
import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { handleApiError } from "@/server/services/http";
import {
  defaultInvoiceService,
  renderInvoiceHtml,
  renderInvoicePdfBuffer,
} from "@/server/services/invoice.service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> },
) {
  try {
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const { orderNumber } = await context.params;
    const url = new URL(request.url);
    const format = (url.searchParams.get("format") ?? "pdf").toLowerCase();

    const invoice = await defaultInvoiceService.getAuthorizedInvoiceByOrderNumber({
      orderNumber,
      requestingUserId: session.user.id,
      isAdmin: session.user.role === "ADMIN",
    });

    if (format === "html") {
      const html = renderInvoiceHtml(invoice);
      return new NextResponse(html, {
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
