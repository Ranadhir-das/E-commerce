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

export function normalizeMobileNumber(raw: string): string {
  const cleaned = raw.trim().replace(/[\s-]+/g, "");
  if (/^\+91[6-9][0-9]{9}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^0[6-9][0-9]{9}$/.test(cleaned)) {
    return `+91${cleaned.slice(1)}`;
  }
  if (/^[6-9][0-9]{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  return cleaned;
}

export const mobileNumberSchema = z
  .string()
  .trim()
  .regex(
    /^\+?[0-9\s-]{10,16}$/,
    "Enter a valid 10-digit Indian mobile number (e.g., 9876543210 or +91 9876543210).",
  )
  .refine(
    (val) => {
      const digits = val.replace(/\D/g, "");
      return digits.length >= 10 && digits.length <= 15;
    },
    { message: "Mobile number must contain between 10 and 15 digits." },
  )
  .transform(normalizeMobileNumber);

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
    mobile: mobileNumberSchema,
    password: passwordPolicySchema,
  })
  .strict();

export const registerCustomerRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name is too long."),
    email: z.string().trim().email("Enter a valid email address.").max(255),
    mobile: mobileNumberSchema,
    password: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your password."),
    acceptPolicies: z.literal(true, {
      error: "You must acknowledge the Privacy Policy and Terms to create an account.",
    }),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address.").max(255),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(32, "Reset link is invalid or incomplete.")
      .max(256, "Reset link is invalid."),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .strict()
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

/**
 * Email remains read-only in Gate D (ADR-020) until email-change verification is scheduled;
 * strict schema rejects email, role, status, id, or any unexpected field.
 */
export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name is too long."),
    mobile: mobileNumberSchema,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current password is required.")
      .refine((val) => getUtf8ByteLength(val) <= BCRYPT_MAX_UTF8_BYTES, {
        message: "Current password is incorrect.",
      }),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .strict()
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "New passwords do not match.",
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    path: ["newPassword"],
    message: "New password must be different from your current password.",
  });

export type LoginInput = z.infer<typeof loginInputSchema>;
export type RegisterCustomerInput = z.infer<typeof registerCustomerSchema>;
export type RegisterCustomerRequestInput = z.infer<typeof registerCustomerRequestSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
