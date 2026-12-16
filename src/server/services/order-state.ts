import type {
  OrderFulfilmentStatus,
  OrderPaymentStatus,
  OrderReconciliationStatus,
  PaymentMethod,
} from "@/generated/prisma/client";

/**
 * Approved TRD 6-stage fulfilment workflow:
 * PLACED -> CONFIRMED -> PACKED -> SHIPPED -> OUT_FOR_DELIVERY -> DELIVERED
 * Plus controlled pre-shipment CANCELLED and post-delivery RETURNED via return workflow.
 */
export const FULFILMENT_ALLOWED_NEXT: Record<
  OrderFulfilmentStatus,
  readonly OrderFulfilmentStatus[]
> = {
  PLACED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PACKED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: ["RETURNED"],
  CANCELLED: [],
  RETURNED: [],
};

export interface FulfilmentTransitionCheckInput {
  currentFulfilmentStatus: OrderFulfilmentStatus;
  targetFulfilmentStatus: OrderFulfilmentStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: OrderPaymentStatus;
  reconciliationStatus: OrderReconciliationStatus;
}

export type FulfilmentTransitionResult =
  | { allowed: true }
  | { allowed: false; code: string; message: string };

/**
 * Centralized state-machine validator for admin fulfilment transitions.
 * Strictly forbids:
 * - Skipping or reversing lifecycle stages
 * - Shipping/confirming an unpaid online order
 * - Fulfilling an order flagged for reconciliation review
 * - Reopening a cancelled/returned order
 * - Cancelling a delivered/shipped order via standard transitions
 */
export function validateAdminFulfilmentTransition(
  input: FulfilmentTransitionCheckInput,
): FulfilmentTransitionResult {
  const {
    currentFulfilmentStatus,
    targetFulfilmentStatus,
    paymentMethod,
    paymentStatus,
    reconciliationStatus,
  } = input;

  if (currentFulfilmentStatus === targetFulfilmentStatus) {
    return {
      allowed: false,
      code: "NOOP_STATUS_TRANSITION",
      message: `Order is already in ${currentFulfilmentStatus} status.`,
    };
  }

  if (currentFulfilmentStatus === "CANCELLED" || currentFulfilmentStatus === "RETURNED") {
    return {
      allowed: false,
      code: "ORDER_TERMINAL_STATE",
      message: `Orders in ${currentFulfilmentStatus} status cannot be transitioned through standard fulfilment.`,
    };
  }

  if (targetFulfilmentStatus === "CANCELLED") {
    return {
      allowed: false,
      code: "USE_CANCELLATION_WORKFLOW",
      message: "Use the dedicated cancellation endpoint to cancel an eligible order.",
    };
  }

  if (targetFulfilmentStatus === "RETURNED") {
    return {
      allowed: false,
      code: "USE_RETURN_WORKFLOW",
      message: "Orders can only transition to RETURNED via an approved return request.",
    };
  }

  const allowedNext = FULFILMENT_ALLOWED_NEXT[currentFulfilmentStatus];
  if (!allowedNext.includes(targetFulfilmentStatus)) {
    return {
      allowed: false,
      code: "INVALID_FULFILMENT_TRANSITION",
      message: `Cannot transition order directly from ${currentFulfilmentStatus} to ${targetFulfilmentStatus}.`,
    };
  }

  if (reconciliationStatus !== "NORMAL") {
    return {
      allowed: false,
      code: "RECONCILIATION_HOLD",
      message: `Order requires manual reconciliation (${reconciliationStatus}) before fulfilment can advance.`,
    };
  }

  // Online orders MUST have CAPTURED payment before advancing past PLACED
  if (paymentMethod === "RAZORPAY") {
    const paidEnough =
      paymentStatus === "CAPTURED" || paymentStatus === "PARTIALLY_REFUNDED";
    if (!paidEnough) {
      return {
        allowed: false,
        code: "UNPAID_ONLINE_ORDER",
        message:
          "Online order payment has not been captured. Unpaid or merely authorized orders cannot be confirmed or shipped.",
      };
    }
  } else if (paymentMethod === "COD") {
    if (paymentStatus === "COD_FAILED" || paymentStatus === "FAILED") {
      return {
        allowed: false,
        code: "COD_PAYMENT_FAILED",
        message: "COD order marked payment-failed cannot advance in fulfilment.",
      };
    }
  }

  return { allowed: true };
}

export function canCustomerCancelOrder(
  order: {
    fulfilmentStatus: OrderFulfilmentStatus;
    placedAt: Date;
  },
  cancellationWindowHours: number,
  now: Date = new Date(),
): boolean {
  if (
    order.fulfilmentStatus !== "PLACED" &&
    order.fulfilmentStatus !== "CONFIRMED"
  ) {
    return false;
  }
  if (cancellationWindowHours > 0) {
    const windowMs = cancellationWindowHours * 60 * 60 * 1000;
    if (now.getTime() - order.placedAt.getTime() > windowMs) {
      return false;
    }
  }
  return true;
}

export function canAdminCancelOrder(order: {
  fulfilmentStatus: OrderFulfilmentStatus;
}): boolean {
  return (
    order.fulfilmentStatus === "PLACED" ||
    order.fulfilmentStatus === "CONFIRMED" ||
    order.fulfilmentStatus === "PACKED"
  );
}

export function canCustomerRequestReturn(
  order: {
    fulfilmentStatus: OrderFulfilmentStatus;
    deliveredAt: Date | null;
  },
  returnWindowDays: number,
  now: Date = new Date(),
): boolean {
  if (order.fulfilmentStatus !== "DELIVERED" || !order.deliveredAt) {
    return false;
  }
  if (returnWindowDays <= 0) {
    return false;
  }
  const windowMs = returnWindowDays * 24 * 60 * 60 * 1000;
  return now.getTime() - order.deliveredAt.getTime() <= windowMs;
}

export function canRetryOnlinePayment(order: {
  paymentMethod: PaymentMethod;
  paymentStatus: OrderPaymentStatus;
  fulfilmentStatus: OrderFulfilmentStatus;
}): boolean {
  return (
    order.paymentMethod === "RAZORPAY" &&
    order.fulfilmentStatus === "PLACED" &&
    (order.paymentStatus === "PENDING" || order.paymentStatus === "FAILED")
  );
}

/**
 * Validates tracking URLs strictly to https:// origins to prevent XSS/phishing links.
 */
export function sanitizeTrackingUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || !parsed.hostname) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export const FULFILMENT_STAGE_ORDER: readonly OrderFulfilmentStatus[] = [
  "PLACED",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export function formatFulfilmentLabel(status: OrderFulfilmentStatus): string {
  switch (status) {
    case "PLACED":
      return "Order Placed";
    case "CONFIRMED":
      return "Confirmed";
    case "PACKED":
      return "Packed";
    case "SHIPPED":
      return "Shipped";
    case "OUT_FOR_DELIVERY":
      return "Out for Delivery";
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
    case "RETURNED":
      return "Returned";
  }
}

export function formatPaymentStatusLabel(status: OrderPaymentStatus): string {
  switch (status) {
    case "PENDING":
      return "Payment Pending";
    case "AWAITING_COD":
      return "Cash on Delivery (Pending Collection)";
    case "AUTHORIZED":
      return "Authorized (Awaiting Capture)";
    case "CAPTURED":
      return "Paid";
    case "FAILED":
      return "Payment Failed";
    case "PARTIALLY_REFUNDED":
      return "Partially Refunded";
    case "REFUNDED":
      return "Refunded";
    case "COD_FAILED":
      return "COD Collection Failed";
  }
}
