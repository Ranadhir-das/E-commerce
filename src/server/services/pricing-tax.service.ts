import type { PaymentMethod, TaxMode } from "@/generated/prisma/client";
import { assertNonNegativePaise, formatInrFromPaise } from "@/lib/money";

export interface PricingLineInput {
  id: string;
  unitPricePaise: number;
  mrpPaise: number;
  quantity: number;
  gstRateBps: number;
}

export interface PricingTaxSettings {
  sellerState: string;
  taxMode: TaxMode;
  defaultGstRateBps: number;
  flatShippingPaise: number;
  freeShippingThresholdPaise: number;
  codEnabled: boolean;
  codMinOrderPaise: number;
  codMaxOrderPaise: number | null;
  codFeePaise: number;
  serviceableStates: readonly string[];
  serviceablePinPrefixes: readonly string[];
}

export interface ComputedPricingLine {
  id: string;
  gstRateBps: number;
  quantity: number;
  lineMrpPaise: number;
  lineSubtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotalPaise: number;
}

export interface ComputedOrderPricing {
  lines: ComputedPricingLine[];
  mrpSubtotalPaise: number;
  subtotalPaise: number;
  productSavingsPaise: number;
  discountPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxMode: TaxMode;
  isIntrastate: boolean;
  totalPaise: number;
  serviceable: boolean;
  serviceabilityMessage: string | null;
  codEligible: boolean;
  codIneligibleReason: string | null;
}

export const INDIAN_GST_STATE_CODE_MAP: Record<string, string> = {
  "01": "jammu and kashmir",
  "02": "himachal pradesh",
  "03": "punjab",
  "04": "chandigarh",
  "05": "uttarakhand",
  "06": "haryana",
  "07": "delhi",
  "08": "rajasthan",
  "09": "uttar pradesh",
  "10": "bihar",
  "11": "sikkim",
  "12": "arunachal pradesh",
  "13": "nagaland",
  "14": "manipur",
  "15": "mizoram",
  "16": "tripura",
  "17": "meghalaya",
  "18": "assam",
  "19": "west bengal",
  "20": "jharkhand",
  "21": "odisha",
  "22": "chhattisgarh",
  "23": "madhya pradesh",
  "24": "gujarat",
  "26": "dadra and nagar haveli and daman and diu",
  "27": "maharashtra",
  "29": "karnataka",
  "30": "goa",
  "31": "lakshadweep",
  "32": "kerala",
  "33": "tamil nadu",
  "34": "puducherry",
  "35": "andaman and nicobar islands",
  "36": "telangana",
  "37": "andhra pradesh",
  "38": "ladakh",
  mp: "madhya pradesh",
  mh: "maharashtra",
  dl: "delhi",
  up: "uttar pradesh",
  ka: "karnataka",
  tn: "tamil nadu",
  gj: "gujarat",
  rj: "rajasthan",
  wb: "west bengal",
};

export function normalizeIndianState(state: string | null | undefined): string {
  const cleaned = (state ?? "")
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, " ")
    .trim();
  return INDIAN_GST_STATE_CODE_MAP[cleaned] ?? cleaned;
}

export function resolveSellerStateDisplayName(
  sellerStateCode: string | null | undefined,
): string {
  if (!sellerStateCode || !sellerStateCode.trim()) {
    return "Madhya Pradesh";
  }
  const normalized = normalizeIndianState(sellerStateCode);
  return normalized
    .split(" ")
    .map((w) => (w ? `${w[0]!.toUpperCase()}${w.slice(1)}` : ""))
    .join(" ");
}

export function checkAddressServiceability(
  address: { state: string; postalCode: string; country: string } | null,
  settings: Pick<PricingTaxSettings, "serviceableStates" | "serviceablePinPrefixes">,
): { serviceable: boolean; message: string | null } {
  if (!address) {
    return {
      serviceable: false,
      message: "Select or add a delivery address to calculate shipping and check serviceability.",
    };
  }

  const normalizedCountry = address.country.trim().toLowerCase();
  if (normalizedCountry !== "india" && normalizedCountry !== "in") {
    return {
      serviceable: false,
      message: "Currently delivery is available only within India.",
    };
  }

  if (!/^[0-9]{6}$/.test(address.postalCode.trim())) {
    return {
      serviceable: false,
      message: "Enter a valid 6-digit Indian PIN code.",
    };
  }

  if (settings.serviceableStates.length > 0) {
    const normalizedTarget = normalizeIndianState(address.state);
    const allowedSet = new Set(
      settings.serviceableStates.map((s) => normalizeIndianState(s)),
    );
    if (!allowedSet.has(normalizedTarget)) {
      return {
        serviceable: false,
        message: `Delivery to ${address.state} is not currently enabled in store shipping settings.`,
      };
    }
  }

  if (settings.serviceablePinPrefixes.length > 0) {
    const pin = address.postalCode.trim();
    const matched = settings.serviceablePinPrefixes.some((prefix) =>
      pin.startsWith(prefix.trim()),
    );
    if (!matched) {
      return {
        serviceable: false,
        message: `PIN code ${pin} is outside the currently configured serviceable PIN prefixes.`,
      };
    }
  }

  return { serviceable: true, message: null };
}

