/**
 * Integer paise monetary utilities (TRD Section 01 / ADR-004).
 * All persisted and computed currency amounts use whole integer paise
 * (e.g., ₹799.00 = 79900) to avoid floating-point rounding drift.
 */

export function assertNonNegativePaise(amountPaise: number, label = "amount"): number {
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer in paise.`);
  }
  return amountPaise;
}

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees) || rupees < 0) {
    throw new RangeError("Rupee amount must be a finite non-negative number.");
  }
  return Math.round(rupees * 100);
}

export function formatInrFromPaise(
  amountPaise: number,
  options: { showDecimals?: boolean } = {},
): string {
  assertNonNegativePaise(amountPaise, "amountPaise");
  const rupees = amountPaise / 100;
  const showDecimals = options.showDecimals ?? amountPaise % 100 !== 0;

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(rupees);
}

export function calculateDiscountPercent(
  mrpPaise: number,
  sellingPricePaise: number,
): number {
  assertNonNegativePaise(mrpPaise, "mrpPaise");
  assertNonNegativePaise(sellingPricePaise, "sellingPricePaise");
  if (mrpPaise === 0 || sellingPricePaise >= mrpPaise) {
    return 0;
  }
  return Math.round(((mrpPaise - sellingPricePaise) / mrpPaise) * 100);
}
