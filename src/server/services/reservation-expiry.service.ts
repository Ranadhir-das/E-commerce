import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";

export interface ReservationExpiryReport {
  scannedOrderCount: number;
  expiredOrderCount: number;
  releasedReservationCount: number;
  releasedUnits: number;
  restoredCouponCount: number;
  skippedPaidOrderCount: number;
}

/**
 * Idempotent stale stock-reservation expiry service.
 * - Releases ACTIVE reservations whose `expires_at <= now` strictly once.
 * - Uses deterministic ascending variant locking (`FOR UPDATE`) to prevent deadlocks.
 * - NEVER cancels orders that have already transitioned to CAPTURED/AUTHORIZED/REFUNDED.
 * - Restores `RESERVED` coupon redemptions (`coupons.used_count - 1`) atomically.
 * - Safe to execute concurrently from cron, internal API endpoint, CLI script, or lazily on checkout.
 */
export class ReservationExpiryService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async expireStaleReservations(options?: {
    now?: Date;
    batchSize?: number;
  }): Promise<ReservationExpiryReport> {
    const now = options?.now ?? new Date();
    const batchSize = Math.min(Math.max(options?.batchSize ?? 50, 1), 200);

    const staleRows = await this.db.stockReservation.findMany({
      where: {
        status: "ACTIVE",
        expiresAt: { lte: now },
      },
      select: { orderId: true },
      distinct: ["orderId"],
      take: batchSize,
    });

    const report: ReservationExpiryReport = {
      scannedOrderCount: staleRows.length,
      expiredOrderCount: 0,
      releasedReservationCount: 0,
      releasedUnits: 0,
      restoredCouponCount: 0,
      skippedPaidOrderCount: 0,
    };

    for (const { orderId } of staleRows) {
      await this.db.$transaction(async (tx) => {
        // Lock the order row first
        const lockedOrders = await tx.$queryRaw<
          Array<{
            id: string;
            order_number: string;
            payment_status: string;
            fulfilment_status: string;
          }>
        >`
          SELECT id, order_number, payment_status, fulfilment_status
          FROM orders
          WHERE id = ${orderId}::uuid
          FOR UPDATE
        `;
        const order = lockedOrders[0];
        if (!order) return;

        // NEVER expire or cancel orders that are already paid/authorized
        if (
          order.payment_status === "CAPTURED" ||
          order.payment_status === "AUTHORIZED" ||
          order.payment_status === "PARTIALLY_REFUNDED" ||
          order.payment_status === "REFUNDED"
        ) {
          report.skippedPaidOrderCount += 1;
          return;
        }

        const activeReservations = await tx.stockReservation.findMany({
          where: {
            orderId,
            status: "ACTIVE",
            expiresAt: { lte: now },
          },
          orderBy: { variantId: "asc" },
        });

        if (activeReservations.length === 0) {
          // Another worker already resolved this order cleanly
          return;
        }

        // Lock all involved variants in deterministic ascending UUID order
        for (const res of activeReservations) {
          await tx.$queryRaw`
            SELECT id FROM product_variants WHERE id = ${res.variantId}::uuid FOR UPDATE
          `;
        }

        let releasedForOrder = 0;
        for (const res of activeReservations) {
          // Conditional single-row flip guarantees strictly once release
          const flipped = await tx.stockReservation.updateMany({
            where: { id: res.id, status: "ACTIVE" },
            data: { status: "EXPIRED", resolvedAt: now },
          });
          if (flipped.count !== 1) continue;

          const updatedRows = await tx.$queryRaw<
            Array<{ stock_on_hand: number; stock_reserved: number }>
          >`
            UPDATE product_variants
            SET stock_reserved = GREATEST(0, stock_reserved - ${res.quantity}),
                updated_at = NOW()
            WHERE id = ${res.variantId}::uuid
            RETURNING stock_on_hand, stock_reserved
          `;
          const after = updatedRows[0];

          const stockOnHand = after?.stock_on_hand ?? 0;
          await tx.inventoryMovement.create({
            data: {
              variantId: res.variantId,
              movementType: "RELEASE_EXPIRED",
              quantityDelta: 0,
              stockBefore: stockOnHand,
              stockAfter: stockOnHand,
              reason: `Expired unpaid reservation (${res.quantity} units) for order ${order.order_number}`,
              orderId: order.id,
            },
          });

          releasedForOrder += 1;
          report.releasedReservationCount += 1;
          report.releasedUnits += res.quantity;
        }

        if (releasedForOrder === 0) {
          return;
        }

        // Restore RESERVED coupon usage if any
        const reservedRedemption = await tx.couponRedemption.findFirst({
          where: { orderId, status: "RESERVED" },
        });
        if (reservedRedemption) {
          const flippedCoupon = await tx.couponRedemption.updateMany({
            where: { id: reservedRedemption.id, status: "RESERVED" },
            data: { status: "RELEASED" },
          });
          if (flippedCoupon.count === 1) {
            await tx.$executeRaw`
              UPDATE coupons
              SET used_count = GREATEST(0, used_count - 1), updated_at = NOW()
              WHERE id = ${reservedRedemption.couponId}::uuid
            `;
            report.restoredCouponCount += 1;
          }
        }

        // Cancel unpaid order still in PLACED state
        if (order.fulfilment_status === "PLACED") {
          await tx.order.update({
            where: { id: order.id },
            data: {
              fulfilmentStatus: "CANCELLED",
              cancelledAt: now,
              cancellationReason:
                "Online payment window expired before payment completion.",
            },
          });

          await tx.orderStatusHistory.create({
            data: {
              orderId: order.id,
              fromStatus: "PLACED",
              toStatus: "CANCELLED",
              actorType: "SYSTEM",
              note: "Reservation expired prior to payment capture; inventory released.",
            },
          });

          await recordAuditLog(tx, {
            actorUserId: null,
            actorRole: "SYSTEM",
            action: "ORDER_RESERVATION_EXPIRED",
            entityType: "Order",
            entityId: order.id,
            metadata: {
              orderNumber: order.order_number,
              releasedReservationCount: releasedForOrder,
            },
          });

          report.expiredOrderCount += 1;
        }
      });
    }

    return report;
  }
}

export const defaultReservationExpiryService = new ReservationExpiryService();
