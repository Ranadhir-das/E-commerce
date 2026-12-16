import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { getServerEnv } from "@/config/env";
import { getPrismaClient } from "@/server/db/prisma";
import {
  defaultPasswordHasher,
  type PasswordHasher,
} from "@/server/auth/password-hasher";
import {
  AuthError,
  type SessionMetadata,
} from "@/server/auth/session-service";
import { generateOpaqueToken, hashOpaqueToken } from "@/server/auth/tokens";
import { DomainError } from "@/server/services/domain-errors";
import type { AuthenticatedSession } from "@/types/auth";
import type { CustomerProfileDTO } from "@/types/account";

export interface PasswordChangeResult {
  rawToken: string;
  expiresAt: Date;
  revokedSessions: number;
}

export class AccountService {
  private readonly prisma?: PrismaClient;
  private readonly hasher: PasswordHasher;
  private readonly sessionTtlDays?: number;

  constructor(options?: {
    prisma?: PrismaClient;
    hasher?: PasswordHasher;
    sessionTtlDays?: number;
  }) {
    this.prisma = options?.prisma;
    this.hasher = options?.hasher ?? defaultPasswordHasher;
    this.sessionTtlDays = options?.sessionTtlDays;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  private getSessionTtlDays(): number {
    return this.sessionTtlDays ?? getServerEnv().SESSION_TTL_DAYS;
  }

  async getProfile(userId: string): Promise<CustomerProfileDTO> {
    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        role: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        _count: {
          select: {
            addresses: true,
            wishlists: true,
          },
        },
      },
    });

    if (!user) {
      throw new AuthError(404, "USER_NOT_FOUND", "Customer account was not found.");
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      status: user.status,
      emailChangeSupported: false,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
      addressCount: user._count.addresses,
      wishlistCount: user._count.wishlists,
    };
  }

  /**
   * Updates strictly customer-editable profile fields (name & mobile).
   * Email remains read-only in Gate D (ADR-020); role/status/id are immutable.
   */
  async updateProfile(
    userId: string,
    input: { name: string; mobile: string },
  ): Promise<CustomerProfileDTO> {
    const existing = await this.db.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });

    if (!existing) {
      throw new AuthError(404, "USER_NOT_FOUND", "Customer account was not found.");
    }
    if (existing.status !== "ACTIVE") {
      throw new AuthError(
        403,
        "ACCOUNT_SUSPENDED",
        "This account is currently unavailable.",
      );
    }

    await this.db.user.update({
      where: { id: userId },
      data: {
        name: input.name.trim(),
        mobile: input.mobile.trim(),
      },
    });

    return this.getProfile(userId);
  }

  /**
   * Serializes password changes with a row-level lock on `users`, verifies
   * the current password against the locked record, hashes the new password,
   * revokes all existing sessions (including other devices), and issues one
   * freshly rotated session for the active caller.
   */
  async changePassword(
    authenticated: AuthenticatedSession,
    input: { currentPassword: string; newPassword: string },
    metadata: SessionMetadata = {},
    now: Date = new Date(),
  ): Promise<PasswordChangeResult> {
    if (input.currentPassword === input.newPassword) {
      throw new DomainError(
        422,
        "PASSWORD_UNCHANGED",
        "New password must be different from your current password.",
      );
    }

    const nextHash = await this.hasher.hash(input.newPassword);
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(
      now.getTime() + this.getSessionTtlDays() * 24 * 60 * 60 * 1000,
    );

    const revokedSessions = await this.db.$transaction(async (tx) => {
      const lockedUsers = await tx.$queryRaw<
        Array<{ id: string; password_hash: string; status: string }>
      >`
        SELECT id, password_hash, status
        FROM users
        WHERE id = ${authenticated.user.id}::uuid
        FOR UPDATE
      `;

      const lockedUser = lockedUsers[0];
      if (!lockedUser) {
        throw new AuthError(404, "USER_NOT_FOUND", "Customer account was not found.");
      }
      if (lockedUser.status !== "ACTIVE") {
        throw new AuthError(
          403,
          "ACCOUNT_SUSPENDED",
          "This account is currently unavailable.",
        );
      }

      // Ensure the calling session is still valid at lock time (guards concurrent change/logout)
      const currentSession = await tx.session.findUnique({
        where: { id: authenticated.session.id },
        select: { id: true, revokedAt: true, expiresAt: true },
      });
      if (
        !currentSession ||
        currentSession.revokedAt !== null ||
        currentSession.expiresAt.getTime() <= now.getTime()
      ) {
        throw new AuthError(
          401,
          "SESSION_REVOKED",
          "Your session is no longer active. Please sign in again.",
        );
      }

      const validCurrent = await this.hasher.verify(
        input.currentPassword,
        lockedUser.password_hash,
      );
      if (!validCurrent) {
        throw new DomainError(
          400,
          "CURRENT_PASSWORD_INCORRECT",
          "Current password is incorrect.",
        );
      }

      await tx.user.update({
        where: { id: lockedUser.id },
        data: { passwordHash: nextHash },
      });

      // Revoke ALL active sessions (including current + all other devices)
      const revoked = await tx.session.updateMany({
        where: { userId: lockedUser.id, revokedAt: null },
        data: { revokedAt: now },
      });

      // Issue a freshly rotated session for the active caller
      await tx.session.create({
        data: {
          userId: lockedUser.id,
          tokenHash,
          expiresAt,
          ipAddress: metadata.ipAddress ? metadata.ipAddress.slice(0, 64) : null,
          userAgent: metadata.userAgent ? metadata.userAgent.slice(0, 512) : null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: lockedUser.id,
          actorRole: authenticated.user.role,
          action: "AUTH_PASSWORD_CHANGED",
          entityType: "User",
          entityId: lockedUser.id,
          metadataSanitized: { revokedSessionCount: revoked.count },
        },
      });

      return revoked.count;
    });

    return {
      rawToken,
      expiresAt,
      revokedSessions,
    };
  }
}

export const defaultAccountService = new AccountService();
