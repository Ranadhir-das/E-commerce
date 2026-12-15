import { z } from "zod";

export const MAX_CART_ITEM_QUANTITY = 10;
export const MAX_CATALOGUE_PAGE_LIMIT = 48;
export const DEFAULT_CATALOGUE_PAGE_LIMIT = 9;

export const uuidSchema = z.string().uuid("Invalid identifier format.");

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(220)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid slug format.");

export const productSortValues = [
  "featured",
  "newest",
  "price_asc",
  "price_desc",
] as const;

export type ProductSortOption = (typeof productSortValues)[number];

export const productListQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(120, "Search query is too long.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  category: z
    .string()
    .trim()
    .max(140)
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : undefined)),
  subcategory: z
    .string()
    .trim()
    .max(140)
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : undefined)),
  minPrice: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === "") return undefined;
      const num = Number(v);
      return Number.isFinite(num) && num >= 0 ? Math.round(num) : undefined;
    }),
  maxPrice: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === "") return undefined;
      const num = Number(v);
      return Number.isFinite(num) && num >= 0 ? Math.round(num) : undefined;
    }),
  inStock: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === "true" || v === "1"),
  badge: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toUpperCase() : undefined)),
  featured: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) =>
      v === undefined || v === ""
        ? undefined
        : v === true || v === "true" || v === "1",
    ),
  sort: z.enum(productSortValues).optional().default("featured"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_CATALOGUE_PAGE_LIMIT)
    .optional()
    .default(DEFAULT_CATALOGUE_PAGE_LIMIT),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;

export const cartItemAddSchema = z
  .object({
    variantId: uuidSchema,
    quantity: z
      .number()
      .int("Quantity must be a whole number.")
      .min(1, "Quantity must be at least 1.")
      .max(
        MAX_CART_ITEM_QUANTITY,
        `Maximum ${MAX_CART_ITEM_QUANTITY} units per variant allowed in cart.`,
      )
      .default(1),
  })
  .strict();

export const cartItemUpdateSchema = z
  .object({
    quantity: z
      .number()
      .int("Quantity must be a whole number.")
      .min(0, "Quantity cannot be negative.")
      .max(
        MAX_CART_ITEM_QUANTITY,
        `Maximum ${MAX_CART_ITEM_QUANTITY} units per variant allowed in cart.`,
      ),
  })
  .strict();

export const cartCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, "Coupon code must be at least 2 characters.")
      .max(40, "Coupon code is too long.")
      .regex(/^[A-Za-z0-9_-]+$/, "Coupon code may only contain letters, numbers, hyphens, or underscores.")
      .transform((c) => c.toUpperCase())
      .nullable(),
  })
  .strict();

export const wishlistAddSchema = z
  .object({
    productId: uuidSchema,
    variantId: uuidSchema.optional().nullable(),
  })
  .strict();

export const wishlistMoveToCartSchema = z
  .object({
    variantId: uuidSchema.optional().nullable(),
  })
  .strict()
  .optional()
  .default({});
