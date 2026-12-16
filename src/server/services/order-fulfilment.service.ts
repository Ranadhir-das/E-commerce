import "server-only";
import {
  Prisma,
  type OrderFulfilmentStatus,
  type OrderPaymentStatus,
  type OrderReconciliationStatus,
  type OrderRequestStatus,
  type OrderRequestType,
  type PaymentMethod,
  type PrismaClient,
  type RefundStatus,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { DomainError } from "@/server/services/domain-errors";
import {
  defaultOrderNotificationService,
  type OrderNotificationService,
} from "@/server/services/order-notification.service";
import {
  canAdminCancelOrder,
  canCustomerCancelOrder,
  canCustomerRequestReturn,
  canRetryOnlinePayment,
  sanitizeTrackingUrl,
  validateAdminFulfilmentTransition,
} from "@/server/services/order-state";
import { rowToCommerceRulesDTO } from "@/server/services/store-settings.service";
import type { AuthenticatedSession } from "@/types/auth";
import type {
  AddressSnapshotDTO,
  OrderDetailDTO,
  OrderRequestDTO,
  OrderSummaryDTO,
  RefundDTO,
} from "@/types/commerce";

const orderDetailInclude = {
  user: { select: { id: true, name: true, email: true, mobile: true } },
  items: { orderBy: { id: "asc" as const } },
  payments: { orderBy: { attemptNumber: "desc" as const } },
  refunds: { orderBy: { createdAt: "desc" as const } },
  requests: { orderBy: { createdAt: "desc" as const } },
  statusHistory: { orderBy: { createdAt: "asc" as const } },
  stockReservations: {
    where: { status: "ACTIVE" as const },
    orderBy: { expiresAt: "asc" as const },
    take: 1,
  },
  invoice: {
    select: {
      id: true,
      invoiceNumber: true,
      isTestPreview: true,
      issuedAt: true,
    },
  },
  reviews: { select: { productId: true, userId: true } },
} satisfies Prisma.OrderInclude;

type OrderDetailRecord = Prisma.OrderGetPayload<{
  include: typeof orderDetailInclude;
}>;

function mapOrderToDetailDTO(
  order: OrderDetailRecord,
  options: {
    includeAdminNotes: boolean;
    cancellationWindowHours: number;
    returnWindowDays: number;
    now?: Date;
  },
): OrderDetailDTO {
  const now = options.now ?? new Date();
  const reviewedProductIds = new Set(
    order.reviews
      .filter((r) => r.userId === order.userId)
      .map((r) => r.productId),
  );
  const eligibleReviewProductIds =
    order.fulfilmentStatus === "DELIVERED"
      ? Array.from(
          new Set(
            order.items
              .map((i) => i.productId)
              .filter((pid) => !reviewedProductIds.has(pid)),
          ),
        )
      : [];

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    userId: order.userId,
    customerName: order.user.name,
    customerEmail: order.user.email,
    customerPhone: order.user.mobile,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    fulfilmentStatus: order.fulfilmentStatus,
    reconciliationStatus: order.reconciliationStatus,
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
    taxMode: order.taxMode,
    totalPaise: order.totalPaise,
    couponCodeSnapshot: order.couponCodeSnapshot,
    shippingAddress: order.shippingAddressSnapshot as unknown as AddressSnapshotDTO,
    billingAddress: order.billingAddressSnapshot as unknown as AddressSnapshotDTO,
    courierName: order.courierName,
    trackingNumber: order.trackingNumber,
    trackingUrl: order.trackingUrl,
    estimatedDeliveryDate: order.estimatedDeliveryDate?.toISOString() ?? null,
    shipmentNotes: order.shipmentNotes,
    ...(options.includeAdminNotes ? { adminNotes: order.adminNotes } : {}),
    cancellationReason: order.cancellationReason,
    codCollectedAt: order.codCollectedAt?.toISOString() ?? null,
    placedAt: order.placedAt.toISOString(),
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    packedAt: order.packedAt?.toISOString() ?? null,
    shippedAt: order.shippedAt?.toISOString() ?? null,
    outForDeliveryAt: order.outForDeliveryAt?.toISOString() ?? null,
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    returnedAt: order.returnedAt?.toISOString() ?? null,
    reservationExpiresAt:
      order.stockReservations[0]?.expiresAt.toISOString() ?? null,
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      skuSnapshot: item.skuSnapshot,
      productTitleSnapshot: item.productTitleSnapshot,
      packLabelSnapshot: item.packLabelSnapshot,
      imageUrlSnapshot: item.imageUrlSnapshot,
      hsnCodeSnapshot: item.hsnCodeSnapshot,
      gstRateBpsSnapshot: item.gstRateBpsSnapshot,
      mrpPaiseSnapshot: item.mrpPaiseSnapshot,
      unitPricePaiseSnapshot: item.unitPricePaise,
      quantity: item.quantity,
      lineSubtotalPaise: item.lineSubtotalPaise,
      discountPaise: item.discountPaise,
      taxablePaise: item.taxablePaise,
      taxPaise: item.taxPaise,
      cgstPaise: item.cgstPaise,
      sgstPaise: item.sgstPaise,
      igstPaise: item.igstPaise,
      lineTotalPaise: item.lineTotalPaise,
    })),
    payments: order.payments.map((p) => ({
      id: p.id,
      attemptNumber: p.attemptNumber,
      provider: p.provider,
      providerOrderId: p.providerOrderId,
      providerPaymentId: p.providerPaymentId,
      amountPaise: p.amountPaise,
      currency: p.currency,
      status: p.status,
      failureCode: p.failureCode,
      failureReason: p.failureReason,
      capturedAt: p.capturedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    })),
    refunds: order.refunds.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      paymentId: r.paymentId,
      idempotencyKey: r.idempotencyKey,
      amountPaise: r.amountPaise,
      reason: r.reason,
      providerRefundId: r.providerRefundId,
      status: r.status,
      isManualRecord: r.isManualRecord,
      requestedAt: r.requestedAt.toISOString(),
      processedAt: r.processedAt?.toISOString() ?? null,
      notes: options.includeAdminNotes ? r.notes : null,
    })),
    requests: order.requests.map((req) => ({
      id: req.id,
      orderId: req.orderId,
      requestType: req.requestType,
      reason: req.reason,
      status: req.status,
      adminDecisionNote: req.adminDecisionNote,
      restockApproved: req.restockApproved,
      restockedAt: req.restockedAt?.toISOString() ?? null,
      reviewedAt: req.reviewedAt?.toISOString() ?? null,
      createdAt: req.createdAt.toISOString(),
    })),
    statusHistory: order.statusHistory.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      actorType: h.actorType,
      courierName: h.courierName,
      trackingNumber: h.trackingNumber,
      note: h.note,
      createdAt: h.createdAt.toISOString(),
    })),
    invoice: order.invoice
      ? {
          id: order.invoice.id,
          invoiceNumber: order.invoice.invoiceNumber,
          isTestPreview: order.invoice.isTestPreview,
          issuedAt: order.invoice.issuedAt.toISOString(),
        }
      : null,
    canCustomerCancel: canCustomerCancelOrder(
      order,
      options.cancellationWindowHours,
      now,
    ),
    canCustomerRequestReturn: canCustomerRequestReturn(
      order,
      options.returnWindowDays,
      now,
    ),
    canRetryPayment: canRetryOnlinePayment(order),
    eligibleReviewProductIds,
  };
}

