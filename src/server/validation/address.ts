import { z } from "zod";
import { INDIAN_STATES_AND_UTS } from "@/lib/india-states";
import { mobileNumberSchema } from "@/server/validation/auth";

export { INDIAN_STATES_AND_UTS };

const STATE_LOOKUP = new Map<string, string>(
  INDIAN_STATES_AND_UTS.map((state) => [state.toLowerCase(), state]),
);

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null));

const indianStateSchema = z
  .string()
  .trim()
  .min(2, "Select a valid Indian state or union territory.")
  .max(100)
  .transform((val, ctx) => {
    const matched = STATE_LOOKUP.get(val.toLowerCase());
    if (!matched) {
      ctx.addIssue({
        code: "custom",
        message: "Select a valid Indian state or union territory.",
      });
      return z.NEVER;
    }
    return matched;
  });

export const indianPinCodeSchema = z
  .string()
  .trim()
  .regex(
    /^[1-9][0-9]{5}$/,
    "Enter a valid 6-digit Indian PIN code (for example, 487221).",
  );

export const addressCreateSchema = z
  .object({
    label: optionalTrimmedString(40),
    recipientName: z
      .string()
      .trim()
      .min(2, "Recipient name must be at least 2 characters.")
      .max(120, "Recipient name is too long."),
    phone: mobileNumberSchema,
    line1: z
      .string()
      .trim()
      .min(3, "Address line 1 must be at least 3 characters.")
      .max(255, "Address line 1 is too long."),
    line2: optionalTrimmedString(255),
    landmark: optionalTrimmedString(150),
    city: z
      .string()
      .trim()
      .min(2, "City must be at least 2 characters.")
      .max(100, "City name is too long."),
    state: indianStateSchema,
    postalCode: indianPinCodeSchema,
    country: z.literal("IN").default("IN"),
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

export const addressUpdateSchema = z
  .object({
    label: optionalTrimmedString(40),
    recipientName: z
      .string()
      .trim()
      .min(2, "Recipient name must be at least 2 characters.")
      .max(120, "Recipient name is too long."),
    phone: mobileNumberSchema,
    line1: z
      .string()
      .trim()
      .min(3, "Address line 1 must be at least 3 characters.")
      .max(255, "Address line 1 is too long."),
    line2: optionalTrimmedString(255),
    landmark: optionalTrimmedString(150),
    city: z
      .string()
      .trim()
      .min(2, "City must be at least 2 characters.")
      .max(100, "City name is too long."),
    state: indianStateSchema,
    postalCode: indianPinCodeSchema,
    country: z.literal("IN").default("IN"),
    isDefault: z.boolean().optional(),
  })
  .strict();

export const uuidParamSchema = z
  .string()
  .uuid("Invalid identifier format.");

export type AddressCreateInput = z.infer<typeof addressCreateSchema>;
export type AddressUpdateInput = z.infer<typeof addressUpdateSchema>;
