import { z } from "zod";
import { isSafeMediaUrl } from "@/lib/media-url";
import { isSafeLinkHref } from "@/lib/safe-markdown";

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SKU_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,63}$/;
export const COUPON_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;

export const RESERVED_SYSTEM_SLUGS = new Set([
  "admin",
  "api",
  "shop",
  "products",
  "categories",
  "cart",
  "wishlist",
  "checkout",
  "order-confirmation",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "account",
  "blog",
  "faq",
  "contact",
  "sitemap.xml",
  "robots.txt",
]);

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalSafeMediaUrl = z
  .string()
  .trim()
  .max(1024)
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || isSafeMediaUrl(v), {
    message: "Image URL must be a valid root-relative media path or https:// URL.",
  });

const optionalSafeLinkUrl = z
  .string()
  .trim()
  .max(255)
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || isSafeLinkHref(v), {
    message: "Link URL must be a safe internal path (/...) or https:// URL.",
  });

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

export const adminPaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
});

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
export const adminCategorySchema = z
  .object({
    name: z.string().trim().min(2, "Category name must be at least 2 characters.").max(120),
    nameHi: optionalTrimmed(160),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(140)
      .regex(SLUG_REGEX, "Slug must use lowercase letters, numbers, and hyphens only."),
    parentId: z.string().uuid().optional().nullable().default(null),
    description: optionalTrimmed(2000),
    imageUrl: optionalSafeMediaUrl.default(null),
    isActive: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
    metaTitle: optionalTrimmed(160),
    metaDescription: optionalTrimmed(320),
  })
  .strict();

// ---------------------------------------------------------------------------
// Products, Images & Variants
// ---------------------------------------------------------------------------
export const adminProductSchema = z
  .object({
    categoryId: z.string().uuid("Select a valid category."),
    title: z.string().trim().min(2, "Product title must be at least 2 characters.").max(200),
    titleHi: optionalTrimmed(240),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(220)
      .regex(SLUG_REGEX, "Slug must use lowercase letters, numbers, and hyphens only."),
    shortDescription: optionalTrimmed(500),
    description: z.string().trim().min(10, "Detailed description must be at least 10 characters.").max(10000),
    descriptionHi: optionalTrimmed(10000),
    ingredients: optionalTrimmed(4000),
    benefits: optionalTrimmed(4000),
    directionsForUse: optionalTrimmed(4000),
    precautions: optionalTrimmed(4000),
    licenceInfo: optionalTrimmed(1000),
    manufacturerDetails: optionalTrimmed(1000),
    disclaimer: optionalTrimmed(2000),
    hsnCode: optionalTrimmed(20),
    gstRateBps: z.coerce.number().int().min(0).max(2800).default(0),
    badges: z
      .array(z.enum(["FEATURED", "COMBO", "NEW", "BESTSELLER"]))
      .max(4)
      .default([]),
    isFeatured: z.boolean().default(false),
    isSyntheticDemo: z.boolean().optional().default(false),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
    complianceReviewed: z.boolean().optional().default(false),
    internalComplianceNotes: optionalTrimmed(4000),
    metaTitle: optionalTrimmed(160),
    metaDescription: optionalTrimmed(320),
  })
  .strict();

export const adminProductImageAttachSchema = z
  .object({
    url: z
      .string()
      .trim()
      .min(1)
      .max(1024)
      .refine((v) => isSafeMediaUrl(v), {
        message: "Image URL must be a valid root-relative media path or https:// URL.",
      }),
    altText: z.string().trim().min(2, "Alt text is required for accessibility.").max(255),
    width: z.coerce.number().int().min(1).max(10000).optional().nullable(),
    height: z.coerce.number().int().min(1).max(10000).optional().nullable(),
    isPrimary: z.boolean().optional().default(false),
    sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
  })
  .strict();

export const adminProductImageUpdateSchema = z
  .object({
    altText: z.string().trim().min(2).max(255).optional(),
    isPrimary: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  })
  .strict();

export const adminVariantCreateSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .regex(SKU_REGEX, "SKU must be 2–64 uppercase letters, numbers, hyphens, or underscores."),
    packLabel: z.string().trim().min(2, "Pack label is required.").max(120),
    packLabelHi: optionalTrimmed(160),
    isCombo: z.boolean().default(false),
    mrpPaise: z.coerce.number().int().min(100, "MRP must be at least ₹1 (100 paise).").max(100_000_000),
    pricePaise: z.coerce.number().int().min(100, "Selling price must be at least ₹1 (100 paise).").max(100_000_000),
    stockOnHand: z.coerce.number().int().min(0, "Opening stock cannot be negative.").max(1_000_000).default(0),
    lowStockThreshold: z.coerce.number().int().min(0).max(10000).optional().nullable(),
    weightGrams: z.coerce.number().int().min(1).max(100000).optional().nullable(),
    isActive: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  })
  .strict()
  .refine((v) => v.pricePaise <= v.mrpPaise, {
    path: ["pricePaise"],
    message: "Selling price cannot exceed MRP.",
  });

