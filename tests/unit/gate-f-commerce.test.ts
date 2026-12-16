import { describe, expect, it } from "vitest";
import {
  computeRazorpayCheckoutSignature,
  computeRazorpayWebhookSignature,
  LocalSandboxMockPaymentProvider,
  RazorpayHttpProviderAdapter,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "@/server/payments/razorpay-provider";
import {
  buildCsvDocument,
  sanitizeCsvCell,
} from "@/server/services/admin-reports.service";
import {
  renderInvoiceHtml,
  renderInvoicePdfBuffer,
  type ParsedInvoiceDocument,
} from "@/server/services/invoice.service";
import {
  canCustomerCancelOrder,
  canCustomerRequestReturn,
  sanitizeTrackingUrl,
  validateAdminFulfilmentTransition,
} from "@/server/services/order-state";
import {
  allocateDiscountProportionally,
  calculateAuthoritativeOrderPricing,
  type PricingTaxSettings,
} from "@/server/services/pricing-tax.service";
import { adminCommerceSettingsSchema } from "@/server/validation/commerce";

const BASE_SETTINGS: PricingTaxSettings = {
  sellerState: "Madhya Pradesh",
  taxMode: "INCLUSIVE",
  defaultGstRateBps: 1200, // 12%
  flatShippingPaise: 5000, // ₹50
  freeShippingThresholdPaise: 100000, // ₹1000
  codEnabled: true,
  codMinOrderPaise: 20000, // ₹200
  codMaxOrderPaise: 500000, // ₹5000
  codFeePaise: 2500, // ₹25
  serviceableStates: [],
  serviceablePinPrefixes: [],
};

describe("Gate F — Pricing, Discount Reconciliation, Shipping & GST Unit Tests", () => {
  it("reconciles uneven proportional coupon discounts with zero 1-paise drift", () => {
    // 3 equal items of ₹333.33 (33333 paise) sharing a ₹100.00 (10000 paise) discount
    const allocated = allocateDiscountProportionally([33333, 33333, 33333], 10000);
    expect(allocated.reduce((s, v) => s + v, 0)).toBe(10000);
    expect(allocated).toEqual([3334, 3333, 3333]);

    // Caps discount cleanly at subtotal
    const capped = allocateDiscountProportionally([5000, 3000], 99999);
    expect(capped).toEqual([5000, 3000]);
  });

  it("calculates INCLUSIVE intrastate GST (CGST + SGST) and shipping accurately", () => {
    const res = calculateAuthoritativeOrderPricing({
      items: [
        { id: "a", unitPricePaise: 44900, mrpPaise: 49900, quantity: 1, gstRateBps: 1200 },
        { id: "b", unitPricePaise: 35000, mrpPaise: 40000, quantity: 1, gstRateBps: 1200 },
      ],
      couponDiscountPaise: 7990,
      shippingAddress: { state: "Madhya Pradesh", postalCode: "487221", country: "India" },
      paymentMethod: "RAZORPAY",
      settings: BASE_SETTINGS,
    });

    expect(res.isIntrastate).toBe(true);
    expect(res.subtotalPaise).toBe(79900);
    expect(res.discountPaise).toBe(7990);
    expect(res.shippingPaise).toBe(5000); // below ₹1000 threshold
    expect(res.codFeePaise).toBe(0);
    expect(res.cgstPaise + res.sgstPaise).toBe(res.taxPaise);
    expect(res.igstPaise).toBe(0);
    expect(res.taxablePaise + res.taxPaise).toBe(res.subtotalPaise - res.discountPaise);
    expect(res.totalPaise).toBe(res.subtotalPaise - res.discountPaise + res.shippingPaise);
  });

  it("calculates EXCLUSIVE interstate GST (IGST), free shipping threshold, and COD fee", () => {
    const res = calculateAuthoritativeOrderPricing({
      items: [
        { id: "a", unitPricePaise: 60000, mrpPaise: 65000, quantity: 2, gstRateBps: 500 },
      ],
      couponDiscountPaise: 10000,
      shippingAddress: { state: "Maharashtra", postalCode: "400001", country: "India" },
      paymentMethod: "COD",
      settings: { ...BASE_SETTINGS, taxMode: "EXCLUSIVE" },
    });

    expect(res.isIntrastate).toBe(false);
    expect(res.subtotalPaise).toBe(120000);
    expect(res.discountPaise).toBe(10000);
    expect(res.taxablePaise).toBe(110000);
    expect(res.taxPaise).toBe(5500); // 5% of ₹1100
    expect(res.igstPaise).toBe(5500);
    expect(res.cgstPaise).toBe(0);
    expect(res.sgstPaise).toBe(0);
    expect(res.shippingPaise).toBe(0); // ₹1100 >= ₹1000 free shipping threshold
    expect(res.codFeePaise).toBe(2500);
    expect(res.totalPaise).toBe(110000 + 5500 + 2500);
  });

  it("enforces state/PIN serviceability and COD min/max bounds", () => {
    const blockedState = calculateAuthoritativeOrderPricing({
      items: [{ id: "a", unitPricePaise: 10000, mrpPaise: 10000, quantity: 1, gstRateBps: 0 }],
      couponDiscountPaise: 0,
      shippingAddress: { state: "Kerala", postalCode: "682001", country: "India" },
      paymentMethod: "COD",
      settings: {
        ...BASE_SETTINGS,
        serviceableStates: ["Madhya Pradesh"],
        serviceablePinPrefixes: ["487"],
      },
    });
    expect(blockedState.serviceable).toBe(false);
    expect(blockedState.codEligible).toBe(false); // ₹100 < ₹200 min COD
  });
});

describe("Gate F — Order State Machine & Tracking URL Validation", () => {
  it("enforces strict TRD 6-stage transitions and blocks unpaid online fulfilment", () => {
    // Unpaid online order cannot be confirmed or shipped
    expect(
      validateAdminFulfilmentTransition({
        currentFulfilmentStatus: "PLACED",
        targetFulfilmentStatus: "CONFIRMED",
        paymentMethod: "RAZORPAY",
        paymentStatus: "PENDING",
        reconciliationStatus: "NORMAL",
      }).allowed,
    ).toBe(false);

    // Merely AUTHORIZED online order cannot be confirmed
    expect(
      validateAdminFulfilmentTransition({
        currentFulfilmentStatus: "PLACED",
        targetFulfilmentStatus: "CONFIRMED",
        paymentMethod: "RAZORPAY",
        paymentStatus: "AUTHORIZED",
        reconciliationStatus: "NORMAL",
      }).allowed,
    ).toBe(false);

    // Captured online order with PAID_OUT_OF_STOCK_REVIEW is held
    expect(
      validateAdminFulfilmentTransition({
        currentFulfilmentStatus: "PLACED",
        targetFulfilmentStatus: "CONFIRMED",
        paymentMethod: "RAZORPAY",
        paymentStatus: "CAPTURED",
        reconciliationStatus: "PAID_OUT_OF_STOCK_REVIEW",
      }).allowed,
    ).toBe(false);

    // Valid sequential transitions pass; skipping stages fails
    expect(
      validateAdminFulfilmentTransition({
        currentFulfilmentStatus: "CONFIRMED",
        targetFulfilmentStatus: "PACKED",
        paymentMethod: "COD",
        paymentStatus: "AWAITING_COD",
        reconciliationStatus: "NORMAL",
      }).allowed,
    ).toBe(true);

    expect(
      validateAdminFulfilmentTransition({
        currentFulfilmentStatus: "CONFIRMED",
        targetFulfilmentStatus: "SHIPPED",
        paymentMethod: "COD",
        paymentStatus: "AWAITING_COD",
        reconciliationStatus: "NORMAL",
      }).allowed,
    ).toBe(false);

    // Terminal CANCELLED orders cannot be reopened
    expect(
      validateAdminFulfilmentTransition({
        currentFulfilmentStatus: "CANCELLED",
        targetFulfilmentStatus: "CONFIRMED",
        paymentMethod: "COD",
        paymentStatus: "AWAITING_COD",
        reconciliationStatus: "NORMAL",
      }).allowed,
    ).toBe(false);
  });

  it("enforces cancellation/return windows and safe https:// tracking URLs", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    expect(
      canCustomerCancelOrder(
        { fulfilmentStatus: "CONFIRMED", placedAt: new Date("2026-12-16T10:00:00Z") },
        24,
        now,
      ),
    ).toBe(true);
    expect(
      canCustomerCancelOrder(
        { fulfilmentStatus: "SHIPPED", placedAt: new Date("2026-12-16T10:00:00Z") },
        24,
        now,
      ),
    ).toBe(false);
    expect(
      canCustomerRequestReturn(
        { fulfilmentStatus: "DELIVERED", deliveredAt: new Date("2026-12-14T12:00:00Z") },
        7,
        now,
      ),
    ).toBe(true);
    expect(
      canCustomerRequestReturn(
        { fulfilmentStatus: "DELIVERED", deliveredAt: new Date("2026-12-01T12:00:00Z") },
        7,
        now,
      ),
    ).toBe(false);

    expect(sanitizeTrackingUrl("https://www.delhivery.com/track/123")).toBe(
      "https://www.delhivery.com/track/123",
    );
    expect(sanitizeTrackingUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeTrackingUrl("http://insecure.example.com")).toBeNull();
  });
});

