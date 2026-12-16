import { describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";
import { sanitizeAuditMetadata } from "@/server/services/audit.service";
import { parseCsvRecords } from "@/server/services/csv-import.service";
import { detectAllowedImageMagicBytes } from "@/server/services/media.service";
import {
  assertValidStorageKey,
  LocalDiskMediaStorageAdapter,
} from "@/server/storage/media-storage";
import {
  adminBannerSchema,
  adminCouponSchema,
  adminCustomerStatusSchema,
  adminStoreSettingsSchema,
  adminTestimonialSchema,
  adminVariantCreateSchema,
  RESERVED_SYSTEM_SLUGS,
} from "@/server/validation/admin";

describe("Gate E Unit & Security Controls", () => {
  it("validates image magic bytes and rejects SVG, HTML, JS, EXE, PDF, and short buffers", () => {
    const validJpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validWebp = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "binary");

    expect(detectAllowedImageMagicBytes(validJpeg)).toBe("jpeg");
    expect(detectAllowedImageMagicBytes(validPng)).toBe("png");
    expect(detectAllowedImageMagicBytes(validWebp)).toBe("webp");

    // Malicious / unsupported payloads disguised with arbitrary extensions
    expect(
      detectAllowedImageMagicBytes(
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      ),
    ).toBeNull();
    expect(
      detectAllowedImageMagicBytes(Buffer.from("<!DOCTYPE html><html><script>x</script></html>")),
    ).toBeNull();
    expect(detectAllowedImageMagicBytes(Buffer.from("MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00"))).toBeNull();
    expect(detectAllowedImageMagicBytes(Buffer.from("%PDF-1.7\n1 0 obj"))).toBeNull();
    expect(detectAllowedImageMagicBytes(Buffer.from("tiny"))).toBeNull();
  });

  it("enforces strict UUID media storage keys and blocks path traversal attempts", async () => {
    const validKey = "2026/12/a1b2c3d4-e5f6-4a7b-8c9d-0123456789ab.webp";
    expect(assertValidStorageKey(validKey)).toBe(validKey);

    const maliciousKeys = [
      "../.env",
      "2026/12/../../secret.webp",
      "2026\\12\\a1b2c3d4-e5f6-4a7b-8c9d-0123456789ab.webp",
      "2026/12/a1b2c3d4-e5f6-4a7b-8c9d-0123456789ab.svg",
      "2026/12/shell.php",
      "2026/12/a1b2c3d4-e5f6-4a7b-8c9d-0123456789ab.webp\0.png",
      "/etc/passwd",
    ];

    const adapter = new LocalDiskMediaStorageAdapter(
      path.join(os.tmpdir(), "sasa-media-unit-test"),
    );

    for (const bad of maliciousKeys) {
      expect(() => assertValidStorageKey(bad)).toThrow();
      await expect(adapter.get(bad)).rejects.toThrow();
      await expect(adapter.delete(bad)).rejects.toThrow();
    }
  });

  it("recursively strips passwords, tokens, hashes, and secrets from audit metadata", () => {
    const sanitized = sanitizeAuditMetadata({
      actionBy: "Admin",
      password: "SuperSecretPassword123!",
      passwordHash: "$2b$12$fakehash",
      tokenHash: "abc123",
      smtpPass: "mail-secret",
      razorpayKeySecret: "rzp_secret_123",
      nested: {
        sku: "SASA-100G",
        accessToken: "secret-tok",
        authorization: "Bearer xyz",
      },
      longText: "x".repeat(600),
    }) as Record<string, unknown>;

    expect(sanitized.actionBy).toBe("Admin");
    expect(sanitized).not.toHaveProperty("password");
    expect(sanitized).not.toHaveProperty("passwordHash");
    expect(sanitized).not.toHaveProperty("tokenHash");
    expect(sanitized).not.toHaveProperty("smtpPass");
    expect(sanitized).not.toHaveProperty("razorpayKeySecret");
    expect(sanitized.nested).toEqual({ sku: "SASA-100G" });
    expect(String(sanitized.longText).length).toBeLessThanOrEqual(505);
  });

  it("enforces strict coupon validation (rejects usedCount, >100%, and inverted dates)", () => {
    // Rejects arbitrary usedCount manipulation
    expect(
      adminCouponSchema.safeParse({
        code: "HERB10",
        discountType: "PERCENTAGE",
        discountValue: 1000,
        minOrderPaise: 0,
        usedCount: 999,
      }).success,
    ).toBe(false);

    // Rejects percentage above 100% (10,000 bps)
    expect(
      adminCouponSchema.safeParse({
        code: "OVER100",
        discountType: "PERCENTAGE",
        discountValue: 10500,
        minOrderPaise: 0,
      }).success,
    ).toBe(false);

    // Rejects expiresAt <= startsAt
    expect(
      adminCouponSchema.safeParse({
        code: "BADDATE",
        discountType: "FIXED",
        discountValue: 5000,
        minOrderPaise: 0,
        startsAt: "2026-12-20T00:00:00.000Z",
        expiresAt: "2026-12-19T00:00:00.000Z",
      }).success,
    ).toBe(false);

    // Accepts valid coupon
    expect(
      adminCouponSchema.safeParse({
        code: "WELLNESS15",
        discountType: "PERCENTAGE",
        discountValue: 1500,
        minOrderPaise: 49900,
        maxDiscountPaise: 20000,
        isActive: true,
      }).success,
    ).toBe(true);
  });

  it("enforces variant pricing, testimonial verification, customer RBAC, banner URLs, and settings allowlist", () => {
    // Selling price cannot exceed MRP
    expect(
      adminVariantCreateSchema.safeParse({
        sku: "SASA-BAD-01",
        packLabel: "100g",
        mrpPaise: 50000,
        pricePaise: 60000,
        stockOnHand: 5,
      }).success,
    ).toBe(false);

    // Testimonial cannot publish without BOTH consent and client approval
    expect(
      adminTestimonialSchema.safeParse({
        customerName: "Test Customer",
        rating: 5,
        quote: "Very good herbal wellness experience overall.",
        consentRecorded: true,
        isVerifiedClientApproved: false,
        status: "PUBLISHED",
      }).success,
    ).toBe(false);

    // Customer status schema strictly rejects role escalation
    expect(
      adminCustomerStatusSchema.safeParse({
        status: "ACTIVE",
        role: "ADMIN",
      }).success,
    ).toBe(false);

    // Banner CTA rejects javascript: protocol
    expect(
      adminBannerSchema.safeParse({
        placement: "HERO",
        title: "Unsafe Banner",
        ctaLabel: "Click",
        ctaUrl: "javascript:alert(1)",
        status: "DRAFT",
      }).success,
    ).toBe(false);

    // Store settings strictly rejects credentials and unapproved Gate F GST/COD rules
    const validSettings = {
      storeName: "SASA Ayurveda",
      legalEntityName: "SASA Ayurveda",
      contactPhone: "+91 9685662123",
      whatsappNumber: "919685662123",
      contactEmail: "sasaayurved@gmail.com",
      contactAddress: "Main Road NH 44, Kareli, Dist. Narsinghpur, M.P. 487221",
      displayTimezone: "Asia/Kolkata",
      defaultLowStockThreshold: 5,
    };
    expect(adminStoreSettingsSchema.safeParse(validSettings).success).toBe(true);
    expect(
      adminStoreSettingsSchema.safeParse({
        ...validSettings,
        smtpPass: "secret",
      }).success,
    ).toBe(false);
    expect(
      adminStoreSettingsSchema.safeParse({
        ...validSettings,
        codEnabled: false,
      }).success,
    ).toBe(false);

    // Reserved system slugs cannot be hijacked by CMS pages
    expect(RESERVED_SYSTEM_SLUGS.has("admin")).toBe(true);
    expect(RESERVED_SYSTEM_SLUGS.has("api")).toBe(true);
    expect(RESERVED_SYSTEM_SLUGS.has("checkout")).toBe(true);
  });

  it("parses RFC-4180 CSV with BOM, quoted commas, and escaped double quotes", () => {
    const csv =
      '\uFEFFslug,title,description\r\nsasa-test,"Herbal, Pure","Contains ""verified"" herbs"\r\n';
    const rows = parseCsvRecords(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual(["slug", "title", "description"]);
    expect(rows[1]).toEqual([
      "sasa-test",
      "Herbal, Pure",
      'Contains "verified" herbs',
    ]);
  });
});
