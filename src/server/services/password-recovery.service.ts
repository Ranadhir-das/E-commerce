import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { getServerEnv } from "@/config/env";
import { getPrismaClient } from "@/server/db/prisma";
import {
  defaultPasswordHasher,
  type PasswordHasher,
} from "@/server/auth/password-hasher";
import {
  defaultForgotPasswordRateLimiter,
  defaultResetPasswordRateLimiter,
  type RateLimiter,
} from "@/server/auth/rate-limiter";
import {
  generateOpaqueToken,
  hashIpAddress,
  hashOpaqueToken,
} from "@/server/auth/tokens";
import { AuthError } from "@/server/auth/session-service";
import {
  defaultEmailService,
  type EmailService,
} from "@/server/services/email.service";

export interface ForgotPasswordResult {
  accepted: true;
  message: string;
}

export interface ResetPasswordResult {
  reset: true;
  revokedSessions: number;
  message: string;
}

const UNIFORM_FORGOT_PASSWORD_MESSAGE =
  "If an account exists for that email address, we have sent password reset instructions.";

export class PasswordRecoveryService {
  private readonly prisma?: PrismaClient;
  private readonly emailService: EmailService;
  private readonly hasher: PasswordHasher;
  private readonly forgotRateLimiter: RateLimiter;
  private readonly resetRateLimiter: RateLimiter;
  private readonly appUrl?: string;
  private readonly resetTtlMinutes?: number;

  constructor(options?: {
    prisma?: PrismaClient;
    emailService?: EmailService;
    hasher?: PasswordHasher;
    forgotRateLimiter?: RateLimiter;
    resetRateLimiter?: RateLimiter;
    appUrl?: string;
    resetTtlMinutes?: number;
  }) {
    this.prisma = options?.prisma;
    this.emailService = options?.emailService ?? defaultEmailService;
    this.hasher = options?.hasher ?? defaultPasswordHasher;
    this.forgotRateLimiter =
      options?.forgotRateLimiter ?? defaultForgotPasswordRateLimiter;
    this.resetRateLimiter =
      options?.resetRateLimiter ?? defaultResetPasswordRateLimiter;
    this.appUrl = options?.appUrl;
    this.resetTtlMinutes = options?.resetTtlMinutes;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  private getTrustedAppUrl(): string {
    return this.appUrl ?? getServerEnv().APP_URL;
  }

  private getResetTtlMinutes(): number {
    return this.resetTtlMinutes ?? getServerEnv().PASSWORD_RESET_TTL_MINUTES;
  }

  /**
   * Issues a short-lived, single-use password reset token stored ONLY as SHA-256 hash.
   * Always returns a uniform response regardless of whether the email exists.
   * Builds reset link exclusively from trusted APP_URL (never request Host header).
   * Never returns or logs the plaintext reset token.
   */
  async requestPasswordReset(
    input: { email: string },
    metadata: { ipAddress?: string | null } = {},
    now: Date = new Date(),
  ): Promise<ForgotPasswordResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const ipHash = hashIpAddress(metadata.ipAddress ?? "direct");
    const emailHash = hashOpaqueToken(normalizedEmail);

    const ipRate = this.forgotRateLimiter.consume(
      `forgot:ip:${ipHash}`,
      now.getTime(),
    );
    if (!ipRate.allowed) {
      throw new AuthError(
        429,
        "RATE_LIMITED",
        "Too many password reset requests. Please try again later.",
        ipRate.retryAfterSeconds,
      );
    }

    const emailRate = this.forgotRateLimiter.consume(
      `forgot:email:${emailHash}`,
      now.getTime(),
    );
    if (!emailRate.allowed) {
      throw new AuthError(
        429,
        "RATE_LIMITED",
        "Too many password reset requests. Please try again later.",
        emailRate.retryAfterSeconds,
      );
    }

    const user = await this.db.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, email: true, status: true },
    });

    if (!user || user.status !== "ACTIVE") {
      return {
        accepted: true,
        message: UNIFORM_FORGOT_PASSWORD_MESSAGE,
      };
    }

    const ttlMinutes = this.getResetTtlMinutes();
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);

    await this.db.$transaction(async (tx) => {
      // Invalidate any previously issued unused tokens for this user
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    const resetUrl = new URL("/reset-password", this.getTrustedAppUrl());
    resetUrl.searchParams.set("token", rawToken);

    await this.emailService.sendPasswordResetEmail({
      to: user.email,
      recipientName: user.name,
      resetUrl: resetUrl.toString(),
      expiresInMinutes: ttlMinutes,
    });

    return {
      accepted: true,
      message: UNIFORM_FORGOT_PASSWORD_MESSAGE,
    };
  }

  /**
   * Atomically consumes a single-use reset token inside PostgreSQL so concurrent
   * submissions of the same token can NEVER succeed more than once, updates the
   * user's password hash, and revokes all active sessions.
   */
  async resetPasswordWithToken(
    input: { token: string; newPassword: string },
    metadata: { ipAddress?: string | null } = {},
    now: Date = new Date(),
  ): Promise<ResetPasswordResult> {
    const ipHash = hashIpAddress(metadata.ipAddress ?? "direct");
    const rate = this.resetRateLimiter.consume(
      `reset:ip:${ipHash}`,
      now.getTime(),
    );
    if (!rate.allowed) {
      throw new AuthError(
        429,
        "RATE_LIMITED",
        "Too many password reset attempts. Please try again later.",
        rate.retryAfterSeconds,
      );
    }

    const tokenHash = hashOpaqueToken(input.token.trim());
    // Hash password outside the DB transaction so we never hold row locks during bcrypt work
    const nextPasswordHash = await this.hasher.hash(input.newPassword);

    const revokedSessions = await this.db.$transaction(async (tx) => {
      // Atomic single-use token claim: only one concurrent transaction can update used_at from NULL
      const claimed = await tx.$queryRaw<
        Array<{ id: string; user_id: string }>
      >`
        UPDATE password_reset_tokens
        SET used_at = ${now}
        WHERE token_hash = ${tokenHash}
          AND used_at IS NULL
          AND expires_at > ${now}
        RETURNING id, user_id
      `;

      const record = claimed[0];
      if (!record) {
        throw new AuthError(
          400,
          "INVALID_OR_EXPIRED_RESET_TOKEN",
          "This password reset link is invalid, expired, or has already been used.",
        );
      }

      const user = await tx.user.findUnique({
        where: { id: record.user_id },
        select: { id: true, role: true, status: true },
      });

      if (!user || user.status !== "ACTIVE") {
        throw new AuthError(
          403,
          "ACCOUNT_SUSPENDED",
          "This account is currently unavailable. Please contact support.",
        );
      }

      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: nextPasswordHash },
      });

      // Invalidate any remaining unused reset tokens for this user
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });

      // Revoke ALL active sessions for the user across devices
      const revoked = await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          actorRole: user.role,
          action: "AUTH_PASSWORD_RESET_COMPLETED",
          entityType: "User",
          entityId: user.id,
          metadataSanitized: { revokedSessionCount: revoked.count },
        },
      });

      return revoked.count;
    });

    return {
      reset: true,
      revokedSessions,
      message: "Your password has been updated. Please sign in with your new password.",
    };
  }
}

export const defaultPasswordRecoveryService = new PasswordRecoveryService();