describe("Gate F — Razorpay Signature Verification, Provider Guards & Secret Rejection", () => {
  it("verifies Razorpay checkout & raw-body webhook HMAC-SHA256 signatures strictly", () => {
    const secret = "test_rzp_secret_key_for_unit_spec";
    const sig = computeRazorpayCheckoutSignature({
      providerOrderId: "order_abc123",
      providerPaymentId: "pay_xyz789",
      keySecret: secret,
    });

    expect(
      verifyRazorpayCheckoutSignature({
        providerOrderId: "order_abc123",
        providerPaymentId: "pay_xyz789",
        signature: sig,
        keySecret: secret,
      }),
    ).toBe(true);

    expect(
      verifyRazorpayCheckoutSignature({
        providerOrderId: "order_abc123",
        providerPaymentId: "pay_TAMPERED",
        signature: sig,
        keySecret: secret,
      }),
    ).toBe(false);

    const webhookSecret = "whsec_unit_test_secret";
    const rawBody = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1" } } } });
    const whSig = computeRazorpayWebhookSignature(rawBody, webhookSecret);

    expect(
      verifyRazorpayWebhookSignature({
        rawBody,
        signature: whSig,
        webhookSecret,
      }),
    ).toBe(true);

    expect(
      verifyRazorpayWebhookSignature({
        rawBody: `${rawBody} `,
        signature: whSig,
        webhookSecret,
      }),
    ).toBe(false);
  });

  it("blocks LocalSandboxMockPaymentProvider in production and live keys in non-production", () => {
    expect(
      () => new LocalSandboxMockPaymentProvider({ nodeEnv: "production" }),
    ).toThrow(/production/i);

    expect(
      () =>
        new RazorpayHttpProviderAdapter({
          keyId: `${"rzp"}_live_blocked_nonprod_probe`,
          keySecret: "synthetic_nonprod_probe",
          webhookSecret: "synthetic_wh_probe",
          razorpayMode: "test",
          nodeEnv: "development",
        }),
    ).toThrow(/Live Razorpay keys/i);
  });

  it("rejects secret keys inside adminCommerceSettingsSchema.strict()", () => {
    const bad = adminCommerceSettingsSchema.safeParse({
      storeName: "SASA Ayurveda",
      legalEntityName: "SASA Ayurveda",
      contactPhone: "+91 9685662123",
      whatsappNumber: "919685662123",
      contactEmail: "sasaayurved@gmail.com",
      contactAddress: "Main Road NH 44, Kareli, MP 487221",
      businessHours: null,
      instagramUrl: null,
      facebookUrl: null,
      displayTimezone: "Asia/Kolkata",
      defaultLowStockThreshold: 5,
      razorpayKeySecret: "should-be-rejected",
    });
    expect(bad.success).toBe(false);
  });
});

