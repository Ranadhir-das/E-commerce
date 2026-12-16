import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  Prisma,
  type Invoice,
  type PrismaClient,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { DomainError } from "@/server/services/domain-errors";
import { rowToCommerceRulesDTO } from "@/server/services/store-settings.service";
import type { AddressSnapshotDTO } from "@/types/commerce";

export interface InvoiceSellerSnapshot {
  storeName: string;
  legalEntityName: string;
  contactAddress: string;
  contactPhone: string;
  contactEmail: string;
  sellerState: string;
  gstin: string | null;
  commerceRulesVerified: boolean;
}

export interface InvoiceItemSnapshot {
  sku: string;
  productTitle: string;
  packLabel: string;
  hsnCode: string | null;
  gstRateBps: number;
  unitPricePaise: number;
  quantity: number;
  lineSubtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotalPaise: number;
}

export interface InvoiceTotalsSnapshot {
  orderNumber: string;
  paymentMethod: string;
  paymentStatus: string;
  taxMode: string;
  currency: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  couponCode: string | null;
}

export interface ParsedInvoiceDocument {
  id: string;
  orderId: string;
  invoiceNumber: string;
  isTestPreview: boolean;
  issuedAt: Date;
  seller: InvoiceSellerSnapshot;
  billing: AddressSnapshotDTO;
  shipping: AddressSnapshotDTO;
  items: InvoiceItemSnapshot[];
  totals: InvoiceTotalsSnapshot;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatAsciiInr(paise: number): string {
  const rupees = (paise / 100).toFixed(2);
  return `INR ${rupees}`;
}

function formatHtmlInr(paise: number): string {
  return `&#8377;${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function toAsciiSafe(text: string): string {
  return text
    .replaceAll("₹", "INR ")
    .replaceAll("—", "-")
    .replaceAll("–", "-")
    .replaceAll("·", "|")
    .replaceAll(/[^\x20-\x7E]/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

export function parseInvoiceRecord(row: Invoice): ParsedInvoiceDocument {
  return {
    id: row.id,
    orderId: row.orderId,
    invoiceNumber: row.invoiceNumber,
    isTestPreview: row.isTestPreview,
    issuedAt: row.issuedAt,
    seller: row.sellerSnapshot as unknown as InvoiceSellerSnapshot,
    billing: row.billingSnapshot as unknown as AddressSnapshotDTO,
    shipping: row.shippingSnapshot as unknown as AddressSnapshotDTO,
    items: row.itemsSnapshot as unknown as InvoiceItemSnapshot[],
    totals: row.totalsSnapshot as unknown as InvoiceTotalsSnapshot,
  };
}

/**
 * Renders clean, escaped printable HTML invoice from immutable invoice snapshots.
 * Never reads live product prices or mutable customer addresses.
 */
export function renderInvoiceHtml(doc: ParsedInvoiceDocument): string {
  const dateStr = doc.issuedAt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const docTitle = doc.isTestPreview
    ? `Order Invoice Preview — ${doc.invoiceNumber}`
    : `Tax Invoice — ${doc.invoiceNumber}`;

  const previewBanner = doc.isTestPreview
    ? `<div style="background:#FFF4D6;border:1px solid #C6A15B;color:#5A3E0A;padding:12px 16px;border-radius:8px;margin-bottom:20px;font-size:13px;">
        <strong>LOCAL TEST PREVIEW — NOT A STATUTORY GST TAX INVOICE:</strong>
        Client-verified legal entity GSTIN, HSN codes, and GST policy rules are pending verification.
      </div>`
    : "";

  const itemRows = doc.items
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #E5DFD2;">${idx + 1}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5DFD2;">
          <strong>${escapeHtml(item.productTitle)}</strong><br />
          <span style="font-size:12px;color:#525951;">${escapeHtml(item.packLabel)} | SKU: ${escapeHtml(item.sku)}</span>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5DFD2;">${escapeHtml(item.hsnCode || "N/A")}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5DFD2;text-align:right;">${item.quantity}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5DFD2;text-align:right;">${formatHtmlInr(item.unitPricePaise)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5DFD2;text-align:right;">${formatHtmlInr(item.discountPaise)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5DFD2;text-align:right;">${(item.gstRateBps / 100).toFixed(2)}%</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5DFD2;text-align:right;">${formatHtmlInr(item.taxPaise)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5DFD2;text-align:right;"><strong>${formatHtmlInr(item.lineTotalPaise)}</strong></td>
      </tr>`,
    )
    .join("");

