/**
 * Standalone CLI Stock Reservation Expiry Worker (zero Next.js / `server-only` dependencies).
 *
 * Usage:
 *   .\scripts\run-with-node24.ps1 npx tsx scripts/expire-reservations.ts
 *
 * Idempotently releases expired unpaid online-order reservations (`ACTIVE -> EXPIRED`),
 * restores `stock_reserved` and `RESERVED` coupon usage, and cancels timed-out unpaid orders.
 */
import "dotenv/config";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || databaseUrl.includes("CHANGE_ME")) {
    throw new Error("DATABASE_URL is not configured in local .env.");
  }

  const pool = new Pool({ connectionString: databaseUrl, max: 3 });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const now = new Date();
    const stale = await prisma.stockReservation.findMany({
      where: { status: "ACTIVE", expiresAt: { lte: now } },
      select: { orderId: true },
      distinct: ["orderId"],
      take: 100,
    });

    let expiredOrders = 0;
    let releasedUnits = 0;

    for (const { orderId } of stale) {
      await prisma.$transaction(async (tx) => {
        const lockedOrders = await tx.$queryRaw<
          Array<{ id: string; order_number: string; payment_status: string; fulfilment_status: string }>
        >`
          SELECT id, order_number, payment_status, fulfilment_status
          FROM orders WHERE id = ${orderId}::uuid FOR UPDATE
        `;
        const order = lockedOrders[0];
        if (!order) return;
        if (
          order.payment_status === "CAPTURED" ||
          order.payment_status === "AUTHORIZED" ||
          order.payment_status === "PARTIALLY_REFUNDED" ||
          order.payment_status === "REFUNDED"
        ) {
          return;
        }

        const active = await tx.stockReservation.findMany({
          where: { orderId, status: "ACTIVE", expiresAt: { lte: now } },
          orderBy: { variantId: "asc" },
        });
        if (active.length === 0) return;

        for (const r of active) {
          await tx.$queryRaw`SELECT id FROM product_variants WHERE id = ${r.variantId}::uuid FOR UPDATE`;
        }

        let count = 0;
        for (const r of active) {
          const flipped = await tx.stockReservation.updateMany({
            where: { id: r.id, status: "ACTIVE" },
            data: { status: "EXPIRED", resolvedAt: now },
          });
          if (flipped.count !== 1) continue;

          const rows = await tx.$queryRaw<Array<{ stock_on_hand: number }>>`
            UPDATE product_variants
            SET stock_reserved = GREATEST(0, stock_reserved - ${r.quantity}), updated_at = NOW()
            WHERE id = ${r.variantId}::uuid
            RETURNING stock_on_hand
          `;
          const stockOnHand = rows[0]?.stock_on_hand ?? 0;
          await tx.inventoryMovement.create({
            data: {
              variantId: r.variantId,
              movementType: "RELEASE_EXPIRED",
              quantityDelta: 0,
              stockBefore: stockOnHand,
              stockAfter: stockOnHand,
              reason: `CLI expiry worker released ${r.quantity} reserved unit(s) for ${order.order_number}`,
              orderId: order.id,
            },
          });
          count += 1;
          releasedUnits += r.quantity;
        }

        if (count === 0) return;

        const couponRedemption = await tx.couponRedemption.findFirst({
          where: { orderId, status: "RESERVED" },
        });
        if (couponRedemption) {
          const flippedCoupon = await tx.couponRedemption.updateMany({
            where: { id: couponRedemption.id, status: "RESERVED" },
            data: { status: "RELEASED" },
          });
          if (flippedCoupon.count === 1) {
            await tx.$executeRaw`
              UPDATE coupons SET used_count = GREATEST(0, used_count - 1), updated_at = NOW()
              WHERE id = ${couponRedemption.couponId}::uuid
            `;
          }
        }

        if (order.fulfilment_status === "PLACED") {
          await tx.order.update({
            where: { id: order.id },
            data: {
              fulfilmentStatus: "CANCELLED",
              cancelledAt: now,
              cancellationReason: "Online payment window expired before payment completion.",
            },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: order.id,
              fromStatus: "PLACED",
              toStatus: "CANCELLED",
              actorType: "SYSTEM",
              note: "CLI reservation expiry worker cancelled timed-out unpaid order.",
            },
          });
          expiredOrders += 1;
        }
      });
    }

    console.log(
      JSON.stringify(
        { ok: true, scannedOrders: stale.length, expiredOrders, releasedUnits },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Reservation expiry worker failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