export class OrderFulfilmentService {
  private readonly prisma?: PrismaClient;
  private readonly notifications: OrderNotificationService;

  constructor(options?: {
    prisma?: PrismaClient;
    notifications?: OrderNotificationService;
  }) {
    this.prisma = options?.prisma;
    this.notifications = options?.notifications ?? defaultOrderNotificationService;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async listCustomerOrders(
    userId: string,
    query?: { page?: number; limit?: number },
  ): Promise<{
    items: OrderSummaryDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const page = Math.max(1, query?.page ?? 1);
    const limit = Math.min(50, Math.max(1, query?.limit ?? 15));
    const skip = (page - 1) * limit;

    const [total, rows] = await Promise.all([
      this.db.order.count({ where: { userId } }),
      this.db.order.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          items: { orderBy: { id: "asc" } },
          invoice: { select: { id: true } },
        },
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        orderNumber: row.orderNumber,
        paymentMethod: row.paymentMethod,
        paymentStatus: row.paymentStatus,
        fulfilmentStatus: row.fulfilmentStatus,
        reconciliationStatus: row.reconciliationStatus,
        totalPaise: row.totalPaise,
        itemCount: row.items.reduce((sum, i) => sum + i.quantity, 0),
        firstItemTitle: row.items[0]?.productTitleSnapshot ?? "Order Items",
        firstItemImageUrl: row.items[0]?.imageUrlSnapshot ?? null,
        placedAt: row.placedAt.toISOString(),
        deliveredAt: row.deliveredAt?.toISOString() ?? null,
        hasInvoice: row.invoice !== null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /**
   * Owner-enforced customer order detail view.
   * Strictly prevents IDOR: customers can never view another customer's order.
   */
  async getCustomerOrderByNumber(
    userId: string,
    orderNumber: string,
  ): Promise<OrderDetailDTO> {
    const [order, settingsRow] = await Promise.all([
      this.db.order.findUnique({
        where: { orderNumber },
        include: orderDetailInclude,
      }),
      this.db.storeSetting.findUnique({ where: { id: 1 } }),
    ]);

    if (!order) {
      throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
    }
    if (order.userId !== userId) {
      throw new DomainError(
        403,
        "FORBIDDEN",
        "You do not have permission to view this order.",
      );
    }

    const rules = rowToCommerceRulesDTO(settingsRow);
    return mapOrderToDetailDTO(order, {
      includeAdminNotes: false,
      cancellationWindowHours: rules.cancellationWindowHours,
      returnWindowDays: rules.returnWindowDays,
    });
  }

  async listAdminOrders(query: {
    page: number;
    limit: number;
    q?: string;
    fulfilmentStatus?: OrderFulfilmentStatus;
    paymentStatus?: OrderPaymentStatus;
    paymentMethod?: PaymentMethod;
    reconciliationStatus?: OrderReconciliationStatus;
    from?: Date | null;
    to?: Date | null;
  }): Promise<{
    items: OrderSummaryDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const where: Prisma.OrderWhereInput = {};
    if (query.fulfilmentStatus) where.fulfilmentStatus = query.fulfilmentStatus;
    if (query.paymentStatus) where.paymentStatus = query.paymentStatus;
    if (query.paymentMethod) where.paymentMethod = query.paymentMethod;
    if (query.reconciliationStatus)
      where.reconciliationStatus = query.reconciliationStatus;

    if (query.from || query.to) {
      where.placedAt = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: query.to } : {}),
      };
    }

    if (query.q && query.q.trim().length > 0) {
      const search = query.q.trim();
      where.OR = [
        { orderNumber: { contains: search, mode: "insensitive" } },
        { trackingNumber: { contains: search, mode: "insensitive" } },
        { user: { name: { contains: search, mode: "insensitive" } } },
        { user: { email: { contains: search, mode: "insensitive" } } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [total, rows] = await Promise.all([
      this.db.order.count({ where }),
      this.db.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
        include: {
          user: { select: { name: true, email: true } },
          items: { orderBy: { id: "asc" } },
          invoice: { select: { id: true } },
        },
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        orderNumber: row.orderNumber,
        paymentMethod: row.paymentMethod,
        paymentStatus: row.paymentStatus,
        fulfilmentStatus: row.fulfilmentStatus,
        reconciliationStatus: row.reconciliationStatus,
        totalPaise: row.totalPaise,
        itemCount: row.items.reduce((sum, i) => sum + i.quantity, 0),
        firstItemTitle: row.items[0]?.productTitleSnapshot ?? "Order Items",
        firstItemImageUrl: row.items[0]?.imageUrlSnapshot ?? null,
        placedAt: row.placedAt.toISOString(),
        deliveredAt: row.deliveredAt?.toISOString() ?? null,
        hasInvoice: row.invoice !== null,
        customerName: row.user.name,
        customerEmail: row.user.email,
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getAdminOrderById(orderId: string): Promise<OrderDetailDTO> {
    const [order, settingsRow] = await Promise.all([
      this.db.order.findUnique({
        where: { id: orderId },
        include: orderDetailInclude,
      }),
      this.db.storeSetting.findUnique({ where: { id: 1 } }),
    ]);

    if (!order) {
      throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
    }
    const rules = rowToCommerceRulesDTO(settingsRow);
    return mapOrderToDetailDTO(order, {
      includeAdminNotes: true,
      cancellationWindowHours: rules.cancellationWindowHours,
      returnWindowDays: rules.returnWindowDays,
    });
  }

  /**
   * Controlled admin fulfilment stage transition + manual courier tracking update.
   * Strictly enforces TRD 6-stage state machine and NEVER auto-marks COD as paid on delivery.
   */
  async transitionAdminFulfilmentStatus(
    admin: AuthenticatedSession,
    orderId: string,
    input: {
      fulfilmentStatus: "CONFIRMED" | "PACKED" | "SHIPPED" | "OUT_FOR_DELIVERY" | "DELIVERED";
      courierName?: string | null;
      trackingNumber?: string | null;
      trackingUrl?: string | null;
      estimatedDeliveryDate?: Date | null;
      shipmentNotes?: string | null;
      adminNotes?: string | null;
      note?: string | null;
    },
    now: Date = new Date(),
  ): Promise<OrderDetailDTO> {
    const safeTrackingUrl =
      input.trackingUrl !== undefined
        ? sanitizeTrackingUrl(input.trackingUrl)
        : undefined;
    if (input.trackingUrl && !safeTrackingUrl) {
      throw new DomainError(
        422,
        "INVALID_TRACKING_URL",
        "Tracking URL must be a valid https:// URL.",
      );
    }

    const txOut = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { user: { select: { name: true, email: true } } },
      });
      if (!order) {
        throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
      }

      const check = validateAdminFulfilmentTransition({
        currentFulfilmentStatus: order.fulfilmentStatus,
        targetFulfilmentStatus: input.fulfilmentStatus,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        reconciliationStatus: order.reconciliationStatus,
      });
      if (!check.allowed) {
        throw new DomainError(409, check.code, check.message);
      }

      const timestampPatch: Prisma.OrderUpdateInput = {};
      if (input.fulfilmentStatus === "CONFIRMED") timestampPatch.confirmedAt = now;
      if (input.fulfilmentStatus === "PACKED") timestampPatch.packedAt = now;
      if (input.fulfilmentStatus === "SHIPPED") timestampPatch.shippedAt = now;
      if (input.fulfilmentStatus === "OUT_FOR_DELIVERY")
        timestampPatch.outForDeliveryAt = now;
      if (input.fulfilmentStatus === "DELIVERED") timestampPatch.deliveredAt = now;

      const updated = await tx.order.update({
        where: { id: order.id },
        data: {
          fulfilmentStatus: input.fulfilmentStatus,
          ...timestampPatch,
          ...(input.courierName !== undefined
            ? { courierName: input.courierName }
            : {}),
          ...(input.trackingNumber !== undefined
            ? { trackingNumber: input.trackingNumber }
            : {}),
          ...(safeTrackingUrl !== undefined ? { trackingUrl: safeTrackingUrl } : {}),
          ...(input.estimatedDeliveryDate !== undefined
            ? { estimatedDeliveryDate: input.estimatedDeliveryDate }
            : {}),
          ...(input.shipmentNotes !== undefined
            ? { shipmentNotes: input.shipmentNotes }
            : {}),
          ...(input.adminNotes !== undefined ? { adminNotes: input.adminNotes } : {}),
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.fulfilmentStatus,
          toStatus: input.fulfilmentStatus,
          actorUserId: admin.user.id,
          actorType: "ADMIN",
          courierName: updated.courierName,
          trackingNumber: updated.trackingNumber,
          note: input.note ?? null,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "ORDER_FULFILMENT_UPDATED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          fromStatus: order.fulfilmentStatus,
          toStatus: input.fulfilmentStatus,
          courierName: updated.courierName,
          trackingNumber: updated.trackingNumber,
        },
      });

      return {
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        targetStatus: input.fulfilmentStatus,
        recipientEmail: order.user.email,
        recipientName: order.user.name,
        courierName: updated.courierName,
        trackingNumber: updated.trackingNumber,
        trackingUrl: updated.trackingUrl,
      };
    });

    // Post-commit deduplicated notifications
    if (txOut.targetStatus === "SHIPPED") {
      await this.notifications
        .notifyOrderShipped({
          orderId: txOut.orderId,
          orderNumber: txOut.orderNumber,
          recipientEmail: txOut.recipientEmail,
          recipientName: txOut.recipientName,
          courierName: txOut.courierName,
          trackingNumber: txOut.trackingNumber,
          trackingUrl: txOut.trackingUrl,
        })
        .catch(() => undefined);
    } else if (txOut.targetStatus === "DELIVERED") {
      await this.notifications
        .notifyOrderDelivered({
          orderId: txOut.orderId,
          orderNumber: txOut.orderNumber,
          recipientEmail: txOut.recipientEmail,
          recipientName: txOut.recipientName,
        })
        .catch(() => undefined);
    }

    return this.getAdminOrderById(txOut.orderId);
  }

  /**
   * Controlled pre-shipment cancellation for eligible customer or admin callers.
   * Atomically releases reserved/committed unshipped stock and restores eligible coupon usage.
   */
  async cancelOrder(
    actor:
      | { type: "CUSTOMER"; userId: string }
      | { type: "ADMIN"; session: AuthenticatedSession },
    orderId: string,
    input: { reason: string; adminNotes?: string | null },
    now: Date = new Date(),
  ): Promise<OrderDetailDTO> {
    const txOut = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;

      const [order, settingsRow] = await Promise.all([
        tx.order.findUnique({
          where: { id: orderId },
          include: {
            user: { select: { name: true, email: true } },
            items: { orderBy: { variantId: "asc" } },
            stockReservations: { orderBy: { variantId: "asc" } },
            couponRedemption: true,
          },
        }),
        tx.storeSetting.findUnique({ where: { id: 1 } }),
      ]);

      if (!order) {
        throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
      }

      if (actor.type === "CUSTOMER" && order.userId !== actor.userId) {
        throw new DomainError(
          403,
          "FORBIDDEN",
          "You do not have permission to cancel this order.",
        );
      }

      if (order.fulfilmentStatus === "CANCELLED") {
        throw new DomainError(
          409,
          "ORDER_ALREADY_CANCELLED",
          "This order has already been cancelled.",
        );
      }

      const rules = rowToCommerceRulesDTO(settingsRow);
      const eligible =
        actor.type === "CUSTOMER"
          ? canCustomerCancelOrder(order, rules.cancellationWindowHours, now)
          : canAdminCancelOrder(order);

      if (!eligible) {
        throw new DomainError(
          409,
          "ORDER_CANCELLATION_NOT_ALLOWED",
          `Orders in ${order.fulfilmentStatus} status (or past the cancellation window) cannot be cancelled directly.`,
        );
      }

      // Lock all variants in deterministic ascending UUID order
      const sortedVariantIds = Array.from(
        new Set(order.items.map((i) => i.variantId)),
      ).sort((a, b) => a.localeCompare(b));
      for (const vid of sortedVariantIds) {
        await tx.$queryRaw`
          SELECT id FROM product_variants WHERE id = ${vid}::uuid FOR UPDATE
        `;
      }

      const actorUserId =
        actor.type === "CUSTOMER" ? actor.userId : actor.session.user.id;

      // Release ACTIVE reservations OR restock COMMITTED unshipped inventory
      for (const res of order.stockReservations) {
        if (res.status === "ACTIVE") {
          const flipped = await tx.stockReservation.updateMany({
            where: { id: res.id, status: "ACTIVE" },
            data: { status: "RELEASED", resolvedAt: now },
          });
          if (flipped.count !== 1) continue;

          const updatedRows = await tx.$queryRaw<
            Array<{ stock_on_hand: number }>
          >`
            UPDATE product_variants
            SET stock_reserved = GREATEST(0, stock_reserved - ${res.quantity}),
                updated_at = NOW()
            WHERE id = ${res.variantId}::uuid
            RETURNING stock_on_hand
          `;

          const stockAfter = updatedRows[0]?.stock_on_hand ?? 0;
          await tx.inventoryMovement.create({
            data: {
              variantId: res.variantId,
              movementType: "RELEASE_CANCELLED",
              quantityDelta: 0,
              stockBefore: stockAfter,
              stockAfter,
              reason: `Released ${res.quantity} reserved unit(s) on cancellation of ${order.orderNumber}`,
              orderId: order.id,
              actorUserId,
            },
          });
        } else if (res.status === "COMMITTED") {
          const flipped = await tx.stockReservation.updateMany({
            where: { id: res.id, status: "COMMITTED" },
            data: { status: "RELEASED", resolvedAt: now },
          });
          if (flipped.count !== 1) continue;

          const updatedRows = await tx.$queryRaw<
            Array<{ stock_on_hand: number }>
          >`
            UPDATE product_variants
            SET stock_on_hand = stock_on_hand + ${res.quantity},
                updated_at = NOW()
            WHERE id = ${res.variantId}::uuid
            RETURNING stock_on_hand
          `;

          const stockAfter = updatedRows[0]?.stock_on_hand ?? 0;
          await tx.inventoryMovement.create({
            data: {
              variantId: res.variantId,
              movementType: "RELEASE_CANCELLED",
              quantityDelta: res.quantity,
              stockBefore: Math.max(0, stockAfter - res.quantity),
              stockAfter,
              reason: `Restocked unshipped units on cancellation of ${order.orderNumber}`,
              orderId: order.id,
              actorUserId,
            },
          });
        }
      }

      // Restore coupon usage if reservation was still RESERVED or order was unpaid
      if (
        order.couponRedemption &&
        order.couponRedemption.status !== "RELEASED" &&
        order.paymentStatus !== "CAPTURED"
      ) {
        const flippedCoupon = await tx.couponRedemption.updateMany({
          where: {
            id: order.couponRedemption.id,
            status: { in: ["RESERVED", "APPLIED"] },
          },
          data: { status: "RELEASED" },
        });
        if (flippedCoupon.count === 1) {
          await tx.$executeRaw`
            UPDATE coupons
            SET used_count = GREATEST(0, used_count - 1), updated_at = NOW()
            WHERE id = ${order.couponRedemption.couponId}::uuid
          `;
        }
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          fulfilmentStatus: "CANCELLED",
          cancelledAt: now,
          cancellationReason: input.reason,
          ...(actor.type === "ADMIN" && input.adminNotes !== undefined
            ? { adminNotes: input.adminNotes }
            : {}),
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.fulfilmentStatus,
          toStatus: "CANCELLED",
          actorUserId,
          actorType: actor.type,
          note: input.reason,
        },
      });

      await recordAuditLog(tx, {
        actorUserId,
        actorRole: actor.type === "ADMIN" ? "ADMIN" : "CUSTOMER",
        action: "ORDER_CANCELLED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          previousStatus: order.fulfilmentStatus,
          cancelledBy: actor.type,
          paymentStatus: order.paymentStatus,
        },
      });

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        recipientEmail: order.user.email,
        recipientName: order.user.name,
        reason: input.reason,
      };
    });

    await this.notifications
      .notifyOrderCancelled({
        orderId: txOut.orderId,
        orderNumber: txOut.orderNumber,
        recipientEmail: txOut.recipientEmail,
        recipientName: txOut.recipientName,
        reason: txOut.reason,
      })
      .catch(() => undefined);

    return actor.type === "ADMIN"
      ? this.getAdminOrderById(txOut.orderId)
      : this.getCustomerOrderByNumber(actor.userId, txOut.orderNumber);
  }

  /**
   * Customer-submitted cancellation or return request (for review by admin).
   */
  async submitCustomerOrderRequest(
    userId: string,
    orderId: string,
    input: { requestType: OrderRequestType; reason: string },
    now: Date = new Date(),
  ): Promise<OrderRequestDTO> {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const [order, settingsRow] = await Promise.all([
        tx.order.findUnique({
          where: { id: orderId },
          include: { requests: true },
        }),
        tx.storeSetting.findUnique({ where: { id: 1 } }),
      ]);

      if (!order) {
        throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
      }
      if (order.userId !== userId) {
        throw new DomainError(
          403,
          "FORBIDDEN",
          "You do not have permission to submit a request for this order.",
        );
      }

      const openExisting = order.requests.find(
        (r) =>
          r.requestType === input.requestType &&
          (r.status === "PENDING" || r.status === "UNDER_REVIEW"),
      );
      if (openExisting) {
        throw new DomainError(
          409,
          "DUPLICATE_OPEN_REQUEST",
          `An active ${input.requestType.toLowerCase()} request is already under review for this order.`,
        );
      }

      const rules = rowToCommerceRulesDTO(settingsRow);
      if (input.requestType === "RETURN") {
        if (!canCustomerRequestReturn(order, rules.returnWindowDays, now)) {
          throw new DomainError(
            409,
            "RETURN_NOT_ELIGIBLE",
            "Return requests can only be submitted for delivered orders within the configured return window.",
          );
        }
      } else {
        if (
          order.fulfilmentStatus === "DELIVERED" ||
          order.fulfilmentStatus === "CANCELLED" ||
          order.fulfilmentStatus === "RETURNED"
        ) {
          throw new DomainError(
            409,
            "CANCELLATION_REQUEST_NOT_ELIGIBLE",
            `Cannot submit a cancellation request when order is ${order.fulfilmentStatus}.`,
          );
        }
      }

      const created = await tx.orderRequest.create({
        data: {
          orderId: order.id,
          userId,
          requestType: input.requestType,
          reason: input.reason,
          status: "PENDING",
        },
      });

      await recordAuditLog(tx, {
        actorUserId: userId,
        actorRole: "CUSTOMER",
        action: `ORDER_${input.requestType}_REQUESTED`,
        entityType: "OrderRequest",
        entityId: created.id,
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          requestType: input.requestType,
        },
      });

      return {
        id: created.id,
        orderId: created.orderId,
        requestType: created.requestType,
        reason: created.reason,
        status: created.status,
        adminDecisionNote: created.adminDecisionNote,
        restockApproved: created.restockApproved,
        restockedAt: created.restockedAt?.toISOString() ?? null,
        reviewedAt: created.reviewedAt?.toISOString() ?? null,
        createdAt: created.createdAt.toISOString(),
      };
    });
  }

  /**
   * Admin review of customer cancellation / return requests.
   * Returned stock is NEVER automatically restocked without explicit `restockApproved: true`,
   * and `restockedAt` guarantees strictly-once restocking.
   */
  async reviewAdminOrderRequest(
    admin: AuthenticatedSession,
    requestId: string,
    input: {
      status: Exclude<OrderRequestStatus, "PENDING">;
      adminDecisionNote: string;
      restockApproved?: boolean;
    },
    now: Date = new Date(),
  ): Promise<OrderRequestDTO> {
    return this.db.$transaction(async (tx) => {
      const req = await tx.orderRequest.findUnique({
        where: { id: requestId },
        include: {
          order: { include: { items: { orderBy: { variantId: "asc" } } } },
        },
      });
      if (!req) {
        throw new DomainError(404, "ORDER_REQUEST_NOT_FOUND", "Order request not found.");
      }

      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${req.orderId}::uuid FOR UPDATE`;

      const isReturnApproved =
        req.requestType === "RETURN" &&
        (input.status === "APPROVED" || input.status === "RESOLVED");

      let restockedAt = req.restockedAt;
      let restockApproved = req.restockApproved;

      if (isReturnApproved) {
        if (req.order.fulfilmentStatus === "DELIVERED") {
          await tx.order.update({
            where: { id: req.orderId },
            data: {
              fulfilmentStatus: "RETURNED",
              returnedAt: now,
            },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: req.orderId,
              fromStatus: "DELIVERED",
              toStatus: "RETURNED",
              actorUserId: admin.user.id,
              actorType: "ADMIN",
              note: `Return approved: ${input.adminDecisionNote}`,
            },
          });
        }

        // Explicit manual restock confirmation (strictly once via restockedAt guard!)
        if (input.restockApproved && !req.restockedAt) {
          const sortedVariantIds = Array.from(
            new Set(req.order.items.map((i) => i.variantId)),
          ).sort((a, b) => a.localeCompare(b));
          for (const vid of sortedVariantIds) {
            await tx.$queryRaw`
              SELECT id FROM product_variants WHERE id = ${vid}::uuid FOR UPDATE
            `;
          }

          for (const item of req.order.items) {
            const updatedRows = await tx.$queryRaw<
              Array<{ stock_on_hand: number }>
            >`
              UPDATE product_variants
              SET stock_on_hand = stock_on_hand + ${item.quantity},
                  updated_at = NOW()
              WHERE id = ${item.variantId}::uuid
              RETURNING stock_on_hand
            `;
            const stockAfter = updatedRows[0]?.stock_on_hand ?? 0;
            await tx.inventoryMovement.create({
              data: {
                variantId: item.variantId,
                movementType: "RETURN_RESTOCK",
                quantityDelta: item.quantity,
                stockBefore: Math.max(0, stockAfter - item.quantity),
                stockAfter,
                reason: `Verified return restock for order ${req.order.orderNumber}`,
                orderId: req.orderId,
                actorUserId: admin.user.id,
              },
            });
          }

          restockApproved = true;
          restockedAt = now;
        }
      }

      const updated = await tx.orderRequest.update({
        where: { id: req.id },
        data: {
          status: input.status,
          adminDecisionNote: input.adminDecisionNote,
          restockApproved,
          restockedAt,
          reviewedById: admin.user.id,
          reviewedAt: now,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "ORDER_REQUEST_REVIEWED",
        entityType: "OrderRequest",
        entityId: updated.id,
        metadata: {
          orderId: req.orderId,
          orderNumber: req.order.orderNumber,
          requestType: req.requestType,
          decision: input.status,
          restockApproved,
        },
      });

      return {
        id: updated.id,
        orderId: updated.orderId,
        requestType: updated.requestType,
        reason: updated.reason,
        status: updated.status,
        adminDecisionNote: updated.adminDecisionNote,
        restockApproved: updated.restockApproved,
        restockedAt: updated.restockedAt?.toISOString() ?? null,
        reviewedAt: updated.reviewedAt?.toISOString() ?? null,
        createdAt: updated.createdAt.toISOString(),
      };
    });
  }

  /**
   * Idempotent admin refund ledger recorder.
   * - Guards against duplicate refund submissions (`idempotencyKey` UNIQUE).
   * - Strictly prevents refunding more than the captured payment amount.
   * - NEVER treats `REQUESTED` or `PROCESSING` refunds as completed.
   * - NEVER auto-restocks shipped inventory on refund.
   */
  async recordAdminRefund(
    admin: AuthenticatedSession,
    orderId: string,
    input: {
      paymentId: string;
      amountPaise: number;
      reason: string;
      status: RefundStatus;
      providerRefundId?: string | null;
      notes?: string | null;
      idempotencyKey: string;
    },
    now: Date = new Date(),
  ): Promise<{ refund: RefundDTO; idempotentReplay: boolean }> {
    const existingFast = await this.db.refund.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existingFast) {
      if (existingFast.orderId !== orderId) {
        throw new DomainError(
          409,
          "IDEMPOTENCY_CONFLICT",
          "Refund idempotency key belongs to a different order.",
        );
      }
      return {
        refund: {
          id: existingFast.id,
          orderId: existingFast.orderId,
          paymentId: existingFast.paymentId,
          idempotencyKey: existingFast.idempotencyKey,
          amountPaise: existingFast.amountPaise,
          reason: existingFast.reason,
          providerRefundId: existingFast.providerRefundId,
          status: existingFast.status,
          isManualRecord: existingFast.isManualRecord,
          requestedAt: existingFast.requestedAt.toISOString(),
          processedAt: existingFast.processedAt?.toISOString() ?? null,
          notes: existingFast.notes,
        },
        idempotentReplay: true,
      };
    }

    const txOut = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;

      const existingLocked = await tx.refund.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existingLocked) {
        return {
          refund: existingLocked,
          idempotentReplay: true,
          notifyPayload: null,
        };
      }

      const [order, payment] = await Promise.all([
        tx.order.findUnique({
          where: { id: orderId },
          include: { user: { select: { name: true, email: true } } },
        }),
        tx.payment.findUnique({
          where: { id: input.paymentId },
        }),
      ]);

      if (!order) {
        throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
      }
      if (!payment || payment.orderId !== order.id) {
        throw new DomainError(
          404,
          "PAYMENT_NOT_FOUND",
          "Payment record was not found for this order.",
        );
      }
      if (
        payment.status !== "CAPTURED" &&
        payment.status !== "PARTIALLY_REFUNDED"
      ) {
        throw new DomainError(
          409,
          "PAYMENT_NOT_REFUNDABLE",
          `Only CAPTURED or PARTIALLY_REFUNDED payments can be refunded (current status: ${payment.status}).`,
        );
      }

      // Sum all active/completed refunds to prevent over-refunding
      const activeRefundAgg = await tx.refund.aggregate({
        where: {
          paymentId: payment.id,
          status: { in: ["REQUESTED", "PROCESSING", "COMPLETED"] },
        },
        _sum: { amountPaise: true },
      });
      const alreadyCommittedPaise = activeRefundAgg._sum.amountPaise ?? 0;
      const maxRemainingPaise = Math.max(0, payment.amountPaise - alreadyCommittedPaise);

      if (input.amountPaise > maxRemainingPaise) {
        throw new DomainError(
          409,
          "REFUND_EXCEEDS_CAPTURED",
          `Refund amount (${input.amountPaise} paise) exceeds remaining refundable captured balance (${maxRemainingPaise} paise).`,
        );
      }

      const isCompleted = input.status === "COMPLETED";
      const created = await tx.refund.create({
        data: {
          orderId: order.id,
          paymentId: payment.id,
          idempotencyKey: input.idempotencyKey,
          amountPaise: input.amountPaise,
          reason: input.reason,
          providerRefundId: input.providerRefundId ?? null,
          status: input.status,
          isManualRecord: true,
          requestedById: admin.user.id,
          processedById: isCompleted ? admin.user.id : null,
          requestedAt: now,
          processedAt: isCompleted ? now : null,
          notes: input.notes ?? null,
        },
      });

      // ONLY COMPLETED refunds advance order/payment status to PARTIALLY_REFUNDED / REFUNDED
      if (isCompleted) {
        const completedAgg = await tx.refund.aggregate({
          where: { paymentId: payment.id, status: "COMPLETED" },
          _sum: { amountPaise: true },
        });
        const completedSum = completedAgg._sum.amountPaise ?? 0;
        const nextPaymentStatus =
          completedSum >= payment.amountPaise ? "REFUNDED" : "PARTIALLY_REFUNDED";

        await tx.payment.update({
          where: { id: payment.id },
          data: { status: nextPaymentStatus },
        });
        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: nextPaymentStatus },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.fulfilmentStatus,
          toStatus: order.fulfilmentStatus,
          actorUserId: admin.user.id,
          actorType: "ADMIN",
          note: `Refund ${input.status} recorded for ${input.amountPaise} paise. Reason: ${input.reason}`,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "REFUND_RECORDED",
        entityType: "Refund",
        entityId: created.id,
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          paymentId: payment.id,
          amountPaise: created.amountPaise,
          status: created.status,
        },
      });

      return {
        refund: created,
        idempotentReplay: false,
        notifyPayload: {
          orderId: order.id,
          refundId: created.id,
          orderNumber: order.orderNumber,
          recipientEmail: order.user.email,
          recipientName: order.user.name,
          amountPaise: created.amountPaise,
          status: created.status,
          reason: created.reason,
        },
      };
    });

    if (txOut.notifyPayload) {
      await this.notifications
        .notifyRefundRecorded(txOut.notifyPayload)
        .catch(() => undefined);
    }

    return {
      refund: {
        id: txOut.refund.id,
        orderId: txOut.refund.orderId,
        paymentId: txOut.refund.paymentId,
        idempotencyKey: txOut.refund.idempotencyKey,
        amountPaise: txOut.refund.amountPaise,
        reason: txOut.refund.reason,
        providerRefundId: txOut.refund.providerRefundId,
        status: txOut.refund.status,
        isManualRecord: txOut.refund.isManualRecord,
        requestedAt: txOut.refund.requestedAt.toISOString(),
        processedAt: txOut.refund.processedAt?.toISOString() ?? null,
        notes: txOut.refund.notes,
      },
      idempotentReplay: txOut.idempotentReplay,
    };
  }
}

export const defaultOrderFulfilmentService = new OrderFulfilmentService();