  const renderAddr = (addr: AddressSnapshotDTO) => `
    <div><strong>${escapeHtml(addr.recipientName)}</strong></div>
    <div>${escapeHtml(addr.line1)}</div>
    ${addr.line2 ? `<div>${escapeHtml(addr.line2)}</div>` : ""}
    ${addr.landmark ? `<div>Landmark: ${escapeHtml(addr.landmark)}</div>` : ""}
    <div>${escapeHtml(addr.city)}, ${escapeHtml(addr.state)} - ${escapeHtml(addr.postalCode)}</div>
    <div>${escapeHtml(addr.country)} | Phone: ${escapeHtml(addr.phone)}</div>
  `;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(docTitle)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #202820; background: #FAF7EF; margin: 0; padding: 24px; }
    .sheet { max-width: 900px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2D9C5; border-radius: 12px; padding: 32px; }
    .header { display: flex; justify-content: space-between; gap: 20px; border-bottom: 2px solid #12372A; padding-bottom: 18px; margin-bottom: 20px; flex-wrap: wrap; }
    .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 20px; margin-bottom: 24px; }
    .box { background: #FAF7EF; border: 1px solid #E5DFD2; border-radius: 8px; padding: 14px; font-size: 13px; line-height: 1.55; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: #12372A; color: #FAF7EF; text-align: left; padding: 10px 8px; font-weight: 600; }
    .totals { max-width: 340px; margin-left: auto; margin-top: 20px; }
    .totals td { padding: 6px 4px; border-bottom: 1px solid #EFEAE0; }
    @media print { body { background: #FFFFFF; padding: 0; } .sheet { border: none; padding: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    ${previewBanner}
    <div class="header">
      <div>
        <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#426B45;font-weight:700;">${escapeHtml(doc.seller.storeName)}</div>
        <h1 style="margin:4px 0;font-size:22px;color:#12372A;">${doc.isTestPreview ? "Order Summary / Invoice Preview" : "Tax Invoice"}</h1>
        <div style="font-size:13px;color:#525951;">${escapeHtml(doc.seller.legalEntityName)}</div>
        <div style="font-size:12px;color:#525951;">${escapeHtml(doc.seller.contactAddress)}</div>
        <div style="font-size:12px;color:#525951;">State: ${escapeHtml(doc.seller.sellerState)} | GSTIN: ${escapeHtml(doc.seller.gstin || "Pending Verification")}</div>
      </div>
      <div style="text-align:right;font-size:13px;line-height:1.6;">
        <div><strong>Invoice No:</strong> ${escapeHtml(doc.invoiceNumber)}</div>
        <div><strong>Order No:</strong> ${escapeHtml(doc.totals.orderNumber)}</div>
        <div><strong>Issued Date:</strong> ${escapeHtml(dateStr)}</div>
        <div><strong>Payment Method:</strong> ${escapeHtml(doc.totals.paymentMethod)}</div>
        <div><strong>Tax Mode:</strong> ${escapeHtml(doc.totals.taxMode)}</div>
      </div>
    </div>

    <div class="grid2">
      <div class="box">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#426B45;font-weight:700;margin-bottom:6px;">Bill To</div>
        ${renderAddr(doc.billing)}
      </div>
      <div class="box">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#426B45;font-weight:700;margin-bottom:6px;">Ship To</div>
        ${renderAddr(doc.shipping)}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Item</th>
          <th>HSN</th>
          <th style="text-align:right;">Qty</th>
          <th style="text-align:right;">Unit Price</th>
          <th style="text-align:right;">Discount</th>
          <th style="text-align:right;">GST %</th>
          <th style="text-align:right;">Tax</th>
          <th style="text-align:right;">Total</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>

    <table class="totals">
      <tbody>
        <tr><td>Subtotal</td><td style="text-align:right;">${formatHtmlInr(doc.totals.subtotalPaise)}</td></tr>
        ${doc.totals.discountPaise > 0 ? `<tr><td>Coupon Discount${doc.totals.couponCode ? ` (${escapeHtml(doc.totals.couponCode)})` : ""}</td><td style="text-align:right;color:#12372A;">-${formatHtmlInr(doc.totals.discountPaise)}</td></tr>` : ""}
        <tr><td>Taxable Value</td><td style="text-align:right;">${formatHtmlInr(doc.totals.taxablePaise)}</td></tr>
        ${doc.totals.cgstPaise > 0 ? `<tr><td>CGST</td><td style="text-align:right;">${formatHtmlInr(doc.totals.cgstPaise)}</td></tr>` : ""}
        ${doc.totals.sgstPaise > 0 ? `<tr><td>SGST</td><td style="text-align:right;">${formatHtmlInr(doc.totals.sgstPaise)}</td></tr>` : ""}
        ${doc.totals.igstPaise > 0 ? `<tr><td>IGST</td><td style="text-align:right;">${formatHtmlInr(doc.totals.igstPaise)}</td></tr>` : ""}
        ${doc.totals.taxPaise === 0 ? `<tr><td>Tax</td><td style="text-align:right;">${formatHtmlInr(0)}</td></tr>` : ""}
        <tr><td>Shipping</td><td style="text-align:right;">${doc.totals.shippingPaise === 0 ? "Free" : formatHtmlInr(doc.totals.shippingPaise)}</td></tr>
        ${doc.totals.codFeePaise > 0 ? `<tr><td>COD Handling Fee</td><td style="text-align:right;">${formatHtmlInr(doc.totals.codFeePaise)}</td></tr>` : ""}
        <tr style="font-size:16px;font-weight:700;color:#12372A;"><td>Grand Total</td><td style="text-align:right;">${formatHtmlInr(doc.totals.totalPaise)}</td></tr>
      </tbody>
    </table>

    <p style="margin-top:28px;font-size:12px;color:#525951;">
      This is a system-generated document from ${escapeHtml(doc.seller.storeName)} (${escapeHtml(doc.seller.contactEmail)} | ${escapeHtml(doc.seller.contactPhone)}).
    </p>
  </div>
</body>
</html>`;
}

/**
 * Pure JavaScript server-side PDF generator using `pdf-lib@1.17.1`.
 * Produces deterministic, readable, printable A4 PDFs with clear test-preview
 * disclaimer when legal/GST config is not yet verified.
 */
export async function renderInvoicePdfBuffer(
  doc: ParsedInvoiceDocument,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(
    doc.isTestPreview
      ? `Invoice Preview ${doc.invoiceNumber}`
      : `Tax Invoice ${doc.invoiceNumber}`,
  );
  pdf.setAuthor(toAsciiSafe(doc.seller.storeName));
  pdf.setCreator("SASA Ayurveda Commerce Platform");

  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const PAGE_WIDTH = 595.28; // A4
  const PAGE_HEIGHT = 841.89;
  const MARGIN = 42;
  const forest = rgb(0.071, 0.216, 0.165); // #12372A
  const ink = rgb(0.125, 0.157, 0.125);
  const muted = rgb(0.35, 0.38, 0.35);
  const border = rgb(0.84, 0.81, 0.75);
  const warnBg = rgb(1, 0.96, 0.84);
  const warnText = rgb(0.45, 0.3, 0.04);

  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN + 20) {
      page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
    }
  };

  const drawTextRight = (
    text: string,
    rightX: number,
    posY: number,
    size: number,
    bold = false,
    color = ink,
  ) => {
    const f = bold ? fontBold : fontRegular;
    const safe = toAsciiSafe(text);
    const w = f.widthOfTextAtSize(safe, size);
    page.drawText(safe, { x: rightX - w, y: posY, size, font: f, color });
  };

  // Optional test preview banner
  if (doc.isTestPreview) {
    page.drawRectangle({
      x: MARGIN,
      y: y - 30,
      width: PAGE_WIDTH - MARGIN * 2,
      height: 30,
      color: warnBg,
      borderColor: rgb(0.77, 0.63, 0.36),
      borderWidth: 1,
    });
    page.drawText(
      "LOCAL TEST PREVIEW - NOT A STATUTORY GST TAX INVOICE (VERIFY GSTIN & TAX RULES)",
      {
        x: MARGIN + 10,
        y: y - 19,
        size: 8.5,
        font: fontBold,
        color: warnText,
      },
    );
    y -= 44;
  }

  // Header
  page.drawText(toAsciiSafe(doc.seller.storeName).toUpperCase(), {
    x: MARGIN,
    y,
    size: 10,
    font: fontBold,
    color: forest,
  });
  drawTextRight(
    doc.isTestPreview ? "ORDER INVOICE PREVIEW" : "TAX INVOICE",
    PAGE_WIDTH - MARGIN,
    y,
    14,
    true,
    forest,
  );
  y -= 16;

  const dateStr = doc.issuedAt.toISOString().slice(0, 10);
  page.drawText(toAsciiSafe(doc.seller.legalEntityName).slice(0, 62), {
    x: MARGIN,
    y,
    size: 9,
    font: fontBold,
    color: ink,
  });
  drawTextRight(`Invoice No: ${doc.invoiceNumber}`, PAGE_WIDTH - MARGIN, y, 9, true);
  y -= 13;

  page.drawText(toAsciiSafe(doc.seller.contactAddress).slice(0, 68), {
    x: MARGIN,
    y,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });
  drawTextRight(`Order No: ${doc.totals.orderNumber}`, PAGE_WIDTH - MARGIN, y, 8.5);
  y -= 12;

  page.drawText(
    `State: ${toAsciiSafe(doc.seller.sellerState)} | GSTIN: ${toAsciiSafe(doc.seller.gstin || "Pending Verification")}`,
    {
      x: MARGIN,
      y,
      size: 8.5,
      font: fontRegular,
      color: muted,
    },
  );
  drawTextRight(
    `Date: ${dateStr} | Method: ${doc.totals.paymentMethod}`,
    PAGE_WIDTH - MARGIN,
    y,
    8.5,
  );
  y -= 16;

  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 1.5,
    color: forest,
  });
  y -= 18;

  // Billing & Shipping Columns
  const colMid = PAGE_WIDTH / 2 + 10;
  page.drawText("BILL TO", { x: MARGIN, y, size: 8.5, font: fontBold, color: forest });
  page.drawText("SHIP TO", { x: colMid, y, size: 8.5, font: fontBold, color: forest });
  y -= 13;

  const billLines = [
    doc.billing.recipientName,
    doc.billing.line1,
    doc.billing.line2 ?? "",
    `${doc.billing.city}, ${doc.billing.state} - ${doc.billing.postalCode}`,
    `${doc.billing.country} | Ph: ${doc.billing.phone}`,
  ].filter(Boolean);

  const shipLines = [
    doc.shipping.recipientName,
    doc.shipping.line1,
    doc.shipping.line2 ?? "",
    `${doc.shipping.city}, ${doc.shipping.state} - ${doc.shipping.postalCode}`,
    `${doc.shipping.country} | Ph: ${doc.shipping.phone}`,
  ].filter(Boolean);

  const maxAddrLines = Math.max(billLines.length, shipLines.length);
  for (let i = 0; i < maxAddrLines; i++) {
    const bLine = billLines[i];
    if (bLine) {
      page.drawText(toAsciiSafe(bLine).slice(0, 44), {
        x: MARGIN,
        y,
        size: 8.5,
        font: i === 0 ? fontBold : fontRegular,
        color: ink,
      });
    }
    const sLine = shipLines[i];
    if (sLine) {
      page.drawText(toAsciiSafe(sLine).slice(0, 44), {
        x: colMid,
        y,
        size: 8.5,
        font: i === 0 ? fontBold : fontRegular,
        color: ink,
      });
    }
    y -= 12;
  }

  y -= 10;

  // Table header
  const drawTableHeader = () => {
    page.drawRectangle({
      x: MARGIN,
      y: y - 18,
      width: PAGE_WIDTH - MARGIN * 2,
      height: 18,
      color: forest,
    });
    const white = rgb(0.98, 0.97, 0.94);
    page.drawText("Item / Pack / SKU", { x: MARGIN + 6, y: y - 13, size: 8, font: fontBold, color: white });
    page.drawText("HSN", { x: MARGIN + 225, y: y - 13, size: 8, font: fontBold, color: white });
    drawTextRight("Qty", MARGIN + 290, y - 13, 8, true, white);
    drawTextRight("Rate", MARGIN + 355, y - 13, 8, true, white);
    drawTextRight("Tax", MARGIN + 425, y - 13, 8, true, white);
    drawTextRight("Total", PAGE_WIDTH - MARGIN - 6, y - 13, 8, true, white);
    y -= 26;
  };

  drawTableHeader();

  for (const item of doc.items) {
    if (y < MARGIN + 90) {
      page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
      drawTableHeader();
    }

    const title = toAsciiSafe(item.productTitle).slice(0, 40);
    const subtitle = toAsciiSafe(`${item.packLabel} | ${item.sku}`).slice(0, 44);
    page.drawText(title, { x: MARGIN + 6, y, size: 8.5, font: fontBold, color: ink });
    page.drawText(toAsciiSafe(item.hsnCode || "N/A").slice(0, 10), {
      x: MARGIN + 225,
      y,
      size: 8,
      font: fontRegular,
      color: muted,
    });
    drawTextRight(String(item.quantity), MARGIN + 290, y, 8.5);
    drawTextRight(formatAsciiInr(item.unitPricePaise), MARGIN + 355, y, 8);
    drawTextRight(formatAsciiInr(item.taxPaise), MARGIN + 425, y, 8);
    drawTextRight(formatAsciiInr(item.lineTotalPaise), PAGE_WIDTH - MARGIN - 6, y, 8.5, true);
    y -= 11;

    page.drawText(subtitle, { x: MARGIN + 6, y, size: 7.5, font: fontRegular, color: muted });
    if (item.discountPaise > 0) {
      drawTextRight(
        `Disc: -${formatAsciiInr(item.discountPaise)}`,
        PAGE_WIDTH - MARGIN - 6,
        y,
        7.5,
        false,
        forest,
      );
    }
    y -= 8;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 0.5,
      color: border,
    });
    y -= 12;
  }

  // Totals Block
  ensureSpace(150);
  y -= 6;
  const labelX = PAGE_WIDTH - MARGIN - 190;
  const rightX = PAGE_WIDTH - MARGIN - 6;

  const drawTotalRow = (label: string, value: string, bold = false) => {
    page.drawText(toAsciiSafe(label), {
      x: labelX,
      y,
      size: bold ? 10 : 8.5,
      font: bold ? fontBold : fontRegular,
      color: bold ? forest : ink,
    });
    drawTextRight(value, rightX, y, bold ? 10 : 8.5, bold, bold ? forest : ink);
    y -= bold ? 16 : 13;
  };

  drawTotalRow("Subtotal", formatAsciiInr(doc.totals.subtotalPaise));
  if (doc.totals.discountPaise > 0) {
    drawTotalRow(
      doc.totals.couponCode ? `Discount (${doc.totals.couponCode})` : "Discount",
      `-${formatAsciiInr(doc.totals.discountPaise)}`,
    );
  }
  drawTotalRow("Taxable Value", formatAsciiInr(doc.totals.taxablePaise));
  if (doc.totals.cgstPaise > 0) {
    drawTotalRow("CGST", formatAsciiInr(doc.totals.cgstPaise));
  }
  if (doc.totals.sgstPaise > 0) {
    drawTotalRow("SGST", formatAsciiInr(doc.totals.sgstPaise));
  }
  if (doc.totals.igstPaise > 0) {
    drawTotalRow("IGST", formatAsciiInr(doc.totals.igstPaise));
  }
  if (doc.totals.taxPaise === 0) {
    drawTotalRow("Tax (GST)", formatAsciiInr(0));
  }
  drawTotalRow(
    "Shipping",
    doc.totals.shippingPaise === 0 ? "Free" : formatAsciiInr(doc.totals.shippingPaise),
  );
  if (doc.totals.codFeePaise > 0) {
    drawTotalRow("COD Fee", formatAsciiInr(doc.totals.codFeePaise));
  }

  page.drawLine({
    start: { x: labelX, y: y + 4 },
    end: { x: PAGE_WIDTH - MARGIN, y: y + 4 },
    thickness: 1,
    color: forest,
  });
  y -= 6;
  drawTotalRow("Grand Total", formatAsciiInr(doc.totals.totalPaise), true);

  // Footer
  y = Math.max(y - 16, MARGIN + 10);
  page.drawText(
    toAsciiSafe(
      `System-generated invoice from ${doc.seller.storeName} (${doc.seller.contactEmail} | ${doc.seller.contactPhone}). Tax Mode: ${doc.totals.taxMode}.`,
    ).slice(0, 105),
    { x: MARGIN, y, size: 7.5, font: fontRegular, color: muted },
  );

  return pdf.save();
}

export class InvoiceService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  /**
   * Concurrency-safe invoice issuance: guarantees at most ONE unique immutable
   * invoice per order even under simultaneous requests (`UNIQUE order_id`).
   */
  async ensureInvoiceForOrder(
    orderId: string,
    txClient?: Prisma.TransactionClient,
  ): Promise<ParsedInvoiceDocument> {
    const client = txClient ?? this.db;
    const existing = await client.invoice.findUnique({ where: { orderId } });
    if (existing) {
      return parseInvoiceRecord(existing);
    }

    const order = await client.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) {
      throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
    }

    const settingsRow = await client.storeSetting.findUnique({ where: { id: 1 } });
    const rules = rowToCommerceRulesDTO(settingsRow);
    const isTestPreview = !rules.commerceRulesVerified || !rules.gstin;

    const seqRows = await client.$queryRaw<Array<{ nextval: bigint }>>`
      SELECT nextval('invoice_number_seq') AS nextval
    `;
    const seqNum = Number(seqRows[0]?.nextval ?? Date.now());
    const now = new Date();
    const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const prefix = (rules.invoicePrefix || "SASA-INV").replace(/[^A-Z0-9-]/g, "");
    const invoiceNumber = `${prefix}-${ym}-${String(seqNum).padStart(5, "0")}`;

    const sellerSnapshot: InvoiceSellerSnapshot = {
      storeName: rules.storeName,
      legalEntityName: rules.legalEntityName,
      contactAddress: rules.contactAddress,
      contactPhone: rules.contactPhone,
      contactEmail: rules.contactEmail,
      sellerState: rules.sellerState,
      gstin: rules.gstin,
      commerceRulesVerified: rules.commerceRulesVerified,
    };

    const itemsSnapshot: InvoiceItemSnapshot[] = order.items.map((item) => ({
      sku: item.skuSnapshot,
      productTitle: item.productTitleSnapshot,
      packLabel: item.packLabelSnapshot,
      hsnCode: item.hsnCodeSnapshot,
      gstRateBps: item.gstRateBpsSnapshot,
      unitPricePaise: item.unitPricePaise,
      quantity: item.quantity,
      lineSubtotalPaise: item.lineSubtotalPaise,
      discountPaise: item.discountPaise,
      taxablePaise: item.taxablePaise,
      taxPaise: item.taxPaise,
      cgstPaise: item.cgstPaise,
      sgstPaise: item.sgstPaise,
      igstPaise: item.igstPaise,
      lineTotalPaise: item.lineTotalPaise,
    }));

    const totalsSnapshot: InvoiceTotalsSnapshot = {
      orderNumber: order.orderNumber,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      taxMode: order.taxMode,
      currency: order.currency,
      subtotalPaise: order.subtotalPaise,
      discountPaise: order.discountPaise,
      shippingPaise: order.shippingPaise,
      codFeePaise: order.codFeePaise,
      taxablePaise: order.taxablePaise,
      taxPaise: order.taxPaise,
      cgstPaise: order.cgstPaise,
      sgstPaise: order.sgstPaise,
      igstPaise: order.igstPaise,
      totalPaise: order.totalPaise,
      couponCode: order.couponCodeSnapshot,
    };

    try {
      const created = await client.invoice.create({
        data: {
          orderId: order.id,
          invoiceNumber,
          isTestPreview,
          sellerSnapshot: sellerSnapshot as unknown as Prisma.InputJsonValue,
          billingSnapshot: order.billingAddressSnapshot as Prisma.InputJsonValue,
          shippingSnapshot: order.shippingAddressSnapshot as Prisma.InputJsonValue,
          itemsSnapshot: itemsSnapshot as unknown as Prisma.InputJsonValue,
          totalsSnapshot: totalsSnapshot as unknown as Prisma.InputJsonValue,
          issuedAt: now,
        },
      });
      return parseInvoiceRecord(created);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        // Concurrent request created the invoice first — return the canonical persisted record
        const canonical = await client.invoice.findUnique({ where: { orderId } });
        if (canonical) {
          return parseInvoiceRecord(canonical);
        }
      }
      throw err;
    }
  }

  /**
   * Fetches (or safely issues for eligible confirmed/paid orders) an invoice
   * with strict ownership enforcement (only order owner or ADMIN).
   */
  async getAuthorizedInvoiceByOrderId(input: {
    orderId: string;
    requestingUserId: string;
    isAdmin: boolean;
  }): Promise<ParsedInvoiceDocument> {
    const order = await this.db.order.findUnique({
      where: { id: input.orderId },
      select: {
        id: true,
        userId: true,
        paymentMethod: true,
        paymentStatus: true,
        fulfilmentStatus: true,
      },
    });
    if (!order) {
      throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
    }
    if (!input.isAdmin && order.userId !== input.requestingUserId) {
      throw new DomainError(
        403,
        "FORBIDDEN",
        "You do not have permission to access this invoice.",
      );
    }

    const existing = await this.db.invoice.findUnique({
      where: { orderId: order.id },
    });
    if (existing) {
      return parseInvoiceRecord(existing);
    }

    const eligibleForInvoice =
      order.paymentMethod === "COD" ||
      order.paymentStatus === "CAPTURED" ||
      order.paymentStatus === "PARTIALLY_REFUNDED" ||
      order.paymentStatus === "REFUNDED";

    if (!eligibleForInvoice) {
      throw new DomainError(
        409,
        "INVOICE_UNAVAILABLE_UNPAID",
        "Invoice is generated once online payment is confirmed.",
      );
    }

    return this.ensureInvoiceForOrder(order.id);
  }

  async getAuthorizedInvoiceByOrderNumber(input: {
    orderNumber: string;
    requestingUserId: string;
    isAdmin: boolean;
  }): Promise<ParsedInvoiceDocument> {
    const order = await this.db.order.findUnique({
      where: { orderNumber: input.orderNumber },
      select: { id: true },
    });
    if (!order) {
      throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
    }
    return this.getAuthorizedInvoiceByOrderId({
      orderId: order.id,
      requestingUserId: input.requestingUserId,
      isAdmin: input.isAdmin,
    });
  }
}

export const defaultInvoiceService = new InvoiceService();
