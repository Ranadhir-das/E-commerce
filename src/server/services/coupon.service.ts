import { assertNonNegativePaise, formatInrFromPaise } from "@/lib/money";

export interface CouponRecordLike {
  id: string;
  code: string;
  description: string | null;
  discountType: "PERCENTAGE" | "FIXED";
  discountValue: number;
  maxDiscountPaise: number | null;
  minOrderPaise: number;
  maxUses: number | null;
  usedCount: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
}

export type CouponEvaluationResult =
  | {
      valid: true;
      discountPaise: number;
      code: string;
    }
  | {
      valid: false;
      code: string;
      reasonCode:
        | "COUPON_INACTIVE"
        | "COUPON_NOT_STARTED"
        | "COUPON_EXPIRED"
        | "COUPON_USAGE_EXHAUSTED"
        | "COUPON_MIN_ORDER_NOT_MET"
        | "COUPON_EMPTY_CART";
      message: string;
    };

/**
 * Pure server-side coupon evaluation engine (integer paise).
 * NOTE: Does NOT increment `usedCount` or permanently redeem the coupon.
 * Atomic redemption happens strictly during Gate F order creation.
 */
export function evaluateCouponForSubtotal(
  coupon: CouponRecordLike,
  subtotalPaise: number,
  now: Date = new Date(),
): CouponEvaluationResult {
  assertNonNegativePaise(subtotalPaise, "subtotalPaise");

  if (!coupon.isActive) {
    return {
      valid: false,
      code: coupon.code,
      reasonCode: "COUPON_INACTIVE",
      message: `Coupon "${coupon.code}" is currently inactive.`,
    };
  }

  if (coupon.startsAt && coupon.startsAt.getTime() > now.getTime()) {
    return {
      valid: false,
      code: coupon.code,
      reasonCode: "COUPON_NOT_STARTED",
      message: `Coupon "${coupon.code}" is not active yet.`,
    };
  }

  if (coupon.expiresAt && coupon.expiresAt.getTime() <= now.getTime()) {
    return {
      valid: false,
      code: coupon.code,
      reasonCode: "COUPON_EXPIRED",
      message: `Coupon "${coupon.code}" has expired.`,
    };
  }

  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return {
      valid: false,
      code: coupon.code,
      reasonCode: "COUPON_USAGE_EXHAUSTED",
      message: `Coupon "${coupon.code}" has reached its redemption limit.`,
    };
  }

  if (subtotalPaise <= 0) {
    return {
      valid: false,
      code: coupon.code,
      reasonCode: "COUPON_EMPTY_CART",
      message: "Add available items to your cart before applying a coupon.",
    };
  }

  if (subtotalPaise < coupon.minOrderPaise) {
    const shortfall = coupon.minOrderPaise - subtotalPaise;
    return {
      valid: false,
      code: coupon.code,
      reasonCode: "COUPON_MIN_ORDER_NOT_MET",
      message: `Add ${formatInrFromPaise(shortfall)} more to meet the ${formatInrFromPaise(coupon.minOrderPaise)} minimum subtotal for "${coupon.code}".`,
    };
  }

  let discountPaise = 0;
  if (coupon.discountType === "PERCENTAGE") {
    // discountValue stored in basis points (e.g. 1000 = 10.00%)
    discountPaise = Math.floor((subtotalPaise * coupon.discountValue) / 10000);
    if (coupon.maxDiscountPaise !== null) {
      discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
    }
  } else {
    discountPaise = coupon.discountValue;
  }

  discountPaise = Math.max(0, Math.min(discountPaise, subtotalPaise));

  return {
    valid: true,
    code: coupon.code,
    discountPaise,
  };
}
