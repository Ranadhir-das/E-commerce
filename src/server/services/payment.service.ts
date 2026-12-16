import "server-only";
import crypto from "node:crypto";
import {
  Prisma,
  type ActorType,
  type OrderPaymentStatus,
  type PrismaClient,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import {
  LocalSandboxMockPaymentProvider,
  resolvePaymentProviderFromEnv,
  type PaymentProviderAdapter,
  type PaymentProviderMode,
} from "@/server/payments/razorpay-provider";
import { recordAuditLog } from "@/server/services/audit.service";
import { computeAvailableStock } from "@/server/services/catalogue.service";
import { ONLINE_RESERVATION_TTL_MINUTES } from "@/server/services/checkout.service";
import { DomainError } from "@/server/services/domain-errors";
import { InvoiceService } from "@/server/services/invoice.service";
import { canRetryOnlinePayment } from "@/server/services/order-state";
import {
  defaultOrderNotificationService,
  type OrderNotificationService,
} from "@/server/services/order-notification.service";
import type { AuthenticatedSession } from "@/types/auth";

export interface InitiatedOnlinePaymentDTO {
  paymentId: string;
  attemptNumber: number;
  orderId: string;
  orderNumber: string;
  keyId: string;
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  providerMode: PaymentProviderMode;
  sandboxTestPayment?: {
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  };
}

export interface PaymentVerificationResultDTO {
  orderId: string;
  orderNumber: string;
  paymentStatus: OrderPaymentStatus;
  fulfilmentStatus: string;
  reconciliationStatus: string;
  alreadyCaptured: boolean;
}

export interface WebhookProcessResultDTO {
  accepted: boolean;
  duplicate: boolean;
  eventId: string;
  eventType: string;
  actionTaken: string;
}

interface RazorpayWebhookPayload {
  id?: string;
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
        error_code?: string | null;
        error_description?: string | null;
        notes?: Record<string, string>;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
        status?: string;
      };
    };
  };
}

export class PaymentService {
  private readonly prisma?: PrismaClient;
  private readonly provider?: PaymentProviderAdapter;
  private readonly notifications: OrderNotificationService;

