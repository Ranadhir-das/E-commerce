import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { AuditLogService, type AuditLogDTO } from "@/server/services/audit.service";

export interface LowStockVariantAlertDTO {
  variantId: string;
  productId: string;
  productTitle: string;
  sku: string;
  packLabel: string;
  stockOnHand: number;
  stockReserved: number;
  availableStock: number;
  threshold: number;
}

export interface AdminDashboardDTO {
  products: {
    total: number;
    published: number;
    draft: number;
    archived: number;
  };
  categories: {
    total: number;
    active: number;
  };
  inventory: {
    activeVariants: number;
    lowStockVariants: number;
    outOfStockVariants: number;
    defaultLowStockThreshold: number;
    lowStockAlerts: LowStockVariantAlertDTO[];
  };
  customers: {
    total: number;
    active: number;
    suspended: number;
  };
  coupons: {
    total: number;
    active: number;
  };
  enquiries: {
    total: number;
    newCount: number;
    inProgressCount: number;
    pendingCount: number;
  };
  content: {
    publishedPages: number;
    draftPolicies: number;
    publishedBlogPosts: number;
    publishedFaqs: number;
    activeBanners: number;
    verifiedTestimonials: number;
  };
  commerce: {
    totalOrders: number;
    pendingPaymentOrders: number;
    confirmedOrdersToPack: number;
    shippedOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    needsReviewOrders: number;
    openOrderRequests: number;
    pendingReviews: number;
    capturedOnlinePaise: number;
    collectedCodPaise: number;
    pendingCodPaise: number;
    completedRefundsPaise: number;
    netCollectedRevenuePaise: number;
    recentOrders: Array<{
      id: string;
      orderNumber: string;
      customerName: string;
      paymentMethod: string;
      paymentStatus: string;
      fulfilmentStatus: string;
      totalPaise: number;
      placedAt: string;
    }>;
  };
  recentActivity: AuditLogDTO[];
}

