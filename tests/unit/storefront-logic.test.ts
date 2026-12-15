import { describe, expect, it } from "vitest";
import {
  evaluateCouponForSubtotal,
  type CouponRecordLike,
} from "@/server/services/coupon.service";
import {
  FALLBACK_PRODUCT_IMAGE_URL,
  isSafeMediaUrl,
  sanitizeProductImageUrl,
} from "@/lib/media-url";
import {
  assertSafeSeedEnvironment,
  SeedGuardError,
} from "@/server/db/seed-fixtures";
import {
  cartCouponSchema,
  cartItemAddSchema,
  cartItemUpdateSchema,
  productListQuerySchema,
} from "@/server/validation/storefront";

function makeCoupon(overrides: Partial<CouponRecordLike> = {}): CouponRecordLike {
  const now = new Date("2026-12-15T06:00:00Z");
  return {
    id: "11111111-1111-4111-8111-111111111111",
    code: "WELCOME10",
    description: "10% off",
    discountType: "PERCENTAGE",
    discountValue: 1000, // 10%
    maxDiscountPaise: 30000, // ₹300 cap
    minOrderPaise: 50000, // ₹500 min
    maxUses: 100,
    usedCount: 5,
    startsAt: new Date(now.getTime() - 86_400_000),
    expiresAt: new Date(now.getTime() + 86_400_000 * 30),
    isActive: true,
    ...overrides,
  };
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const lum = (hex: string) => {
    const clean = hex.replace("#", "");
    const rgb = [0, 2, 4].map((i) => Number.parseInt(clean.slice(i, i + 2), 16) / 255);
    const lin = rgb.map((c) =>
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
    );
    return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
  };
  const l1 = lum(fgHex);
  const l2 = lum(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("Gate C Unit Suite — Coupons, Validation, Media Safety, Seed Guard & Luxury WCAG", () => {
  const now = new Date("2026-12-15T06:00:00Z");

  it("evaluates percentage & fixed coupons accurately in integer paise with caps and bounds", () => {
    const pct = evaluateCouponForSubtotal(makeCoupon(), 79900, now);
    expect(pct).toEqual({ valid: true, discountPaise: 7990, code: "WELCOME10" });

    // Respects maxDiscountPaise cap (10% of ₹5,000 = ₹500, capped at ₹300)
    const capped = evaluateCouponForSubtotal(makeCoupon(), 500000, now);
    expect(capped).toEqual({ valid: true, discountPaise: 30000, code: "WELCOME10" });

    // Fixed coupon discount cannot exceed subtotal
    const fixedCoupon = makeCoupon({
      code: "FLAT150",
      discountType: "FIXED",
      discountValue: 15000,
      maxDiscountPaise: null,
      minOrderPaise: 0,
    });
    expect(evaluateCouponForSubtotal(fixedCoupon, 100000, now)).toEqual({
      valid: true,
      discountPaise: 15000,
      code: "FLAT150",
    });
    expect(evaluateCouponForSubtotal(fixedCoupon, 10000, now)).toEqual({
      valid: true,
      discountPaise: 10000,
      code: "FLAT150",
    });
  });

  it("rejects inactive, not-yet-started, expired, exhausted, and below-minimum coupons with actionable reasons", () => {
    const inactive = evaluateCouponForSubtotal(
      makeCoupon({ isActive: false }),
      100000,
      now,
    );
    expect(inactive.valid).toBe(false);
    if (!inactive.valid) expect(inactive.reasonCode).toBe("COUPON_INACTIVE");

    const future = evaluateCouponForSubtotal(
      makeCoupon({ startsAt: new Date(now.getTime() + 3600_000) }),
      100000,
      now,
    );
    expect(future.valid).toBe(false);
    if (!future.valid) expect(future.reasonCode).toBe("COUPON_NOT_STARTED");

    const expired = evaluateCouponForSubtotal(
      makeCoupon({ expiresAt: new Date(now.getTime() - 1000) }),
      100000,
      now,
    );
    expect(expired.valid).toBe(false);
    if (!expired.valid) expect(expired.reasonCode).toBe("COUPON_EXPIRED");

    const exhausted = evaluateCouponForSubtotal(
      makeCoupon({ maxUses: 5, usedCount: 5 }),
      100000,
      now,
    );
    expect(exhausted.valid).toBe(false);
    if (!exhausted.valid) expect(exhausted.reasonCode).toBe("COUPON_USAGE_EXHAUSTED");

    const belowMin = evaluateCouponForSubtotal(
      makeCoupon({ minOrderPaise: 100000 }),
      79900,
      now,
    );
    expect(belowMin.valid).toBe(false);
    if (!belowMin.valid) {
      expect(belowMin.reasonCode).toBe("COUPON_MIN_ORDER_NOT_MET");
      expect(belowMin.message).toContain("₹201");
    }
  });

  it("blocks unsafe product media URLs (XSS/protocol tricks) and allows safe relative/HTTPS paths", () => {
    expect(isSafeMediaUrl("/images/catalogue/amber-apothecary-bottle.svg")).toBe(true);
    expect(isSafeMediaUrl("https://cdn.sasaayurveda.com/photo.webp")).toBe(true);

    expect(isSafeMediaUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeMediaUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeMediaUrl("//evil.example/payload.svg")).toBe(false);
    expect(isSafeMediaUrl("http://insecure.example/photo.jpg")).toBe(false);
    expect(isSafeMediaUrl("/images\\..\\secret")).toBe(false);

    expect(sanitizeProductImageUrl("javascript:alert(1)")).toBe(
      FALLBACK_PRODUCT_IMAGE_URL,
    );
  });

  it("strictly guards development/test seed execution from production or non-local databases", () => {
    expect(() =>
      assertSafeSeedEnvironment(
        "postgresql://user:pass@127.0.0.1:5433/sasa_ayurveda_dev",
        "production",
      ),
    ).toThrow(SeedGuardError);

    expect(() =>
      assertSafeSeedEnvironment(
        "postgresql://user:pass@remote-db.example.com:5432/sasa_ayurveda_dev",
        "development",
      ),
    ).toThrow(SeedGuardError);

    expect(() =>
      assertSafeSeedEnvironment(
        "postgresql://user:pass@127.0.0.1:5433/sasa_ayurveda_prod",
        "development",
      ),
    ).toThrow(SeedGuardError);

    expect(
      assertSafeSeedEnvironment(
        "postgresql://user:pass@127.0.0.1:5433/sasa_ayurveda_dev",
        "development",
      ).pathname,
    ).toBe("/sasa_ayurveda_dev");
  });

  it("rejects tampered client pricing fields and invalid quantities via strict Zod validation", () => {
    const validUuid = "11111111-1111-4111-8111-111111111111";

    // Rejects extra client-submitted price/discount tampering fields!
    const tampered = cartItemAddSchema.safeParse({
      variantId: validUuid,
      quantity: 1,
      pricePaise: 1,
      discountPaise: 99900,
    });
    expect(tampered.success).toBe(false);

    // Rejects 0, negative, float, and >10 quantities
    expect(cartItemAddSchema.safeParse({ variantId: validUuid, quantity: 0 }).success).toBe(false);
    expect(cartItemAddSchema.safeParse({ variantId: validUuid, quantity: -2 }).success).toBe(false);
    expect(cartItemAddSchema.safeParse({ variantId: validUuid, quantity: 1.5 }).success).toBe(false);
    expect(cartItemAddSchema.safeParse({ variantId: validUuid, quantity: 11 }).success).toBe(false);

    // Update allows 0 (delete) through 10
    expect(cartItemUpdateSchema.safeParse({ quantity: 0 }).success).toBe(true);
    expect(cartItemUpdateSchema.safeParse({ quantity: 11 }).success).toBe(false);

    // Coupon normalization & query limits
    const couponParsed = cartCouponSchema.parse({ code: " welcome10 " });
    expect(couponParsed.code).toBe("WELCOME10");

    const queryParsed = productListQuerySchema.parse({
      q: "  Triphala ",
      sort: "price_asc",
      inStock: "true",
      page: "2",
      limit: "12",
    });
    expect(queryParsed.q).toBe("Triphala");
    expect(queryParsed.inStock).toBe(true);
    expect(queryParsed.page).toBe(2);
    expect(queryParsed.limit).toBe(12);
  });

  it("verifies WCAG 2.1 AA (>= 4.5:1) contrast on revised Botanical Luxury palette tokens", () => {
    const luxuryPairs = [
      { label: "Dark Ink on Warm Ivory", fg: "#202820", bg: "#FAF7EF" },
      { label: "Dark Ink on Stone Cream", fg: "#202820", bg: "#F2ECE0" },
      { label: "Muted Ink on Warm Ivory", fg: "#4F584F", bg: "#FAF7EF" },
      { label: "Muted Ink on Stone Cream", fg: "#4F584F", bg: "#F2ECE0" },
      { label: "Warm Ivory on Deep Forest", fg: "#FAF7EF", bg: "#12372A" },
      { label: "Light Gold on Deep Forest", fg: "#E8D09B", bg: "#12372A" },
      { label: "Muted Sage on Footer Forest", fg: "#D6E1DB", bg: "#0D291F" },
      { label: "Herbal Text on Warm Ivory", fg: "#355838", bg: "#FAF7EF" },
      { label: "Dark Gold Text on Warm Ivory", fg: "#73571E", bg: "#FAF7EF" },
    ];

    for (const pair of luxuryPairs) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(
        ratio,
        `${pair.label} (${pair.fg} on ${pair.bg}) ratio=${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
