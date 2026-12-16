import { z } from "zod";
import { adminStoreSettingsSchema } from "@/server/validation/admin";

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(512)
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) => {
      if (v === null) return true;
      try {
        const parsed = new URL(v);
        return parsed.protocol === "https:" && parsed.hostname.length > 0;
      } catch {
        return false;
      }
    },
    { message: "Tracking URL must be a valid https:// URL." },
  );

const optionalIsoDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || !Number.isNaN(Date.parse(v)), {
    message: "Enter a valid date/time.",
  })
  .transform((v) => (v ? new Date(v) : null));

export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{12,128}$/;

export const checkoutQuoteSchema = z
  .object({
    addressId: z.string().uuid("Select a valid delivery address.").optional().nullable(),
    billingAddressId: z.string().uuid("Select a valid billing address.").optional().nullable(),
    paymentMethod: z.enum(["RAZORPAY", "COD"]).default("RAZORPAY"),
  })
  .strict();

export const createOrderSchema = z
  .object({
    addressId: z.string().uuid("Select a valid delivery address."),
    billingAddressId: z.string().uuid("Select a valid billing address.").optional().nullable(),
    paymentMethod: z.enum(["RAZORPAY", "COD"]),
    acceptPolicies: z.literal(true, {
      error: "Please review and accept the shipping, cancellation, and privacy terms before ordering.",
    }),
    expectedTotalPaise: z.coerce.number().int().min(0).max(500_000_000).optional(),
  })
  .strict();

export const createPaymentAttemptSchema = z
  .object({
    orderId: z.string().uuid("Valid order ID is required."),
  })
  .strict();

export const verifyPaymentSchema = z
  .object({
    orderId: z.string().uuid("Valid order ID is required."),
    providerOrderId: z.string().trim().min(4).max(128),
    providerPaymentId: z.string().trim().min(4).max(128),
    providerSignature: z.string().trim().min(16).max(255),
  })
  .strict();

export const failPaymentSchema = z
  .object({
    orderId: z.string().uuid("Valid order ID is required."),
    providerOrderId: z.string().trim().min(4).max(128),
    failureCode: optionalTrimmed(64),
    failureReason: optionalTrimmed(500),
  })
  .strict();

export const customerCancelOrderSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "Please provide a brief cancellation reason (at least 5 characters).")
      .max(1000),
  })
  .strict();

export const customerOrderRequestSchema = z
  .object({
    requestType: z.enum(["CANCELLATION", "RETURN"]),
    reason: z
      .string()
      .trim()
      .min(10, "Please explain the reason for your request (at least 10 characters).")
      .max(2000),
  })
  .strict();

export const submitReviewSchema = z
  .object({
    orderId: z.string().uuid("Select the delivered order associated with this purchase."),
    rating: z.coerce
      .number()
      .int("Rating must be a whole number from 1 to 5.")
      .min(1, "Minimum rating is 1 star.")
      .max(5, "Maximum rating is 5 stars."),
    title: optionalTrimmed(160),
    body: z
      .string()
      .trim()
      .min(10, "Please share at least 10 characters about your experience.")
      .max(2000, "Review cannot exceed 2000 characters."),
  })
  .strict();

// ---------------------------------------------------------------------------
// Admin Order, Payment, Refund, Request, Review & Report Schemas
// ---------------------------------------------------------------------------
export const adminOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  fulfilmentStatus: z
    .enum([
      "PLACED",
      "CONFIRMED",
      "PACKED",
      "SHIPPED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "CANCELLED",
      "RETURNED",
    ])
    .optional(),
  paymentStatus: z
    .enum([
      "PENDING",
      "AWAITING_COD",
      "AUTHORIZED",
      "CAPTURED",
      "FAILED",
      "PARTIALLY_REFUNDED",
      "REFUNDED",
      "COD_FAILED",
    ])
    .optional(),
  paymentMethod: z.enum(["RAZORPAY", "COD"]).optional(),
  reconciliationStatus: z
    .enum(["NORMAL", "PAID_OUT_OF_STOCK_REVIEW", "MANUAL_REVIEW"])
    .optional(),
  from: optionalIsoDate.default(null),
  to: optionalIsoDate.default(null),
});

export const adminFulfilmentUpdateSchema = z
  .object({
    fulfilmentStatus: z.enum([
      "CONFIRMED",
      "PACKED",
      "SHIPPED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ]),
    courierName: optionalTrimmed(120),
    trackingNumber: optionalTrimmed(120),
    trackingUrl: optionalHttpsUrl.default(null),
    estimatedDeliveryDate: optionalIsoDate.default(null),
    shipmentNotes: optionalTrimmed(1000),
    adminNotes: optionalTrimmed(2000),
    note: optionalTrimmed(500),
  })
  .strict();

export const adminCodPaymentUpdateSchema = z
  .object({
    paymentStatus: z.enum(["CAPTURED", "COD_FAILED"]),
    note: optionalTrimmed(500),
  })
  .strict();

export const adminCancelOrderSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "Cancellation reason must be at least 5 characters.")
      .max(1000),
    adminNotes: optionalTrimmed(2000),
  })
  .strict();