  constructor(options?: {
    prisma?: PrismaClient;
    provider?: PaymentProviderAdapter;
    notifications?: OrderNotificationService;
  }) {
    this.prisma = options?.prisma;
    this.provider = options?.provider;
    this.notifications = options?.notifications ?? defaultOrderNotificationService;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  private getProvider(): PaymentProviderAdapter {
    return this.provider ?? resolvePaymentProviderFromEnv();
  }

  /**
   * Creates or retries an online payment attempt for an existing unpaid order
   * WITHOUT duplicating the order. External provider call runs OUTSIDE DB locks.
   */
  async initiateOnlinePayment(
    userId: string,
    orderId: string,
    now: Date = new Date(),
  ): Promise<InitiatedOnlinePaymentDTO> {
    const provider = this.getProvider();

    const order = await this.db.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        payments: { orderBy: { attemptNumber: "desc" }, take: 1 },
        stockReservations: true,
      },
    });

    if (!order) {
      throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
    }
    if (order.userId !== userId) {
      throw new DomainError(
        403,
        "FORBIDDEN",
        "You do not have permission to pay for this order.",
      );
    }
    if (
      order.paymentStatus === "CAPTURED" ||
      order.paymentStatus === "PARTIALLY_REFUNDED" ||
      order.paymentStatus === "REFUNDED"
    ) {
      throw new DomainError(
        409,
        "ORDER_ALREADY_PAID",
        "This order has already been paid.",
      );
    }
    if (!canRetryOnlinePayment(order)) {
      throw new DomainError(
        409,
        "ORDER_NOT_PAYABLE",
        `This order cannot be paid in its current state (${order.fulfilmentStatus} / ${order.paymentStatus}).`,
      );
    }

    // Ensure stock reservations are still active before launching a fresh payment attempt
    const activeReservations = order.stockReservations.filter(
      (r) => r.status === "ACTIVE" && r.expiresAt.getTime() > now.getTime(),
    );
    if (activeReservations.length < order.items.length) {
      throw new DomainError(
        409,
        "RESERVATION_EXPIRED",
        "Your stock reservation window expired. Please place a fresh order from your cart.",
      );
    }

    // Call Razorpay (or local sandbox provider) OUTSIDE any DB transaction lock
    const providerOrder = await provider.createOrder({
      amountPaise: order.totalPaise,
      currency: "INR",
      receipt: order.orderNumber,
      notes: {
        orderId: order.id,
        orderNumber: order.orderNumber,
      },
    });

    const createdAttempt = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM orders WHERE id = ${order.id}::uuid FOR UPDATE
      `;
      const fresh = await tx.order.findUnique({
        where: { id: order.id },
        include: {
          payments: { orderBy: { attemptNumber: "desc" }, take: 1 },
        },
      });
      if (!fresh || !canRetryOnlinePayment(fresh)) {
        throw new DomainError(
          409,
          "ORDER_STATE_CHANGED",
          "Order is no longer eligible for a new payment attempt.",
        );
      }

      const nextAttemptNumber = (fresh.payments[0]?.attemptNumber ?? 0) + 1;
      const attempt = await tx.payment.create({
        data: {
          orderId: fresh.id,
          attemptNumber: nextAttemptNumber,
          provider: "RAZORPAY",
          providerOrderId: providerOrder.providerOrderId,
          amountPaise: fresh.totalPaise,
          currency: "INR",
          status: "CREATED",
        },
      });

      // Extend active reservation window cleanly on retry so customer has enough time
      const extendedUntil = new Date(
        now.getTime() + ONLINE_RESERVATION_TTL_MINUTES * 60 * 1000,
      );
      await tx.stockReservation.updateMany({
        where: { orderId: fresh.id, status: "ACTIVE" },
        data: { expiresAt: extendedUntil },
      });

      await recordAuditLog(tx, {
        actorUserId: userId,
        actorRole: "CUSTOMER",
        action: "PAYMENT_ATTEMPT_CREATED",
        entityType: "Order",
        entityId: fresh.id,
        metadata: {
          orderNumber: fresh.orderNumber,
          attemptNumber: nextAttemptNumber,
          providerOrderId: providerOrder.providerOrderId,
          providerMode: provider.mode,
          amountPaise: fresh.totalPaise,
        },
      });

      return attempt;
    });

    let sandboxTestPayment: InitiatedOnlinePaymentDTO["sandboxTestPayment"];
    if (
      provider instanceof LocalSandboxMockPaymentProvider &&
      process.env.NODE_ENV !== "production"
    ) {
      sandboxTestPayment = provider.buildLocalSandboxCaptureFixture({
        providerOrderId: providerOrder.providerOrderId,
        amountPaise: order.totalPaise,
        status: "captured",
      });
    }

    return {
      paymentId: createdAttempt.id,
      attemptNumber: createdAttempt.attemptNumber,
      orderId: order.id,
      orderNumber: order.orderNumber,
      keyId: provider.getPublicKeyId(),
      providerOrderId: providerOrder.providerOrderId,
      amountPaise: order.totalPaise,
      currency: "INR",
      providerMode: provider.mode,
      sandboxTestPayment,
    };
  }

  /**
   * Server-side checkout payment verification.
   * Never trusts browser-reported success; independently verifies:
   * - Order ownership
   * - Matching stored Payment attempt (`providerOrderId`)
   * - Constant-time HMAC-SHA256 signature
   * - Provider payment status (`captured` vs `authorized`), amount, and INR currency
   */
  async verifyOnlinePayment(
    userId: string,
    input: {
      orderId: string;
      providerOrderId: string;
      providerPaymentId: string;
      providerSignature: string;
    },
    now: Date = new Date(),
  ): Promise<PaymentVerificationResultDTO> {
    const provider = this.getProvider();

    const order = await this.db.order.findUnique({
      where: { id: input.orderId },
      include: { payments: true },
    });
    if (!order) {
      throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
    }
    if (order.userId !== userId) {
      throw new DomainError(
        403,
        "FORBIDDEN",
        "You do not have permission to verify payment for this order.",
      );
    }

    const matchingAttempt = order.payments.find(
      (p) => p.providerOrderId === input.providerOrderId,
    );
    if (!matchingAttempt) {
      throw new DomainError(
        400,
        "PROVIDER_ORDER_MISMATCH",
        "Payment order reference does not match this order.",
      );
    }

    const sigValid = provider.verifyCheckoutSignature({
      providerOrderId: input.providerOrderId,
      providerPaymentId: input.providerPaymentId,
      signature: input.providerSignature,
    });
    if (!sigValid) {
      await recordAuditLog(this.db, {
        actorUserId: userId,
        actorRole: "CUSTOMER",
        action: "PAYMENT_SIGNATURE_INVALID",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          providerOrderId: input.providerOrderId,
        },
      }).catch(() => undefined);

      throw new DomainError(
        400,
        "INVALID_PAYMENT_SIGNATURE",
        "Payment signature verification failed.",
      );
    }

    // Fetch authoritative provider payment status OUTSIDE DB transaction lock
    const providerDetails = await provider.fetchPayment(input.providerPaymentId);

    if (
      providerDetails.providerOrderId &&
      providerDetails.providerOrderId !== input.providerOrderId
    ) {
      throw new DomainError(
        400,
        "PROVIDER_ORDER_MISMATCH",
        "Verified payment does not belong to this payment order.",
      );
    }
    if (providerDetails.currency.toUpperCase() !== "INR") {
      throw new DomainError(
        400,
        "PAYMENT_CURRENCY_MISMATCH",
        "Payment currency must be INR.",
      );
    }
    if (
      providerDetails.amountPaise >= 0 &&
      providerDetails.amountPaise !== order.totalPaise
    ) {
      throw new DomainError(
        400,
        "PAYMENT_AMOUNT_MISMATCH",
        "Paid amount does not match the authoritative order total.",
      );
    }

    // Never treat merely AUTHORIZED payment as CAPTURED!
    if (providerDetails.status === "authorized") {
      await this.markPaymentAuthorized({
        orderId: order.id,
        paymentId: matchingAttempt.id,
        providerPaymentId: input.providerPaymentId,
        providerSignature: input.providerSignature,
        actorType: "CUSTOMER",
        actorUserId: userId,
      });
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentStatus: "AUTHORIZED",
        fulfilmentStatus: order.fulfilmentStatus,
        reconciliationStatus: order.reconciliationStatus,
        alreadyCaptured: false,
      };
    }

    if (providerDetails.status !== "captured") {
      throw new DomainError(
        409,
        "PAYMENT_NOT_CAPTURED",
        `Payment status is currently "${providerDetails.status}" and has not been captured.`,
      );
    }

    return this.finalizeCapturedPayment({
      orderId: order.id,
      paymentId: matchingAttempt.id,
      providerOrderId: input.providerOrderId,
      providerPaymentId: input.providerPaymentId,
      providerSignature: input.providerSignature,
      amountPaise: order.totalPaise,
      actorType: "CUSTOMER",
      actorUserId: userId,
      sourceLabel: "checkout_verify",
      now,
    });
  }

  private async markPaymentAuthorized(input: {
    orderId: string;
    paymentId: string;
    providerPaymentId: string;
    providerSignature?: string;
    actorType: ActorType;
    actorUserId?: string;
  }): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${input.orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findUnique({ where: { id: input.orderId } });
      if (!order) return;
      if (
        order.paymentStatus === "CAPTURED" ||
        order.paymentStatus === "PARTIALLY_REFUNDED" ||
        order.paymentStatus === "REFUNDED"
      ) {
        return;
      }

      await tx.payment.update({
        where: { id: input.paymentId },
        data: {
          providerPaymentId: input.providerPaymentId,
          providerSignature: input.providerSignature ?? undefined,
          status: "AUTHORIZED",
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: "AUTHORIZED" },
      });
      await recordAuditLog(tx, {
        actorUserId: input.actorUserId ?? null,
        actorRole: input.actorType,
        action: "PAYMENT_AUTHORIZED_AWAITING_CAPTURE",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          providerPaymentId: input.providerPaymentId,
        },
      });
    });
  }

  /**
   * Core idempotent payment-capture transition shared by checkout verification
   * and signed Razorpay webhooks. Handles:
   * - Normal ACTIVE reservation commit -> `stockOnHand - qty`, `stockReserved - qty`
   * - Late payment after expiry with available stock -> clean recovery & commit
   * - Late payment after expiry with exhausted stock -> `PAID_OUT_OF_STOCK_REVIEW`
   *   (NEVER oversells, NEVER discards verified customer payment!)
   */
  async finalizeCapturedPayment(input: {
    orderId: string;
    paymentId?: string;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature?: string;
    amountPaise: number;
    actorType: ActorType;
    actorUserId?: string;
    sourceLabel: string;
    now?: Date;
  }): Promise<PaymentVerificationResultDTO> {
    const now = input.now ?? new Date();

    const txResult = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM orders WHERE id = ${input.orderId}::uuid FOR UPDATE
      `;

      const order = await tx.order.findUnique({
        where: { id: input.orderId },
        include: {
          user: { select: { id: true, name: true, email: true } },
          items: { orderBy: { variantId: "asc" } },
          payments: true,
          stockReservations: { orderBy: { variantId: "asc" } },
          couponRedemption: true,
        },
      });
      if (!order) {
        throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
      }

      if (input.amountPaise !== order.totalPaise) {
        throw new DomainError(
          409,
          "PAYMENT_AMOUNT_MISMATCH",
          "Captured payment amount does not match the order total.",
        );
      }

      // Idempotent guard: already captured or refunded
      if (
        order.paymentStatus === "CAPTURED" ||
        order.paymentStatus === "PARTIALLY_REFUNDED" ||
        order.paymentStatus === "REFUNDED"
      ) {
        return {
          dto: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            paymentStatus: order.paymentStatus,
            fulfilmentStatus: order.fulfilmentStatus,
            reconciliationStatus: order.reconciliationStatus,
            alreadyCaptured: true,
          } satisfies PaymentVerificationResultDTO,
          notifyPayload: null,
        };
      }

      // Locate or create the matching Payment attempt record
      let paymentRecord =
        (input.paymentId
          ? order.payments.find((p) => p.id === input.paymentId)
          : undefined) ??
        order.payments.find((p) => p.providerOrderId === input.providerOrderId);

      if (paymentRecord) {
        paymentRecord = await tx.payment.update({
          where: { id: paymentRecord.id },
          data: {
            providerPaymentId: input.providerPaymentId,
            providerSignature: input.providerSignature ?? paymentRecord.providerSignature,
            status: "CAPTURED",
            capturedAt: now,
          },
        });
      } else {
        const nextAttempt =
          Math.max(0, ...order.payments.map((p) => p.attemptNumber)) + 1;
        paymentRecord = await tx.payment.create({
          data: {
            orderId: order.id,
            attemptNumber: nextAttempt,
            provider: "RAZORPAY",
            providerOrderId: input.providerOrderId,
            providerPaymentId: input.providerPaymentId,
            providerSignature: input.providerSignature ?? null,
            amountPaise: order.totalPaise,
            currency: "INR",
            status: "CAPTURED",
            capturedAt: now,
          },
        });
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

      const freshVariants = await tx.productVariant.findMany({
        where: { id: { in: sortedVariantIds } },
      });
      const variantMap = new Map(freshVariants.map((v) => [v.id, v]));
      const resByVariant = new Map(
        order.stockReservations.map((r) => [r.variantId, r]),
      );

      const allActive =
        order.items.length > 0 &&
        order.items.every((item) => resByVariant.get(item.variantId)?.status === "ACTIVE");

      if (allActive && order.fulfilmentStatus === "PLACED") {
        // Normal path: commit active reservations cleanly
        for (const item of order.items) {
          const variant = variantMap.get(item.variantId)!;
          const res = resByVariant.get(item.variantId)!;
          const nextOnHand = Math.max(0, variant.stockOnHand - item.quantity);
          const nextReserved = Math.max(0, variant.stockReserved - item.quantity);

          await tx.productVariant.update({
            where: { id: variant.id },
            data: { stockOnHand: nextOnHand, stockReserved: nextReserved },
          });
          await tx.stockReservation.update({
            where: { id: res.id },
            data: { status: "COMMITTED", resolvedAt: now },
          });
          await tx.inventoryMovement.create({
            data: {
              variantId: variant.id,
              movementType: "COMMIT_SALE",
              quantityDelta: -item.quantity,
              stockBefore: variant.stockOnHand,
              stockAfter: nextOnHand,
              reason: `Committed stock on verified payment (${input.sourceLabel}) for ${order.orderNumber}`,
              orderId: order.id,
              actorUserId: input.actorUserId ?? null,
            },
          });
        }

        if (order.couponRedemption && order.couponRedemption.status === "RESERVED") {
          await tx.couponRedemption.update({
            where: { id: order.couponRedemption.id },
            data: { status: "APPLIED" },
          });
        }

        const updatedOrder = await tx.order.update({
          where: { id: order.id },
          data: {
            paymentStatus: "CAPTURED",
            fulfilmentStatus: "CONFIRMED",
            reconciliationStatus: "NORMAL",
            confirmedAt: now,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            fromStatus: order.fulfilmentStatus,
            toStatus: "CONFIRMED",
            actorUserId: input.actorUserId ?? null,
            actorType: input.actorType,
            note: `Payment captured (${input.providerPaymentId}) via ${input.sourceLabel}.`,
          },
        });

        const invoiceService = new InvoiceService(this.db);
        await invoiceService.ensureInvoiceForOrder(order.id, tx);

        await recordAuditLog(tx, {
          actorUserId: input.actorUserId ?? null,
          actorRole: input.actorType,
          action: "PAYMENT_CAPTURED",
          entityType: "Order",
          entityId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            providerPaymentId: input.providerPaymentId,
            amountPaise: order.totalPaise,
            source: input.sourceLabel,
          },
        });

        return {
          dto: {
            orderId: updatedOrder.id,
            orderNumber: updatedOrder.orderNumber,
            paymentStatus: updatedOrder.paymentStatus,
            fulfilmentStatus: updatedOrder.fulfilmentStatus,
            reconciliationStatus: updatedOrder.reconciliationStatus,
            alreadyCaptured: false,
          } satisfies PaymentVerificationResultDTO,
          notifyPayload: {
            orderId: updatedOrder.id,
            orderNumber: updatedOrder.orderNumber,
            recipientEmail: order.user.email,
            recipientName: order.user.name,
            totalPaise: updatedOrder.totalPaise,
          },
        };
      }

      // Late payment path (reservation expired or order already timed out/cancelled):
      // Check if live unreserved stock can still fulfill every item safely without overselling
      const canReallocate = order.items.every((item) => {
        const variant = variantMap.get(item.variantId);
        if (!variant) return false;
        const res = resByVariant.get(item.variantId);
        const alreadyHeld = res?.status === "ACTIVE" ? res.quantity : 0;
        const availableForThisOrder =
          computeAvailableStock(variant.stockOnHand, variant.stockReserved) +
          alreadyHeld;
        return availableForThisOrder >= item.quantity;
      });

      if (canReallocate) {
        for (const item of order.items) {
          const variant = variantMap.get(item.variantId)!;
          const res = resByVariant.get(item.variantId);
          const releaseHeld = res?.status === "ACTIVE" ? res.quantity : 0;
          const nextOnHand = variant.stockOnHand - item.quantity;
          const nextReserved = Math.max(0, variant.stockReserved - releaseHeld);

          await tx.productVariant.update({
            where: { id: variant.id },
            data: { stockOnHand: nextOnHand, stockReserved: nextReserved },
          });

          if (res) {
            await tx.stockReservation.update({
              where: { id: res.id },
              data: { status: "COMMITTED", resolvedAt: now },
            });
          } else {
            await tx.stockReservation.create({
              data: {
                orderId: order.id,
                variantId: variant.id,
                quantity: item.quantity,
                status: "COMMITTED",
                expiresAt: now,
                resolvedAt: now,
              },
            });
          }

          await tx.inventoryMovement.create({
            data: {
              variantId: variant.id,
              movementType: "COMMIT_SALE",
              quantityDelta: -item.quantity,
              stockBefore: variant.stockOnHand,
              stockAfter: nextOnHand,
              reason: `Late payment recovered & stock reallocated (${input.sourceLabel}) for ${order.orderNumber}`,
              orderId: order.id,
              actorUserId: input.actorUserId ?? null,
            },
          });
        }

        if (order.couponRedemption && order.couponRedemption.status !== "APPLIED") {
          const wasReleased = order.couponRedemption.status === "RELEASED";
          await tx.couponRedemption.update({
            where: { id: order.couponRedemption.id },
            data: { status: "APPLIED" },
          });
          if (wasReleased) {
            await tx.coupon.update({
              where: { id: order.couponRedemption.couponId },
              data: { usedCount: { increment: 1 } },
            });
          }
        }

        const recovered = await tx.order.update({
          where: { id: order.id },
          data: {
            paymentStatus: "CAPTURED",
            fulfilmentStatus: "CONFIRMED",
            reconciliationStatus: "NORMAL",
            confirmedAt: now,
            cancelledAt: null,
            cancellationReason: null,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            fromStatus: order.fulfilmentStatus,
            toStatus: "CONFIRMED",
            actorUserId: input.actorUserId ?? null,
            actorType: input.actorType,
            note: `Late payment captured (${input.providerPaymentId}) after expiry; stock reallocated cleanly.`,
          },
        });

        const invoiceService = new InvoiceService(this.db);
        await invoiceService.ensureInvoiceForOrder(order.id, tx);

        await recordAuditLog(tx, {
          actorUserId: input.actorUserId ?? null,
          actorRole: input.actorType,
          action: "ORDER_LATE_PAYMENT_RECOVERED",
          entityType: "Order",
          entityId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            providerPaymentId: input.providerPaymentId,
            previousFulfilmentStatus: order.fulfilmentStatus,
          },
        });

        return {
          dto: {
            orderId: recovered.id,
            orderNumber: recovered.orderNumber,
            paymentStatus: recovered.paymentStatus,
            fulfilmentStatus: recovered.fulfilmentStatus,
            reconciliationStatus: recovered.reconciliationStatus,
            alreadyCaptured: false,
          } satisfies PaymentVerificationResultDTO,
          notifyPayload: {
            orderId: recovered.id,
            orderNumber: recovered.orderNumber,
            recipientEmail: order.user.email,
            recipientName: order.user.name,
            totalPaise: recovered.totalPaise,
          },
        };
      }

      // Stock exhausted after reservation expiry: NEVER oversell, NEVER discard verified payment!
      const flagged = await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: "CAPTURED",
          reconciliationStatus: "PAID_OUT_OF_STOCK_REVIEW",
          adminNotes: [
            order.adminNotes,
            `[${now.toISOString()}] Late payment ${input.providerPaymentId} captured after reservation expiry while stock was exhausted. Fulfilment halted for manual admin restock or refund.`,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.fulfilmentStatus,
          toStatus: order.fulfilmentStatus,
          actorUserId: input.actorUserId ?? null,
          actorType: input.actorType,
          note: `CRITICAL RECONCILIATION: Payment ${input.providerPaymentId} captured after stock expiry; flagged PAID_OUT_OF_STOCK_REVIEW.`,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: input.actorUserId ?? null,
        actorRole: input.actorType,
        action: "ORDER_PAID_OUT_OF_STOCK_REVIEW",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          providerPaymentId: input.providerPaymentId,
          amountPaise: order.totalPaise,
        },
      });

      return {
        dto: {
          orderId: flagged.id,
          orderNumber: flagged.orderNumber,
          paymentStatus: flagged.paymentStatus,
          fulfilmentStatus: flagged.fulfilmentStatus,
          reconciliationStatus: flagged.reconciliationStatus,
          alreadyCaptured: false,
        } satisfies PaymentVerificationResultDTO,
        notifyPayload: null,
      };
    });

    if (txResult.notifyPayload) {
      await this.notifications
        .notifyOrderConfirmed({
          ...txResult.notifyPayload,
          paymentMethod: "RAZORPAY",
        })
        .catch(() => undefined);
    }

    return txResult.dto;
  }

  /**
   * Records a failed/cancelled online payment attempt safely.
   * NEVER overwrites an already CAPTURED or AUTHORIZED order.
   */
  async recordPaymentFailure(
    userId: string,
    input: {
      orderId: string;
      providerOrderId: string;
      failureCode?: string | null;
      failureReason?: string | null;
    },
  ): Promise<{ orderId: string; paymentStatus: OrderPaymentStatus; ignored: boolean }> {
    const result = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${input.orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: input.orderId },
        include: {
          user: { select: { name: true, email: true } },
          payments: true,
        },
      });
      if (!order) {
        throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
      }
      if (order.userId !== userId) {
        throw new DomainError(403, "FORBIDDEN", "Access denied.");
      }

      if (
        order.paymentStatus === "CAPTURED" ||
        order.paymentStatus === "AUTHORIZED" ||
        order.paymentStatus === "PARTIALLY_REFUNDED" ||
        order.paymentStatus === "REFUNDED"
      ) {
        return {
          orderId: order.id,
          paymentStatus: order.paymentStatus,
          ignored: true,
          notifyPayload: null,
        };
      }

      const attempt = order.payments.find(
        (p) => p.providerOrderId === input.providerOrderId,
      );
      if (!attempt) {
        throw new DomainError(
          400,
          "PROVIDER_ORDER_MISMATCH",
          "Payment attempt reference was not found for this order.",
        );
      }

      await tx.payment.update({
        where: { id: attempt.id },
        data: {
          status: "FAILED",
          failureCode: input.failureCode ?? "PAYMENT_CANCELLED",
          failureReason:
            input.failureReason ?? "Payment was declined or cancelled before completion.",
        },
      });

      const updated = await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: "FAILED" },
      });

      await recordAuditLog(tx, {
        actorUserId: userId,
        actorRole: "CUSTOMER",
        action: "PAYMENT_ATTEMPT_FAILED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          providerOrderId: input.providerOrderId,
          failureCode: input.failureCode ?? "PAYMENT_CANCELLED",
        },
      });

      return {
        orderId: updated.id,
        paymentStatus: updated.paymentStatus,
        ignored: false,
        notifyPayload: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          recipientEmail: order.user.email,
          recipientName: order.user.name,
          attemptKey: attempt.id,
          reason: input.failureReason ?? null,
        },
      };
    });

    if (result.notifyPayload) {
      await this.notifications
        .notifyPaymentFailed(result.notifyPayload)
        .catch(() => undefined);
    }

    return {
      orderId: result.orderId,
      paymentStatus: result.paymentStatus,
      ignored: result.ignored,
    };
  }

  /**
   * Raw-body signed Razorpay webhook processor with persistent `provider_event_id`
   * deduplication and safe handling of out-of-order / duplicate / late events.
   */
  async processRazorpayWebhook(input: {
    rawBody: string;
    signature: string | null | undefined;
    eventIdHeader?: string | null;
    now?: Date;
  }): Promise<WebhookProcessResultDTO> {
    const provider = this.getProvider();
    const now = input.now ?? new Date();

    if (!input.signature || !provider.verifyWebhookSignature(input.rawBody, input.signature)) {
      await recordAuditLog(this.db, {
        actorUserId: null,
        actorRole: "WEBHOOK",
        action: "WEBHOOK_SIGNATURE_INVALID",
        entityType: "PaymentEvent",
        entityId: input.eventIdHeader?.slice(0, 64) ?? "unknown",
        metadata: { provider: "RAZORPAY" },
      }).catch(() => undefined);

      throw new DomainError(
        401,
        "INVALID_WEBHOOK_SIGNATURE",
        "Webhook signature could not be verified.",
      );
    }

    let parsed: RazorpayWebhookPayload;
    try {
      parsed = JSON.parse(input.rawBody) as RazorpayWebhookPayload;
    } catch {
      throw new DomainError(400, "INVALID_WEBHOOK_JSON", "Webhook body is not valid JSON.");
    }

    const eventType = String(parsed.event || "unknown").slice(0, 80);
    const paymentEntity = parsed.payload?.payment?.entity;
    const refundEntity = parsed.payload?.refund?.entity;

    const derivedEventId =
      input.eventIdHeader?.trim() ||
      parsed.id?.trim() ||
      `rzp_sha_${crypto
        .createHash("sha256")
        .update(`${eventType}:${paymentEntity?.id ?? refundEntity?.id ?? ""}:${paymentEntity?.status ?? refundEntity?.status ?? ""}:${input.rawBody}`)
        .digest("hex")
        .slice(0, 48)}`;

    // Store strictly sanitized non-PII payload subset
    const sanitizedPayload = {
      event: eventType,
      paymentId: paymentEntity?.id ?? null,
      orderId: paymentEntity?.order_id ?? null,
      amount: paymentEntity?.amount ?? refundEntity?.amount ?? null,
      currency: paymentEntity?.currency ?? null,
      status: paymentEntity?.status ?? refundEntity?.status ?? null,
      refundId: refundEntity?.id ?? null,
      errorCode: paymentEntity?.error_code ?? null,
    };

    // Persistent deduplication via UNIQUE(provider_event_id)
    let eventRowId: string;
    try {
      const inserted = await this.db.paymentEvent.create({
        data: {
          provider: "RAZORPAY",
          providerEventId: derivedEventId.slice(0, 128),
          eventType,
          signatureValid: true,
          payloadSanitized: sanitizedPayload as unknown as Prisma.InputJsonValue,
        },
        select: { id: true },
      });
      eventRowId = inserted.id;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        return {
          accepted: true,
          duplicate: true,
          eventId: derivedEventId,
          eventType,
          actionTaken: "duplicate_ignored",
        };
      }
      throw err;
    }

    let actionTaken = "recorded_unhandled_event";
    let matchedOrderId: string | null = null;
    let matchedPaymentId: string | null = null;
    let processingError: string | null = null;

    try {
      if (
        (eventType === "payment.captured" ||
          eventType === "payment.authorized" ||
          eventType === "payment.failed") &&
        paymentEntity
      ) {
        const providerOrderId = paymentEntity.order_id ?? "";
        const providerPaymentId = paymentEntity.id ?? "";
        const paymentRow = providerOrderId
          ? await this.db.payment.findUnique({
              where: { providerOrderId },
              include: { order: true },
            })
          : null;

        const orderId =
          paymentRow?.orderId ?? paymentEntity.notes?.orderId ?? null;
        matchedOrderId = orderId;
        matchedPaymentId = paymentRow?.id ?? null;

        if (!orderId) {
          actionTaken = "order_not_matched";
        } else if (eventType === "payment.captured") {
          const amountPaise = Number(paymentEntity.amount ?? 0);
          const currency = String(paymentEntity.currency ?? "INR").toUpperCase();
          if (currency !== "INR") {
            processingError = `Unexpected webhook currency: ${currency}`;
            actionTaken = "currency_mismatch";
          } else {
            const finalized = await this.finalizeCapturedPayment({
              orderId,
              paymentId: paymentRow?.id,
              providerOrderId: providerOrderId || `webhook_${providerPaymentId}`,
              providerPaymentId,
              amountPaise,
              actorType: "WEBHOOK",
              sourceLabel: `webhook:${eventType}`,
              now,
            });
            actionTaken = finalized.alreadyCaptured
              ? "already_captured"
              : finalized.reconciliationStatus === "PAID_OUT_OF_STOCK_REVIEW"
                ? "captured_flagged_out_of_stock"
                : "captured_confirmed";
          }
        } else if (eventType === "payment.authorized") {
          if (paymentRow) {
            await this.markPaymentAuthorized({
              orderId,
              paymentId: paymentRow.id,
              providerPaymentId,
              actorType: "WEBHOOK",
            });
            actionTaken = "marked_authorized";
          }
        } else if (eventType === "payment.failed") {
          await this.db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
            const fresh = await tx.order.findUnique({ where: { id: orderId } });
            if (!fresh) return;
            if (
              fresh.paymentStatus === "CAPTURED" ||
              fresh.paymentStatus === "AUTHORIZED" ||
              fresh.paymentStatus === "PARTIALLY_REFUNDED" ||
              fresh.paymentStatus === "REFUNDED"
            ) {
              actionTaken = "stale_failure_ignored";
              return;
            }
            if (paymentRow) {
              await tx.payment.update({
                where: { id: paymentRow.id },
                data: {
                  providerPaymentId: providerPaymentId || undefined,
                  status: "FAILED",
                  failureCode: paymentEntity.error_code ?? "WEBHOOK_PAYMENT_FAILED",
                  failureReason:
                    paymentEntity.error_description ?? "Payment failed via gateway webhook.",
                },
              });
            }
            await tx.order.update({
              where: { id: orderId },
              data: { paymentStatus: "FAILED" },
            });
            actionTaken = "marked_failed";
          });
        }
      } else if (eventType === "refund.processed" && refundEntity?.id) {
        const refund = await this.db.refund.findUnique({
          where: { providerRefundId: refundEntity.id },
          include: { order: true, payment: true },
        });
        if (refund) {
          matchedOrderId = refund.orderId;
          matchedPaymentId = refund.paymentId;
          await this.db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM orders WHERE id = ${refund.orderId}::uuid FOR UPDATE`;
            await tx.refund.update({
              where: { id: refund.id },
              data: { status: "COMPLETED", processedAt: now },
            });
            const agg = await tx.refund.aggregate({
              where: { paymentId: refund.paymentId, status: "COMPLETED" },
              _sum: { amountPaise: true },
            });
            const refundedTotal = agg._sum.amountPaise ?? 0;
            const nextStatus =
              refundedTotal >= refund.payment.amountPaise
                ? "REFUNDED"
                : "PARTIALLY_REFUNDED";
            await tx.payment.update({
              where: { id: refund.paymentId },
              data: { status: nextStatus },
            });
            await tx.order.update({
              where: { id: refund.orderId },
              data: { paymentStatus: nextStatus },
            });
          });
          actionTaken = "refund_completed";
        } else {
          actionTaken = "refund_not_matched";
        }
      }
    } catch (err) {
      processingError =
        err instanceof Error ? err.message.slice(0, 400) : "Webhook processing error.";
      actionTaken = "processing_error_recorded";
    }

    await this.db.paymentEvent.update({
      where: { id: eventRowId },
      data: {
        orderId: matchedOrderId,
        paymentId: matchedPaymentId,
        processedAt: now,
        processingError,
      },
    });

    return {
      accepted: true,
      duplicate: false,
      eventId: derivedEventId,
      eventType,
      actionTaken,
    };
  }

  /**
   * Independent Admin COD payment status recorder.
   * Delivery NEVER auto-marks COD as paid; admin explicitly records collection (`CAPTURED`)
   * or failed collection (`COD_FAILED`) with actor and UTC timestamp.
   */
  async recordCodPaymentStatus(
    admin: AuthenticatedSession,
    orderId: string,
    input: { paymentStatus: "CAPTURED" | "COD_FAILED"; note?: string | null },
    now: Date = new Date(),
  ): Promise<{ orderId: string; paymentStatus: OrderPaymentStatus; codCollectedAt: string | null }> {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } },
      });
      if (!order) {
        throw new DomainError(404, "ORDER_NOT_FOUND", "Order not found.");
      }
      if (order.paymentMethod !== "COD") {
        throw new DomainError(
          409,
          "NOT_A_COD_ORDER",
          "Manual COD payment status updates apply only to Cash on Delivery orders.",
        );
      }
      if (
        order.paymentStatus === "REFUNDED" ||
        order.paymentStatus === "PARTIALLY_REFUNDED"
      ) {
        throw new DomainError(
          409,
          "ORDER_ALREADY_REFUNDED",
          "Cannot change COD collection status after a refund has been processed.",
        );
      }

      const nextCollectedAt = input.paymentStatus === "CAPTURED" ? now : null;
      const updated = await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: input.paymentStatus,
          codCollectedAt: nextCollectedAt,
          codCollectedById: input.paymentStatus === "CAPTURED" ? admin.user.id : null,
        },
      });

      const latestPayment = order.payments[0];
      if (latestPayment) {
        await tx.payment.update({
          where: { id: latestPayment.id },
          data: {
            status: input.paymentStatus === "CAPTURED" ? "CAPTURED" : "FAILED",
            capturedAt: nextCollectedAt,
            failureReason:
              input.paymentStatus === "COD_FAILED"
                ? input.note ?? "Cash on Delivery collection failed."
                : null,
          },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.fulfilmentStatus,
          toStatus: order.fulfilmentStatus,
          actorUserId: admin.user.id,
          actorType: "ADMIN",
          note:
            input.paymentStatus === "CAPTURED"
              ? `COD cash collection recorded as CAPTURED.${input.note ? ` Note: ${input.note}` : ""}`
              : `COD payment marked COD_FAILED.${input.note ? ` Note: ${input.note}` : ""}`,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action:
          input.paymentStatus === "CAPTURED"
            ? "COD_PAYMENT_COLLECTED"
            : "COD_PAYMENT_FAILED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          paymentStatus: input.paymentStatus,
          amountPaise: order.totalPaise,
        },
      });

      return {
        orderId: updated.id,
        paymentStatus: updated.paymentStatus,
        codCollectedAt: updated.codCollectedAt?.toISOString() ?? null,
      };
    });
  }
}

export const defaultPaymentService = new PaymentService();
