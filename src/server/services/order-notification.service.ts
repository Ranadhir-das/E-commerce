import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { getServerEnv } from "@/config/env";
import { formatInrFromPaise } from "@/lib/money";
import { getPrismaClient } from "@/server/db/prisma";
import {
  defaultEmailService,
  type EmailService,
} from "@/server/services/email.service";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export type OrderNotificationCategory =
  | "order_confirmation"
  | "payment_confirmed"
  | "payment_failed"
  | "order_shipped"
  | "order_delivered"
  | "order_cancelled"
  | "refund_updated";

export interface SendDeduplicatedOrderNotificationInput {
  dedupeKey: string;
  orderId: string;
  orderNumber: string;
  recipientEmail: string;
  recipientName: string;
  category: OrderNotificationCategory;
  subject: string;
  heading: string;
  summaryLine: string;
  details: Array<{ label: string; value: string }>;
}

/**
 * Post-commit deduplicated transactional order email dispatcher.
 * - Uses `notification_events.dedupe_key` (UNIQUE) so webhook retries or duplicate
 *   calls NEVER send duplicate customer emails.
 * - Catches transport failures safely and records `status = FAILED` so email
 *   outages NEVER roll back or corrupt committed order/payment transactions.
 */
export class OrderNotificationService {
  private readonly prisma?: PrismaClient;
  private readonly emailService: EmailService;

  constructor(options?: { prisma?: PrismaClient; emailService?: EmailService }) {
    this.prisma = options?.prisma;
    this.emailService = options?.emailService ?? defaultEmailService;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async dispatchOnce(
    input: SendDeduplicatedOrderNotificationInput,
  ): Promise<{ deduplicated: boolean; delivered: boolean; error?: string }> {
    let eventId: string;
    try {
      const created = await this.db.notificationEvent.create({
        data: {
          dedupeKey: input.dedupeKey,
          orderId: input.orderId,
          recipientEmail: input.recipientEmail,
          eventType: input.category,
          status: "PENDING",
        },
        select: { id: true },
      });
      eventId = created.id;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        return { deduplicated: true, delivered: false };
      }
      // Never propagate notification ledger errors back to committed commerce callers
      return {
        deduplicated: false,
        delivered: false,
        error: "Notification event could not be recorded.",
      };
    }

    const env = getServerEnv();
    const orderUrl = `${env.APP_URL.replace(/\/$/, "")}/account/orders/${encodeURIComponent(input.orderNumber)}`;
    const safeName = input.recipientName.trim() || "Customer";

    const textLines = [
      `Namaste ${safeName},`,
      "",
      input.summaryLine,
      "",
      ...input.details.map((d) => `${d.label}: ${d.value}`),
      "",
      `View your order details: ${orderUrl}`,
      "",
      "— SASA Ayurveda",
    ];

    const detailRows = input.details
      .map(
        (d) =>
          `<tr><td style="padding:6px 10px 6px 0;color:#525951;font-weight:600;">${escapeHtml(d.label)}</td><td style="padding:6px 0;color:#202820;">${escapeHtml(d.value)}</td></tr>`,
      )
      .join("");

    const bodyHtml = `
      <p>Namaste ${escapeHtml(safeName)},</p>
      <p>${escapeHtml(input.summaryLine)}</p>
      <table style="border-collapse:collapse;margin:16px 0;width:100%;font-size:14px;">
        <tbody>${detailRows}</tbody>
      </table>
      <p style="margin:22px 0;">
        <a href="${escapeHtml(orderUrl)}" style="display:inline-block;padding:11px 20px;background:#12372A;color:#FAF7EF;text-decoration:none;border-radius:6px;font-weight:600;">View Order ${escapeHtml(input.orderNumber)}</a>
      </p>
    `;

    try {
      const delivery = await this.emailService.sendTransactionalOrderEmail({
        to: input.recipientEmail,
        subject: input.subject,
        heading: input.heading,
        textLines,
        bodyHtml,
        category: input.category,
      });

      await this.db.notificationEvent
        .update({
          where: { id: eventId },
          data: {
            status: "SENT",
            driver: delivery.driver,
            messageId: delivery.messageId,
            sentAt: new Date(),
          },
        })
        .catch(() => undefined);

      return { deduplicated: false, delivered: true };
    } catch (error) {
      const safeError =
        error instanceof Error ? error.message.slice(0, 400) : "Email delivery failed.";

      await this.db.notificationEvent
        .update({
          where: { id: eventId },
          data: {
            status: "FAILED",
            errorMessage: safeError,
          },
        })
        .catch(() => undefined);

      return { deduplicated: false, delivered: false, error: safeError };
    }
  }