export function checkCodEligibility(
  merchandiseNetPaise: number,
  settings: Pick<
    PricingTaxSettings,
    "codEnabled" | "codMinOrderPaise" | "codMaxOrderPaise"
  >,
): { eligible: boolean; reason: string | null } {
  if (!settings.codEnabled) {
    return {
      eligible: false,
      reason: "Cash on Delivery is currently disabled in store settings.",
    };
  }
  if (merchandiseNetPaise < settings.codMinOrderPaise) {
    return {
      eligible: false,
      reason: `Cash on Delivery is available for orders of ${formatInrFromPaise(settings.codMinOrderPaise)} or above.`,
    };
  }
  if (
    settings.codMaxOrderPaise !== null &&
    merchandiseNetPaise > settings.codMaxOrderPaise
  ) {
    return {
      eligible: false,
      reason: `Cash on Delivery is limited to orders up to ${formatInrFromPaise(settings.codMaxOrderPaise)}. Please use online payment.`,
    };
  }
  return { eligible: true, reason: null };
}

/**
 * Deterministic proportional discount allocator in integer paise using the
 * largest-remainder method so `sum(allocated) === totalDiscountPaise` ALWAYS
 * with zero 1-paise rounding drift and `allocated[i] <= lineSubtotal[i]`.
 */
export function allocateDiscountProportionally(
  lineSubtotalsPaise: readonly number[],
  totalDiscountPaise: number,
): number[] {
  assertNonNegativePaise(totalDiscountPaise, "totalDiscountPaise");
  const subtotalSum = lineSubtotalsPaise.reduce((acc, v) => acc + v, 0);
  if (subtotalSum <= 0 || totalDiscountPaise <= 0) {
    return lineSubtotalsPaise.map(() => 0);
  }

  const cappedTotal = Math.min(totalDiscountPaise, subtotalSum);

  const exactShares = lineSubtotalsPaise.map((lineSub, index) => {
    const numerator = lineSub * cappedTotal;
    const floorShare = Math.min(lineSub, Math.floor(numerator / subtotalSum));
    const remainder = numerator % subtotalSum;
    return { index, lineSub, floorShare, remainder };
  });

  const allocated = exactShares.map((s) => s.floorShare);
  let remaining =
    cappedTotal - allocated.reduce((acc, value) => acc + value, 0);

  if (remaining > 0) {
    const order = [...exactShares].sort((a, b) => {
      if (b.remainder !== a.remainder) return b.remainder - a.remainder;
      if (b.lineSub !== a.lineSub) return b.lineSub - a.lineSub;
      return a.index - b.index;
    });
    for (const candidate of order) {
      if (remaining <= 0) break;
      const currentAllocated = allocated[candidate.index] ?? 0;
      const room = candidate.lineSub - currentAllocated;
      if (room > 0) {
        const add = Math.min(room, remaining);
        allocated[candidate.index] = currentAllocated + add;
        remaining -= add;
      }
    }
  }

  return allocated;
}

/**
 * Pure deterministic server-authoritative order pricing & GST engine.
 * All monetary amounts are strictly non-negative integer paise.
 */
