import { z } from "zod";
import { mobileNumberSchema } from "@/server/validation/auth";

export const slugParamSchema = z
  .string()
  .trim()
  .min(1, "Slug is required.")
  .max(220, "Slug is too long.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid slug format.");

export const blogListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100).default(1),
  limit: z.coerce.number().int().min(1).max(24).default(9),
  category: z.string().trim().max(80).optional(),
  q: z.string().trim().max(100).optional(),
});

export const faqListQuerySchema = z.object({
  category: z.string().trim().max(80).optional(),
  productId: z.string().uuid().optional(),
});

export const bannerListQuerySchema = z.object({
  placement: z
    .enum(["ANNOUNCEMENT_BAR", "HERO", "PROMO_STRIP", "OFFER_CARD"])
    .optional(),
});

const optionalCleanField = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null));

export const enquiryCreateSchema = z
  .object({
    enquiryType: z.enum([
      "GENERAL",
      "DEALERSHIP",
      "NETWORK_MARKETING",
      "CAREER",
    ]),
    fullName: z
      .string()
      .trim()
      .min(2, "Please enter your full name (at least 2 characters).")
      .max(120, "Full name is too long."),
    email: z.string().trim().email("Enter a valid email address.").max(255),
    phone: mobileNumberSchema,
    city: optionalCleanField(100),
    state: optionalCleanField(100),
    companyOrExperience: optionalCleanField(200),
    subject: optionalCleanField(200),
    message: z
      .string()
      .trim()
      .min(10, "Please provide at least 10 characters so our team can assist you.")
      .max(2000, "Message must not exceed 2,000 characters."),
    consentAccepted: z.literal(true, {
      error: "Please confirm consent so SASA Ayurveda can respond to your enquiry.",
    }),
    // Anti-spam honeypot field: kept empty by real visitors; non-empty values are silently dropped.
    website: z.string().max(200).optional().default(""),
  })
  .strict();

export type BlogListQuery = z.infer<typeof blogListQuerySchema>;
export type FaqListQuery = z.infer<typeof faqListQuerySchema>;
export type BannerListQuery = z.infer<typeof bannerListQuerySchema>;
export type EnquiryCreateInput = z.infer<typeof enquiryCreateSchema>;
