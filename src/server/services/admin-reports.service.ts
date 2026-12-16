import "server-only";
import type {
  OrderFulfilmentStatus,
  OrderPaymentStatus,
  PaymentMethod,
  Prisma,
  PrismaClient,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import type { AuthenticatedSession } from "@/types/auth";
import type { SalesReportDTO } from "@/types/commerce";

const MAX_EXPORT_ROWS = 5000;

/**
 * Neutralizes spreadsheet formula injection (OWASP CSV injection defense)
 * and applies strict RFC-4180 quoting.
 */
export function sanitizeCsvCell(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return '""';
  let str = String(raw).replaceAll("\r\n", " ").replaceAll("\n", " ");
  // Check leading characters (including after leading whitespace/tabs)
  const trimmedLeading = str.replace(/^[ \t\r]+/, "");
  if (
    /^[=+\-@\t\r]/.test(str) ||
    (trimmedLeading.length > 0 && /^[=+\-@]/.test(trimmedLeading))
  ) {
    str = `'${str}`;
  }
  const escaped = str.replaceAll('"', '""');
  return `"${escaped}"`;
}

export function buildCsvDocument(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>,
): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(",");
  const bodyLines = rows.map((row) =>
    row.map((cell) => sanitizeCsvCell(cell)).join(","),
  );
  return `\uFEFF${[headerLine, ...bodyLines].join("\r\n")}\r\n`;
}