export const adminRefundSchema = z
  .object({
    paymentId: z.string().uuid("Select a valid payment record."),
    amountPaise: z.coerce
      .number()
      .int("Refund amount must be in whole paise.")
      .min(1, "Refund amount must be at least 1 paise.")
      .max(500_000_000),
    reason: z
      .string()
      .trim()
      .min(5, "Provide a clear refund reason.")
      .max(1000),
    status: z
      .enum(["REQUESTED", "PROCESSING", "COMPLETED", "FAILED", "REJECTED"])
      .default("COMPLETED"),
    providerRefundId: optionalTrimmed(128),
    notes: optionalTrimmed(1000),
    idempotencyKey: z
      .string()
      .trim()
      .regex(IDEMPOTENCY_KEY_REGEX, "Provide a valid refund idempotency key (12–128 chars)."),
  })
  .strict();

export const adminOrderRequestReviewSchema = z
  .object({
    status: z.enum(["UNDER_REVIEW", "APPROVED", "REJECTED", "RESOLVED"]),
    adminDecisionNote: z
      .string()
      .trim()
      .min(3, "Provide a decision note for the audit trail.")
      .max(2000),
    restockApproved: z.boolean().optional().default(false),
  })
  .strict();

export const adminReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "ARCHIVED"]).optional(),
  q: z.string().trim().max(120).optional(),
});

export const adminReviewModerateSchema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED", "ARCHIVED"]),
    moderationReason: optionalTrimmed(255),
  })
  .strict();

export const adminReportsQuerySchema = z.object({
  from: optionalIsoDate.default(null),
  to: optionalIsoDate.default(null),
  fulfilmentStatus: z
    .enum([
      "PLACED",
      "CONFIRMED",
      "PACKED",
      "SHIPPED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "CANCELLED",
      "RETURNED",
    ])
    .optional(),
  paymentStatus: z
    .enum([
      "PENDING",
      "AWAITING_COD",
      "AUTHORIZED",
      "CAPTURED",
      "FAILED",
      "PARTIALLY_REFUNDED",
      "REFUNDED",
      "COD_FAILED",
    ])
    .optional(),
});

// Extended non-secret Store Settings allowlist for Gate F.
// `.strict()` guarantees secrets (Razorpay keys, SMTP pass, DB URLs) are ALWAYS rejected with 422!
export const adminCommerceSettingsSchema = adminStoreSettingsSchema
  .extend({
    sellerStateCode: z
      .string()
      .trim()
      .max(10)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .max(20)
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null))
      .refine((v) => v === undefined || v === null || GSTIN_REGEX.test(v), {
        message: "GSTIN must follow the 15-character Indian GSTIN format (or leave blank until verified).",
      }),
    taxMode: z.enum(["INCLUSIVE", "EXCLUSIVE"]).optional(),
    defaultGstRateBps: z.coerce.number().int().min(0).max(2800).optional(),
    invoicePrefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{2,20}$/, "Invoice prefix must be 2–20 uppercase letters, digits, or hyphens.")
      .optional(),
    flatShippingPaise: z.coerce.number().int().min(0).max(1_000_000).optional(),
    freeShippingThresholdPaise: z.coerce.number().int().min(0).max(50_000_000).optional(),
    codEnabled: z.boolean().optional(),
    codMinOrderPaise: z.coerce.number().int().min(0).max(50_000_000).optional(),
    codMaxOrderPaise: z.coerce.number().int().min(0).max(50_000_000).optional().nullable(),
    codFeePaise: z.coerce.number().int().min(0).max(1_000_000).optional(),
    serviceableStates: z
      .array(z.string().trim().min(2).max(100))
      .max(50)
      .optional(),
    serviceablePinPrefixes: z
      .array(z.string().trim().regex(/^[0-9]{1,6}$/, "PIN prefix must be 1 to 6 digits."))
      .max(200)
      .optional(),
    cancellationWindowHours: z.coerce.number().int().min(0).max(720).optional(),
    returnWindowDays: z.coerce.number().int().min(0).max(90).optional(),
    commerceRulesVerified: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.codMaxOrderPaise !== undefined &&
      val.codMaxOrderPaise !== null &&
      val.codMinOrderPaise !== undefined &&
      val.codMaxOrderPaise < val.codMinOrderPaise
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["codMaxOrderPaise"],
        message: "COD maximum order value cannot be lower than COD minimum order value.",
      });
    }
  });