export class AdminDashboardService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  /**
   * Computes real database-backed Gate E dashboard metrics using SQL aggregates.
   * Deliberately excludes fabricated revenue/sales/order charts until Gate F commerce.
   */
  async getDashboardMetrics(now: Date = new Date()): Promise<AdminDashboardDTO> {
    const auditService = new AuditLogService(this.db);

    const [
      settings,
      productStatusGroups,
      totalCategories,
      activeCategories,
      customerStatusGroups,
      totalCoupons,
      activeCoupons,
      enquiryStatusGroups,
      publishedPages,
      draftPolicies,
      publishedBlogPosts,
      publishedFaqs,
      activeBanners,
      verifiedTestimonials,
      recentAudit,
    ] = await Promise.all([
      this.db.storeSetting.findUnique({
        where: { id: 1 },
        select: { defaultLowStockThreshold: true },
      }),
      this.db.product.groupBy({
        by: ["status"],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.db.category.count(),
      this.db.category.count({ where: { isActive: true } }),
      this.db.user.groupBy({
        by: ["status"],
        where: { role: "CUSTOMER" },
        _count: { _all: true },
      }),
      this.db.coupon.count(),
      this.db.coupon.count({
        where: {
          isActive: true,
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ expiresAt: null }, { expiresAt: { gte: now } }] },
          ],
        },
      }),
      this.db.enquiry.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      this.db.cmsPage.count({ where: { status: "PUBLISHED" } }),
      this.db.cmsPage.count({ where: { isPolicy: true, status: "DRAFT" } }),
      this.db.blogPost.count({ where: { status: "PUBLISHED" } }),
      this.db.faq.count({ where: { status: "PUBLISHED" } }),
      this.db.banner.count({
        where: {
          status: "PUBLISHED",
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
          ],
        },
      }),
      this.db.testimonial.count({
        where: {
          status: "PUBLISHED",
          isVerifiedClientApproved: true,
          consentRecorded: true,
        },
      }),
      auditService.listAuditLogs({ page: 1, limit: 8 }),
    ]);

    const defaultThreshold = settings?.defaultLowStockThreshold ?? 5;

    // Efficient aggregate SQL for variant stock counts + top low-stock alerts + Gate F commerce KPIs
    const [
      stockCountsRows,
      alertRows,
      orderFulfilmentGroups,
      orderPaymentGroups,
      needsReviewOrders,
      openOrderRequests,
      pendingReviews,
      completedRefundAgg,
      recentOrderRows,
    ] = await Promise.all([
      this.db.$queryRaw<
        Array<{
          active_variants: bigint;
          out_of_stock: bigint;
          low_stock: bigint;
        }>
      >`
        SELECT
          COUNT(*)::bigint AS active_variants,
          COUNT(*) FILTER (WHERE (pv.stock_on_hand - pv.stock_reserved) <= 0)::bigint AS out_of_stock,
          COUNT(*) FILTER (
            WHERE (pv.stock_on_hand - pv.stock_reserved) > 0
              AND (pv.stock_on_hand - pv.stock_reserved) <= COALESCE(pv.low_stock_threshold, ${defaultThreshold})
          )::bigint AS low_stock
        FROM product_variants pv
        INNER JOIN products p ON p.id = pv.product_id
        WHERE pv.is_active = true
          AND pv.deleted_at IS NULL
          AND p.deleted_at IS NULL
          AND p.status <> 'ARCHIVED'
      `,
      this.db.$queryRaw<
        Array<{
          variant_id: string;
          product_id: string;
          product_title: string;
          sku: string;
          pack_label: string;
          stock_on_hand: number;
          stock_reserved: number;
          available_stock: number;
          threshold: number;
        }>
      >`
        SELECT
          pv.id AS variant_id,
          p.id AS product_id,
          p.title AS product_title,
          pv.sku,
          pv.pack_label,
          pv.stock_on_hand,
          pv.stock_reserved,
          (pv.stock_on_hand - pv.stock_reserved)::int AS available_stock,
          COALESCE(pv.low_stock_threshold, ${defaultThreshold})::int AS threshold
        FROM product_variants pv
        INNER JOIN products p ON p.id = pv.product_id
        WHERE pv.is_active = true
          AND pv.deleted_at IS NULL
          AND p.deleted_at IS NULL
          AND p.status <> 'ARCHIVED'
          AND (pv.stock_on_hand - pv.stock_reserved) <= COALESCE(pv.low_stock_threshold, ${defaultThreshold})
        ORDER BY (pv.stock_on_hand - pv.stock_reserved) ASC, pv.sku ASC
        LIMIT 8
      `,
      this.db.order.groupBy({
        by: ["fulfilmentStatus"],
        _count: { _all: true },
      }),
      this.db.order.groupBy({
        by: ["paymentMethod", "paymentStatus", "fulfilmentStatus"],
        _count: { _all: true },
        _sum: { totalPaise: true },
      }),
      this.db.order.count({
        where: { reconciliationStatus: { not: "NORMAL" } },
      }),
      this.db.orderRequest.count({
        where: { status: { in: ["PENDING", "UNDER_REVIEW"] } },
      }),
      this.db.review.count({
        where: { status: "PENDING" },
      }),
      this.db.refund.aggregate({
        where: { status: "COMPLETED" },
        _sum: { amountPaise: true },
      }),
      this.db.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { user: { select: { name: true } } },
      }),
    ]);

    const productMap = new Map(
      productStatusGroups.map((g) => [g.status, g._count._all]),
    );
    const publishedProducts = productMap.get("PUBLISHED") ?? 0;
    const draftProducts = productMap.get("DRAFT") ?? 0;
    const archivedProducts = productMap.get("ARCHIVED") ?? 0;

    const customerMap = new Map(
      customerStatusGroups.map((g) => [g.status, g._count._all]),
    );
    const activeCustomers = customerMap.get("ACTIVE") ?? 0;
    const suspendedCustomers = customerMap.get("SUSPENDED") ?? 0;

    const enquiryMap = new Map(
      enquiryStatusGroups.map((g) => [g.status, g._count._all]),
    );
    const newEnquiries = enquiryMap.get("NEW") ?? 0;
    const inProgressEnquiries = enquiryMap.get("IN_PROGRESS") ?? 0;
    const totalEnquiries = Array.from(enquiryMap.values()).reduce(
      (sum, c) => sum + c,
      0,
    );

    const stockCounts = stockCountsRows[0];

    const orderStatusMap = new Map(
      orderFulfilmentGroups.map((g) => [g.fulfilmentStatus, g._count._all]),
    );
    const totalOrders = Array.from(orderStatusMap.values()).reduce(
      (sum, c) => sum + c,
      0,
    );
    const confirmedOrdersToPack =
      (orderStatusMap.get("CONFIRMED") ?? 0) + (orderStatusMap.get("PACKED") ?? 0);
    const shippedOrders =
      (orderStatusMap.get("SHIPPED") ?? 0) +
      (orderStatusMap.get("OUT_FOR_DELIVERY") ?? 0);
    const deliveredOrders = orderStatusMap.get("DELIVERED") ?? 0;
    const cancelledOrders = orderStatusMap.get("CANCELLED") ?? 0;

    let pendingPaymentOrders = 0;
    let capturedOnlinePaise = 0;
    let collectedCodPaise = 0;
    let pendingCodPaise = 0;

    for (const row of orderPaymentGroups) {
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
    }

    const completedRefundsPaise = completedRefundAgg._sum.amountPaise ?? 0;
    const netCollectedRevenuePaise =
      capturedOnlinePaise + collectedCodPaise - completedRefundsPaise;

    return {
      products: {
        total: publishedProducts + draftProducts + archivedProducts,
        published: publishedProducts,
        draft: draftProducts,
        archived: archivedProducts,
      },
      categories: {
        total: totalCategories,
        active: activeCategories,
      },
      inventory: {
        activeVariants: Number(stockCounts?.active_variants ?? 0),
        lowStockVariants: Number(stockCounts?.low_stock ?? 0),
        outOfStockVariants: Number(stockCounts?.out_of_stock ?? 0),
        defaultLowStockThreshold: defaultThreshold,
        lowStockAlerts: alertRows.map((r) => ({
          variantId: r.variant_id,
          productId: r.product_id,
          productTitle: r.product_title,
          sku: r.sku,
          packLabel: r.pack_label,
          stockOnHand: r.stock_on_hand,
          stockReserved: r.stock_reserved,
          availableStock: r.available_stock,
          threshold: r.threshold,
        })),
      },
      customers: {
        total: activeCustomers + suspendedCustomers,
        active: activeCustomers,
        suspended: suspendedCustomers,
      },
      coupons: {
        total: totalCoupons,
        active: activeCoupons,
      },
      enquiries: {
        total: totalEnquiries,
        newCount: newEnquiries,
        inProgressCount: inProgressEnquiries,
        pendingCount: newEnquiries + inProgressEnquiries,
      },
      content: {
        publishedPages,
        draftPolicies,
        publishedBlogPosts,
        publishedFaqs,
        activeBanners,
        verifiedTestimonials,
      },
      commerce: {
        totalOrders,
        pendingPaymentOrders,
        confirmedOrdersToPack,
        shippedOrders,
        deliveredOrders,
        cancelledOrders,
        needsReviewOrders,
        openOrderRequests,
        pendingReviews,
        capturedOnlinePaise,
        collectedCodPaise,
        pendingCodPaise,
        completedRefundsPaise,
        netCollectedRevenuePaise,
        recentOrders: recentOrderRows.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          customerName: o.user.name,
          paymentMethod: o.paymentMethod,
          paymentStatus: o.paymentStatus,
          fulfilmentStatus: o.fulfilmentStatus,
          totalPaise: o.totalPaise,
          placedAt: o.placedAt.toISOString(),
        })),
      },
      recentActivity: recentAudit.items,
    };
  }
}

export const defaultAdminDashboardService = new AdminDashboardService();