export class AdminReportsService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  /**
   * Computes real database-driven sales & payment reconciliation metrics.
   * Strictly separates:
   * - Gross order value (placed orders excluding cancelled/failed)
   * - Captured online revenue (actual CAPTURED/PARTIALLY_REFUNDED/REFUNDED Razorpay orders)
   * - Collected COD revenue (ONLY COD orders explicitly marked CAPTURED)
   * - Pending COD receivable (AWAITING_COD non-cancelled orders — NOT counted as collected!)
   * - Completed refunds (ONLY COMPLETED refunds — NEVER REQUESTED/PROCESSING)
   * - Net collected revenue = capturedOnlinePaise + collectedCodPaise - completedRefundsPaise
   */
  async getSalesReport(query?: {
    from?: Date | null;
    to?: Date | null;
    fulfilmentStatus?: OrderFulfilmentStatus;
    paymentStatus?: OrderPaymentStatus;
  }): Promise<SalesReportDTO> {
    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const from = query?.from ?? defaultFrom;
    const to = query?.to ?? now;

    const settings = await this.db.storeSetting.findUnique({
      where: { id: 1 },
      select: { displayTimezone: true, defaultLowStockThreshold: true },
    });
    const timezone = settings?.displayTimezone ?? "Asia/Kolkata";
    const defaultThreshold = settings?.defaultLowStockThreshold ?? 5;

    const orderWhere: Prisma.OrderWhereInput = {
      placedAt: { gte: from, lte: to },
      ...(query?.fulfilmentStatus
        ? { fulfilmentStatus: query.fulfilmentStatus }
        : {}),
      ...(query?.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
    };

    const [
      statusGroups,
      paymentGroups,
      needsReviewOrders,
      completedRefundAgg,
      topProductRows,
      stockRows,
    ] = await Promise.all([
      this.db.order.groupBy({
        by: ["fulfilmentStatus"],
        where: orderWhere,
        _count: { _all: true },
        _sum: { totalPaise: true },
      }),
      this.db.order.groupBy({
        by: ["paymentMethod", "paymentStatus", "fulfilmentStatus"],
        where: orderWhere,
        _count: { _all: true },
        _sum: { totalPaise: true },
      }),
      this.db.order.count({
        where: {
          ...orderWhere,
          reconciliationStatus: { not: "NORMAL" },
        },
      }),
      this.db.refund.aggregate({
        where: {
          status: "COMPLETED",
          order: orderWhere,
        },
        _sum: { amountPaise: true },
      }),
      this.db.$queryRaw<
        Array<{
          product_id: string;
          product_title: string;
          units_sold: bigint;
          gross_revenue_paise: bigint;
        }>
      >`
        SELECT
          oi.product_id,
          MAX(oi.product_title_snapshot) AS product_title,
          COALESCE(SUM(oi.quantity), 0)::bigint AS units_sold,
          COALESCE(SUM(oi.line_total_paise), 0)::bigint AS gross_revenue_paise
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.placed_at >= ${from}
          AND o.placed_at <= ${to}
          AND o.fulfilment_status NOT IN ('CANCELLED', 'RETURNED')
          AND (
            o.payment_status IN ('CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED')
            OR (o.payment_method = 'COD' AND o.payment_status = 'AWAITING_COD')
          )
        GROUP BY oi.product_id
        ORDER BY units_sold DESC, gross_revenue_paise DESC
        LIMIT 10
      `,
      this.db.$queryRaw<
        Array<{
          low_stock: bigint;
          out_of_stock: bigint;
        }>
      >`
        SELECT
          COUNT(*) FILTER (
            WHERE (pv.stock_on_hand - pv.stock_reserved) > 0
              AND (pv.stock_on_hand - pv.stock_reserved) <= COALESCE(pv.low_stock_threshold, ${defaultThreshold})
          )::bigint AS low_stock,
          COUNT(*) FILTER (
            WHERE (pv.stock_on_hand - pv.stock_reserved) <= 0
          )::bigint AS out_of_stock
        FROM product_variants pv
        INNER JOIN products p ON p.id = pv.product_id
        WHERE pv.is_active = true
          AND pv.deleted_at IS NULL
          AND p.deleted_at IS NULL
          AND p.status <> 'ARCHIVED'
      `,
    ]);

    let totalOrders = 0;
    let confirmedOrders = 0;
    let pendingPaymentOrders = 0;
    let deliveredOrders = 0;
    let cancelledOrders = 0;
    let returnedOrders = 0;
    let grossOrderValuePaise = 0;

    const statusBreakdown = statusGroups.map((g) => {
      const count = g._count._all;
      const sum = g._sum.totalPaise ?? 0;
      totalOrders += count;
      if (g.fulfilmentStatus === "DELIVERED") deliveredOrders += count;
      if (g.fulfilmentStatus === "CANCELLED") cancelledOrders += count;
      if (g.fulfilmentStatus === "RETURNED") returnedOrders += count;
      if (
        g.fulfilmentStatus === "CONFIRMED" ||
        g.fulfilmentStatus === "PACKED" ||
        g.fulfilmentStatus === "SHIPPED" ||
        g.fulfilmentStatus === "OUT_FOR_DELIVERY" ||
        g.fulfilmentStatus === "DELIVERED"
      ) {
        confirmedOrders += count;
        grossOrderValuePaise += sum;
      }
      return {
        fulfilmentStatus: g.fulfilmentStatus,
        orderCount: count,
        grossPaise: sum,
      };
    });

    let capturedOnlinePaise = 0;
    let collectedCodPaise = 0;
    let pendingCodPaise = 0;

    const paymentRollup = new Map<
      string,
      {
        paymentMethod: PaymentMethod;
        paymentStatus: OrderPaymentStatus;
        orderCount: number;
        grossPaise: number;
      }
    >();

    for (const row of paymentGroups) {
      const count = row._count._all;
      const sum = row._sum.totalPaise ?? 0;

      if (
        row.paymentMethod === "RAZORPAY" &&
        (row.paymentStatus === "PENDING" || row.paymentStatus === "FAILED") &&
        row.fulfilmentStatus === "PLACED"
      ) {
        pendingPaymentOrders += count;
      }

      if (
        row.paymentMethod === "RAZORPAY" &&
        (row.paymentStatus === "CAPTURED" ||
          row.paymentStatus === "PARTIALLY_REFUNDED" ||
          row.paymentStatus === "REFUNDED")
      ) {
        capturedOnlinePaise += sum;
      }

      if (
        row.paymentMethod === "COD" &&
        (row.paymentStatus === "CAPTURED" ||
          row.paymentStatus === "PARTIALLY_REFUNDED" ||
          row.paymentStatus === "REFUNDED")
      ) {
        collectedCodPaise += sum;
      }

      if (
        row.paymentMethod === "COD" &&
        row.paymentStatus === "AWAITING_COD" &&
        row.fulfilmentStatus !== "CANCELLED" &&
        row.fulfilmentStatus !== "RETURNED"
      ) {
        pendingCodPaise += sum;
      }

      const key = `${row.paymentMethod}:${row.paymentStatus}`;
      const existing = paymentRollup.get(key);
      if (existing) {
        existing.orderCount += count;
        existing.grossPaise += sum;
      } else {
        paymentRollup.set(key, {
          paymentMethod: row.paymentMethod,
          paymentStatus: row.paymentStatus,
          orderCount: count,
          grossPaise: sum,
        });
      }
    }

    const completedRefundsPaise = completedRefundAgg._sum.amountPaise ?? 0;
    const netCollectedRevenuePaise =
      capturedOnlinePaise + collectedCodPaise - completedRefundsPaise;

    return {
      range: {
        from: from.toISOString(),
        to: to.toISOString(),
        timezone,
      },
      kpis: {
        totalOrders,
        confirmedOrders,
        pendingPaymentOrders,
        deliveredOrders,
        cancelledOrders,
        returnedOrders,
        needsReviewOrders,
        grossOrderValuePaise,
        capturedOnlinePaise,
        collectedCodPaise,
        pendingCodPaise,
        completedRefundsPaise,
        netCollectedRevenuePaise,
      },
      statusBreakdown,
      paymentBreakdown: Array.from(paymentRollup.values()),
      topProducts: topProductRows.map((r) => ({
        productId: r.product_id,
        productTitle: r.product_title,
        unitsSold: Number(r.units_sold),
        grossRevenuePaise: Number(r.gross_revenue_paise),
      })),
      lowStockCount: Number(stockRows[0]?.low_stock ?? 0),
      outOfStockCount: Number(stockRows[0]?.out_of_stock ?? 0),
    };
  }

  async exportOrdersCsv(
    admin: AuthenticatedSession,
    filters?: {
      from?: Date | null;
      to?: Date | null;
      fulfilmentStatus?: OrderFulfilmentStatus;
      paymentStatus?: OrderPaymentStatus;
    },
  ): Promise<{ filename: string; csv: string; rowCount: number }> {
    const where: Prisma.OrderWhereInput = {};
    if (filters?.from || filters?.to) {
      where.placedAt = {
        ...(filters.from ? { gte: filters.from } : {}),
        ...(filters.to ? { lte: filters.to } : {}),
      };
    }
    if (filters?.fulfilmentStatus) where.fulfilmentStatus = filters.fulfilmentStatus;
    if (filters?.paymentStatus) where.paymentStatus = filters.paymentStatus;

    const orders = await this.db.order.findMany({
      where,
      orderBy: { placedAt: "desc" },
      take: MAX_EXPORT_ROWS,
      include: {
        user: { select: { name: true, email: true } },
        items: { select: { quantity: true } },
      },
    });

    const headers = [
      "Order Number",
      "Placed At (UTC)",
      "Customer Name",
      "Customer Email",
      "Payment Method",
      "Payment Status",
      "Fulfilment Status",
      "Reconciliation Status",
      "Item Count",
      "Subtotal (INR)",
      "Discount (INR)",
      "Shipping (INR)",
      "COD Fee (INR)",
      "Tax (INR)",
      "Total (INR)",
      "Coupon",
      "Courier",
      "Tracking Number",
    ];

    const rows = orders.map((o) => [
      o.orderNumber,
      o.placedAt.toISOString(),
      o.user.name,
      o.user.email,
      o.paymentMethod,
      o.paymentStatus,
      o.fulfilmentStatus,
      o.reconciliationStatus,
      o.items.reduce((sum, i) => sum + i.quantity, 0),
      (o.subtotalPaise / 100).toFixed(2),
      (o.discountPaise / 100).toFixed(2),
      (o.shippingPaise / 100).toFixed(2),
      (o.codFeePaise / 100).toFixed(2),
      (o.taxPaise / 100).toFixed(2),
      (o.totalPaise / 100).toFixed(2),
      o.couponCodeSnapshot ?? "",
      o.courierName ?? "",
      o.trackingNumber ?? "",
    ]);

    await recordAuditLog(this.db, {
      actorUserId: admin.user.id,
      actorRole: admin.user.role,
      action: "EXPORT_ORDERS_CSV",
      entityType: "Order",
      entityId: "batch",
      metadata: {
        rowCount: rows.length,
        from: filters?.from?.toISOString() ?? null,
        to: filters?.to?.toISOString() ?? null,
      },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return {
      filename: `sasa-orders-${stamp}.csv`,
      csv: buildCsvDocument(headers, rows),
      rowCount: rows.length,
    };
  }

  async exportCustomersCsv(
    admin: AuthenticatedSession,
  ): Promise<{ filename: string; csv: string; rowCount: number }> {
    const customers = await this.db.user.findMany({
      where: { role: "CUSTOMER" },
      orderBy: { createdAt: "desc" },
      take: MAX_EXPORT_ROWS,
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        status: true,
        createdAt: true,
        _count: { select: { orders: true, addresses: true } },
      },
    });

    const headers = [
      "Customer Name",
      "Email",
      "Mobile",
      "Account Status",
      "Registered At (UTC)",
      "Total Orders",
      "Saved Addresses",
    ];

    const rows = customers.map((c) => [
      c.name,
      c.email,
      c.mobile ?? "",
      c.status,
      c.createdAt.toISOString(),
      c._count.orders,
      c._count.addresses,
    ]);

    await recordAuditLog(this.db, {
      actorUserId: admin.user.id,
      actorRole: admin.user.role,
      action: "EXPORT_CUSTOMERS_CSV",
      entityType: "User",
      entityId: "batch",
      metadata: { rowCount: rows.length },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return {
      filename: `sasa-customers-${stamp}.csv`,
      csv: buildCsvDocument(headers, rows),
      rowCount: rows.length,
    };
  }
}

export const defaultAdminReportsService = new AdminReportsService();