export const adminVariantUpdateSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .regex(SKU_REGEX, "SKU must be 2–64 uppercase letters, numbers, hyphens, or underscores."),
    packLabel: z.string().trim().min(2, "Pack label is required.").max(120),
    packLabelHi: optionalTrimmed(160),
    isCombo: z.boolean().default(false),
    mrpPaise: z.coerce.number().int().min(100, "MRP must be at least ₹1.").max(100_000_000),
    pricePaise: z.coerce.number().int().min(100, "Selling price must be at least ₹1.").max(100_000_000),
    lowStockThreshold: z.coerce.number().int().min(0).max(10000).optional().nullable(),
    weightGrams: z.coerce.number().int().min(1).max(100000).optional().nullable(),
    isActive: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  })
  .strict()
  .refine((v) => v.pricePaise <= v.mrpPaise, {
    path: ["pricePaise"],
    message: "Selling price cannot exceed MRP.",
  });

// ---------------------------------------------------------------------------
// Inventory Adjustment
// ---------------------------------------------------------------------------
export const adminInventoryAdjustSchema = z
  .object({
    variantId: z.string().uuid("Select a valid product variant."),
    quantityDelta: z.coerce
      .number()
      .int("Quantity adjustment must be a whole number.")
      .min(-100_000)
      .max(100_000)
      .refine((v) => v !== 0, { message: "Quantity adjustment must be non-zero." }),
    reason: z
      .string()
      .trim()
      .min(3, "Provide a clear adjustment reason (at least 3 characters).")
      .max(255),
  })
  .strict();

// ---------------------------------------------------------------------------
// Coupons (strictly rejects `usedCount` manipulation!)
// ---------------------------------------------------------------------------
export const adminCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(COUPON_CODE_REGEX, "Coupon code must be 3–40 uppercase letters, numbers, hyphens, or underscores."),
    description: optionalTrimmed(255),
    discountType: z.enum(["PERCENTAGE", "FIXED"]),
    discountValue: z.coerce.number().int().min(1, "Discount value must be positive."),
    maxDiscountPaise: z.coerce.number().int().min(1).max(100_000_000).optional().nullable(),
    minOrderPaise: z.coerce.number().int().min(0).max(100_000_000).default(0),
    maxUses: z.coerce.number().int().min(1).max(1_000_000).optional().nullable(),
    maxUsesPerUser: z.coerce.number().int().min(1).max(100).optional().nullable(),
    startsAt: optionalIsoDate.default(null),
    expiresAt: optionalIsoDate.default(null),
    isActive: z.boolean().default(true),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.discountType === "PERCENTAGE" && val.discountValue > 10_000) {
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Percentage discount cannot exceed 100% (10,000 bps).",
      });
    }
    if (val.discountType === "FIXED" && val.discountValue > 100_000_000) {
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Fixed discount exceeds maximum permitted value.",
      });
    }
    if (val.startsAt && val.expiresAt && val.expiresAt.getTime() <= val.startsAt.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["expiresAt"],
        message: "Expiry date must be later than the start date.",
      });
    }
  });

// ---------------------------------------------------------------------------
// Customers (strictly rejects role escalation or password modification!)
// ---------------------------------------------------------------------------
export const adminCustomerStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "SUSPENDED"]),
    reason: optionalTrimmed(255),
  })
  .strict();

// ---------------------------------------------------------------------------
// CMS Pages, Banners, Blog Posts, FAQs, Testimonials
// ---------------------------------------------------------------------------
export const adminCmsPageSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(120)
      .regex(SLUG_REGEX, "Slug must use lowercase letters, numbers, and hyphens only."),
    title: z.string().trim().min(2).max(200),
    titleHi: optionalTrimmed(220),
    subtitle: optionalTrimmed(320),
    subtitleHi: optionalTrimmed(340),
    bodyMarkdown: z.string().trim().min(1, "Page body Markdown is required.").max(50000),
    bodyMarkdownHi: optionalTrimmed(50000),
    isPolicy: z.boolean().default(false),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
    metaTitle: optionalTrimmed(160),
    metaDescription: optionalTrimmed(320),
  })
  .strict();