  async notifyOrderConfirmed(input: {
    orderId: string;
    orderNumber: string;
    recipientEmail: string;
    recipientName: string;
    paymentMethod: "RAZORPAY" | "COD";
    totalPaise: number;
  }) {
    const isCod = input.paymentMethod === "COD";
    return this.dispatchOnce({
      dedupeKey: `order:${input.orderId}:confirmed`,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      category: isCod ? "order_confirmation" : "payment_confirmed",
      subject: isCod
        ? `Order Confirmed (${input.orderNumber}) — SASA Ayurveda`
        : `Payment Received & Order Confirmed (${input.orderNumber}) — SASA Ayurveda`,
      heading: isCod ? "Order Confirmed (Cash on Delivery)" : "Payment Confirmed",
      summaryLine: isCod
        ? `Your Cash on Delivery order ${input.orderNumber} has been confirmed and queued for packing.`
        : `We have received your payment for order ${input.orderNumber}. Your order is confirmed and queued for packing.`,
      details: [
        { label: "Order Number", value: input.orderNumber },
        {
          label: "Payment Mode",
          value: isCod ? "Cash on Delivery (Payable on Delivery)" : "Online Payment (Paid)",
        },
        { label: "Order Total", value: formatInrFromPaise(input.totalPaise) },
      ],
    });
  }

  async notifyPaymentFailed(input: {
    orderId: string;
    orderNumber: string;
    recipientEmail: string;
    recipientName: string;
    attemptKey: string;
    reason?: string | null;
  }) {
    return this.dispatchOnce({
      dedupeKey: `order:${input.orderId}:payment_failed:${input.attemptKey}`,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      category: "payment_failed",
      subject: `Payment Not Completed for Order ${input.orderNumber} — SASA Ayurveda`,
      heading: "Payment Could Not Be Completed",
      summaryLine: `Online payment for order ${input.orderNumber} was not completed. You may retry payment from your order page while stock remains reserved.`,
      details: [
        { label: "Order Number", value: input.orderNumber },
        { label: "Details", value: input.reason || "Payment was cancelled or declined." },
      ],
    });
  }

  async notifyOrderShipped(input: {
    orderId: string;
    orderNumber: string;
    recipientEmail: string;
    recipientName: string;
    courierName?: string | null;
    trackingNumber?: string | null;
    trackingUrl?: string | null;
  }) {
    const details = [{ label: "Order Number", value: input.orderNumber }];
    if (input.courierName) details.push({ label: "Courier", value: input.courierName });
    if (input.trackingNumber)
      details.push({ label: "Tracking Number", value: input.trackingNumber });
    if (input.trackingUrl) details.push({ label: "Tracking Link", value: input.trackingUrl });

    return this.dispatchOnce({
      dedupeKey: `order:${input.orderId}:shipped`,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      category: "order_shipped",
      subject: `Order ${input.orderNumber} Shipped — SASA Ayurveda`,
      heading: "Your Order Has Been Shipped",
      summaryLine: `Good news! Your order ${input.orderNumber} has been dispatched.`,
      details,
    });
  }

  async notifyOrderDelivered(input: {
    orderId: string;
    orderNumber: string;
    recipientEmail: string;
    recipientName: string;
  }) {
    return this.dispatchOnce({
      dedupeKey: `order:${input.orderId}:delivered`,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      category: "order_delivered",
      subject: `Order ${input.orderNumber} Delivered — SASA Ayurveda`,
      heading: "Your Order Has Been Delivered",
      summaryLine: `Order ${input.orderNumber} has been marked delivered. Thank you for choosing SASA Ayurveda.`,
      details: [{ label: "Order Number", value: input.orderNumber }],
    });
  }

  async notifyOrderCancelled(input: {
    orderId: string;
    orderNumber: string;
    recipientEmail: string;
    recipientName: string;
    reason: string;
  }) {
    return this.dispatchOnce({
      dedupeKey: `order:${input.orderId}:cancelled`,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      category: "order_cancelled",
      subject: `Order ${input.orderNumber} Cancelled — SASA Ayurveda`,
      heading: "Order Cancelled",
      summaryLine: `Your order ${input.orderNumber} has been cancelled.`,
      details: [
        { label: "Order Number", value: input.orderNumber },
        { label: "Reason", value: input.reason },
      ],
    });
  }

  async notifyRefundRecorded(input: {
    orderId: string;
    refundId: string;
    orderNumber: string;
    recipientEmail: string;
    recipientName: string;
    amountPaise: number;
    status: string;
    reason: string;
  }) {
    return this.dispatchOnce({
      dedupeKey: `order:${input.orderId}:refund:${input.refundId}:${input.status}`,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      category: "refund_updated",
      subject: `Refund Update for Order ${input.orderNumber} — SASA Ayurveda`,
      heading: "Refund Status Updated",
      summaryLine: `A refund update has been recorded for your order ${input.orderNumber}.`,
      details: [
        { label: "Order Number", value: input.orderNumber },
        { label: "Refund Amount", value: formatInrFromPaise(input.amountPaise) },
        { label: "Status", value: input.status },
        { label: "Reason", value: input.reason },
      ],
    });
  }
}

export const defaultOrderNotificationService = new OrderNotificationService();