export function calculateAuthoritativeOrderPricing(input: {
  items: readonly PricingLineInput[];
  couponDiscountPaise: number;
  shippingAddress: { state: string; postalCode: string; country: string } | null;
  paymentMethod: PaymentMethod;
  settings: PricingTaxSettings;
}): ComputedOrderPricing {
  const { items, shippingAddress, paymentMethod, settings } = input;
  const lineSubtotals = items.map((item) => {
    assertNonNegativePaise(item.unitPricePaise, "unitPricePaise");
    assertNonNegativePaise(item.mrpPaise, "mrpPaise");
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new RangeError("Item quantity must be a positive integer.");
    }
    return item.unitPricePaise * item.quantity;
  });

  const mrpSubtotalPaise = items.reduce(
    (sum, item) => sum + item.mrpPaise * item.quantity,
    0,
  );
  const subtotalPaise = lineSubtotals.reduce((sum, v) => sum + v, 0);
  const productSavingsPaise = Math.max(0, mrpSubtotalPaise - subtotalPaise);

  const safeCouponDiscount = Math.max(
    0,
    Math.min(Math.floor(input.couponDiscountPaise), subtotalPaise),
  );
  const lineDiscounts = allocateDiscountProportionally(
    lineSubtotals,
    safeCouponDiscount,
  );
  const discountPaise = lineDiscounts.reduce((sum, v) => sum + v, 0);

  const isIntrastate =
    shippingAddress !== null &&
    normalizeIndianState(settings.sellerState) !== "" &&
    normalizeIndianState(settings.sellerState) ===
      normalizeIndianState(shippingAddress.state);

  const lines: ComputedPricingLine[] = items.map((item, idx) => {
    const lineMrpPaise = item.mrpPaise * item.quantity;
    const lineSubtotalPaise = lineSubtotals[idx] ?? 0;
    const lineDiscount = lineDiscounts[idx] ?? 0;
    const netAfterDiscount = lineSubtotalPaise - lineDiscount;
    const effectiveGstRateBps =
      item.gstRateBps > 0 ? item.gstRateBps : settings.defaultGstRateBps;

    let taxablePaise: number;
    let taxPaise: number;
    let lineTotalPaise: number;

    if (effectiveGstRateBps <= 0) {
      taxablePaise = netAfterDiscount;
      taxPaise = 0;
      lineTotalPaise = netAfterDiscount;
    } else if (settings.taxMode === "INCLUSIVE") {
      taxablePaise = Math.round(
        (netAfterDiscount * 10000) / (10000 + effectiveGstRateBps),
      );
      taxPaise = Math.max(0, netAfterDiscount - taxablePaise);
      lineTotalPaise = netAfterDiscount;
    } else {
      // EXCLUSIVE
      taxablePaise = netAfterDiscount;
      taxPaise = Math.round((netAfterDiscount * effectiveGstRateBps) / 10000);
      lineTotalPaise = taxablePaise + taxPaise;
    }

    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;

    if (taxPaise > 0) {
      if (isIntrastate) {
        cgstPaise = Math.floor(taxPaise / 2);
        sgstPaise = taxPaise - cgstPaise;
      } else {
        igstPaise = taxPaise;
      }
    }

    return {
      id: item.id,
      gstRateBps: effectiveGstRateBps,
      quantity: item.quantity,
      lineMrpPaise,
      lineSubtotalPaise,
      discountPaise: lineDiscount,
      taxablePaise,
      taxPaise,
      cgstPaise,
      sgstPaise,
      igstPaise,
      lineTotalPaise,
    };
  });

  const taxablePaise = lines.reduce((sum, l) => sum + l.taxablePaise, 0);
  const taxPaise = lines.reduce((sum, l) => sum + l.taxPaise, 0);
  const cgstPaise = lines.reduce((sum, l) => sum + l.cgstPaise, 0);
  const sgstPaise = lines.reduce((sum, l) => sum + l.sgstPaise, 0);
  const igstPaise = lines.reduce((sum, l) => sum + l.igstPaise, 0);
  const linesTotalPaise = lines.reduce((sum, l) => sum + l.lineTotalPaise, 0);

  const merchandiseNetPaise = Math.max(0, subtotalPaise - discountPaise);
  const serviceability = checkAddressServiceability(shippingAddress, settings);
  const codCheck = checkCodEligibility(merchandiseNetPaise, settings);

  const shippingPaise =
    subtotalPaise <= 0
      ? 0
      : settings.freeShippingThresholdPaise > 0 &&
          merchandiseNetPaise >= settings.freeShippingThresholdPaise
        ? 0
        : settings.flatShippingPaise;

  const codFeePaise =
    paymentMethod === "COD" && subtotalPaise > 0 ? settings.codFeePaise : 0;

  const totalPaise = linesTotalPaise + shippingPaise + codFeePaise;

  return {
    lines,
    mrpSubtotalPaise,
    subtotalPaise,
    productSavingsPaise,
    discountPaise,
    shippingPaise,
    codFeePaise,
    taxablePaise,
    taxPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    taxMode: settings.taxMode,
    isIntrastate,
    totalPaise,
    serviceable: serviceability.serviceable,
    serviceabilityMessage: serviceability.message,
    codEligible: codCheck.eligible,
    codIneligibleReason: codCheck.reason,
  };
}