export const adminBannerSchema = z
  .object({
    placement: z.enum(["ANNOUNCEMENT_BAR", "HERO", "PROMO_STRIP", "OFFER_CARD"]),
    title: z.string().trim().min(2).max(200),
    titleHi: optionalTrimmed(220),
    subtitle: optionalTrimmed(320),
    subtitleHi: optionalTrimmed(340),
    ctaLabel: optionalTrimmed(80),
    ctaUrl: optionalSafeLinkUrl.default(null),
    imageUrl: optionalSafeMediaUrl.default(null),
    mobileImageUrl: optionalSafeMediaUrl.default(null),
    altText: optionalTrimmed(255),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
    startsAt: optionalIsoDate.default(null),
    endsAt: optionalIsoDate.default(null),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.startsAt && val.endsAt && val.endsAt.getTime() <= val.startsAt.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "End date must be later than the start date.",
      });
    }
  });

export const adminBlogPostSchema = z
  .object({
    title: z.string().trim().min(3).max(220),
    titleHi: optionalTrimmed(240),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(3)
      .max(220)
      .regex(SLUG_REGEX, "Slug must use lowercase letters, numbers, and hyphens only."),
    excerpt: optionalTrimmed(1000),
    excerptHi: optionalTrimmed(1000),
    bodyMarkdown: z.string().trim().min(20, "Article content must be at least 20 characters.").max(50000),
    bodyMarkdownHi: optionalTrimmed(50000),
    coverImageUrl: optionalSafeMediaUrl.default(null),
    authorName: optionalTrimmed(120),
    categoryLabel: optionalTrimmed(80),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
    publishedAt: optionalIsoDate.default(null),
    metaTitle: optionalTrimmed(160),
    metaDescription: optionalTrimmed(320),
  })
  .strict();

export const adminFaqSchema = z
  .object({
    category: z.string().trim().min(2).max(80).default("General"),
    productId: z.string().uuid().optional().nullable().default(null),
    question: z.string().trim().min(5).max(1000),
    questionHi: optionalTrimmed(1000),
    answer: z.string().trim().min(5).max(5000),
    answerHi: optionalTrimmed(5000),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  })
  .strict();

export const adminTestimonialSchema = z
  .object({
    customerName: z.string().trim().min(2).max(120),
    city: optionalTrimmed(100),
    rating: z.coerce.number().int().min(1).max(5).default(5),
    quote: z.string().trim().min(10).max(2000),
    quoteHi: optionalTrimmed(2000),
    consentRecorded: z.boolean().default(false),
    isVerifiedClientApproved: z.boolean().default(false),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.status === "PUBLISHED" &&
      (!val.consentRecorded || !val.isVerifiedClientApproved)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message:
          "Testimonials cannot be published until both customer consent and client verification are confirmed.",
      });
    }
  });

// ---------------------------------------------------------------------------
// Enquiries
// ---------------------------------------------------------------------------
export const adminEnquiryUpdateSchema = z
  .object({
    status: z.enum(["NEW", "IN_PROGRESS", "RESPONDED", "CLOSED"]),
    adminNotes: optionalTrimmed(4000),
  })
  .strict();

// ---------------------------------------------------------------------------
// Store Settings (Gate E Approved Non-Secret Business Settings ONLY!)
// Strictly rejects secrets, credentials, and unapproved GST/shipping/COD rules.
// ---------------------------------------------------------------------------
const optionalHttpsUrl = z
  .string()
  .trim()
  .max(255)
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) => {
      if (v === null) return true;
      try {
        return new URL(v).protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Social URL must be a valid https:// URL." },
  );

export const adminStoreSettingsSchema = z
  .object({
    storeName: z.string().trim().min(2).max(140),
    legalEntityName: z.string().trim().min(2).max(200),
    contactPhone: z.string().trim().min(7).max(30),
    whatsappNumber: z
      .string()
      .trim()
      .regex(/^[0-9]{10,15}$/, "Enter WhatsApp digits with country code (e.g., 919685662123)."),
    contactEmail: z.string().trim().email("Enter a valid contact email.").max(255),
    contactAddress: z.string().trim().min(10).max(1000),
    businessHours: optionalTrimmed(200),
    instagramUrl: optionalHttpsUrl.default(null),
    facebookUrl: optionalHttpsUrl.default(null),
    displayTimezone: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .refine(
        (tz) => {
          try {
            Intl.DateTimeFormat(undefined, { timeZone: tz });
            return true;
          } catch {
            return false;
          }
        },
        { message: "Enter a valid IANA timezone (e.g., Asia/Kolkata)." },
      ),
    defaultLowStockThreshold: z.coerce.number().int().min(0).max(1000),
  })
  .strict();
