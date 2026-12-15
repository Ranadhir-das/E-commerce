import { z } from "zod";
import {
  BCRYPT_MAX_UTF8_BYTES,
  getUtf8ByteLength,
} from "@/server/auth/password-hasher";

export const passwordPolicySchema = z
  .string()
  .min(8, "Password must be at least 8 characters long.")
  .refine((val) => getUtf8ByteLength(val) <= BCRYPT_MAX_UTF8_BYTES, {
    message: `Password must not exceed ${BCRYPT_MAX_UTF8_BYTES} UTF-8 bytes.`,
  })
  .refine((val) => /[A-Za-z]/.test(val) && /\d/.test(val), {
    message: "Password must include at least one letter and one number.",
  });

export const loginInputSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address.").max(255),
    password: z
      .string()
      .min(1, "Password is required.")
      .refine((val) => getUtf8ByteLength(val) <= BCRYPT_MAX_UTF8_BYTES, {
        message: "Invalid email address or password.",
      }),
  })
  .strict();

/**
 * Strict schema explicitly rejects unexpected fields such as `role` or `status`
 * so public registration cannot escalate privileges.
 */
export const registerCustomerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name is too long."),
    email: z.string().trim().email("Enter a valid email address.").max(255),
    mobile: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s-]{10,16}$/, "Enter a valid mobile number."),
    password: passwordPolicySchema,
  })
  .strict();

export type LoginInput = z.infer<typeof loginInputSchema>;
export type RegisterCustomerInput = z.infer<typeof registerCustomerSchema>;