describe("Gate F — CSV Formula Injection Neutralization & PDF/HTML Invoice Rendering", () => {
  it("neutralizes spreadsheet formula injection prefixes cleanly", () => {
    expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe(`"'=CMD|' /C calc'!A0"`);
    expect(sanitizeCsvCell("+SUM(A1:A5)")).toBe(`"'+SUM(A1:A5)"`);
    expect(sanitizeCsvCell("-10+20")).toBe(`"'-10+20"`);
    expect(sanitizeCsvCell("@HYPERLINK(\"http://evil\")")).toBe(
      `"'@HYPERLINK(""http://evil"")"`,
    );
    expect(sanitizeCsvCell("   =1+1")).toBe(`"'   =1+1"`);
    expect(sanitizeCsvCell("Normal Customer")).toBe(`"Normal Customer"`);

    const doc = buildCsvDocument(["Name"], [["=EVIL()"]]);
    expect(doc.startsWith("\uFEFF")).toBe(true);
    expect(doc).toContain(`"'=EVIL()"`);
  });

  it("renders valid PDF bytes and escaped HTML invoice with Test Preview notice", async () => {
    const sampleDoc: ParsedInvoiceDocument = {
      id: "inv-1",
      orderId: "ord-1",
      invoiceNumber: "SASA-202612-01001",
      isTestPreview: true,
      issuedAt: new Date("2026-12-16T10:00:00Z"),
      seller: {
        storeName: "SASA Ayurveda",
        legalEntityName: "Pending Client Legal Confirmation",
        contactAddress: "Kareli, Madhya Pradesh 487221",
        contactPhone: "+91 9685662123",
        contactEmail: "sasaayurved@gmail.com",
        sellerState: "Madhya Pradesh",
        gstin: null,
        commerceRulesVerified: false,
      },
      billing: {
        recipientName: "<script>alert(1)</script> Aarav",
        phone: "9876543210",
        line1: "12 Gandhi Road",
        line2: null,
        landmark: null,
        city: "Bhopal",
        state: "Madhya Pradesh",
        postalCode: "462001",
        country: "India",
        label: "Home",
      },
      shipping: {
        recipientName: "Aarav Sharma",
        phone: "9876543210",
        line1: "12 Gandhi Road",
        line2: null,
        landmark: null,
        city: "Bhopal",
        state: "Madhya Pradesh",
        postalCode: "462001",
        country: "India",
        label: "Home",
      },
      items: [
        {
          sku: "SASA-TRIPH-60",
          productTitle: "Triphala Churna",
          packLabel: "100 g Jar",
          hsnCode: null,
          gstRateBps: 1200,
          unitPricePaise: 39900,
          quantity: 2,
          lineSubtotalPaise: 79800,
          discountPaise: 0,
          taxablePaise: 71250,
          taxPaise: 8550,
          cgstPaise: 4275,
          sgstPaise: 4275,
          igstPaise: 0,
          lineTotalPaise: 79800,
        },
      ],
      totals: {
        orderNumber: "SASA-202612-01001",
        paymentMethod: "COD",
        paymentStatus: "AWAITING_COD",
        taxMode: "INCLUSIVE",
        currency: "INR",
        subtotalPaise: 79800,
        discountPaise: 0,
        shippingPaise: 0,
        codFeePaise: 0,
        taxablePaise: 71250,
        taxPaise: 8550,
        cgstPaise: 4275,
        sgstPaise: 4275,
        igstPaise: 0,
        totalPaise: 79800,
        couponCode: null,
      },
    };

    const html = renderInvoiceHtml(sampleDoc);
    expect(html).toContain("LOCAL TEST PREVIEW");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");

    const pdfBytes = await renderInvoicePdfBuffer(sampleDoc);
    expect(pdfBytes.byteLength).toBeGreaterThan(800);
    const header = Buffer.from(pdfBytes.subarray(0, 5)).toString("ascii");
    expect(header).toBe("%PDF-");
  });
});
