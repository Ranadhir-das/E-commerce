import "server-only";
import type { Coupon, Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { DomainError } from "@/server/services/domain-errors";
import type { AuthenticatedSession } from "@/types/auth";
import type { z } from "zod";
import type { adminCouponSchema } from "@/server/validation/admin";

export type AdminCouponInput = z.infer<typeof adminCouponSchema>;

export interface AdminCouponDTO {
  id: string;
  code: string;
  description: string | null;
  discountType: "PERCENTAGE" | "FIXED";
  discountValue: number;
  maxDiscountPaise: number | null;
  minOrderPaise: number;
  maxUses: number | null;
  maxUsesPerUser: number | null;
  usedCount: number;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  isCurrentlyExpired: boolean;
  createdAt: string;
  updatedAt: string;
}

function toAdminCouponDTO(c: Coupon, now = new Date()): AdminCouponDTO {
  return {
    id: c.id,
    code: c.code,
    description: c.description,
    discountType: c.discountType,
    discountValue: c.discountValue,
    maxDiscountPaise: c.maxDiscountPaise,
    minOrderPaise: c.minOrderPaise,
    maxUses: c.maxUses,
    maxUsesPerUser: c.maxUsesPerUser,
    usedCount: c.usedCount,
    startsAt: c.startsAt ? c.startsAt.toISOString() : null,
    expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
    isActive: c.isActive,
    isCurrentlyExpired: Boolean(c.expiresAt && c.expiresAt.getTime() < now.getTime()),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

export class AdminCouponsService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async listCoupons(options: {
    page?: number;
    limit?: number;
    q?: string;
    status?: "all" | "active" | "inactive" | "expired";
  } = {}): Promise<{
    items: AdminCouponDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 20));
    const q = options.q?.trim();
    const now = new Date();

    const where: Prisma.CouponWhereInput = {
      ...(q
        ? {
            OR: [
              { code: { contains: q.toUpperCase(), mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(options.status === "active"
        ? {
            isActive: true,
            OR: [{ expiresAt: null }, { expiresAt: { gte: now } }],
          }
        : options.status === "inactive"
          ? { isActive: false }
          : options.status === "expired"
            ? { expiresAt: { lt: now } }
            : {}),
    };

    const [total, rows] = await Promise.all([
      this.db.coupon.count({ where }),
      this.db.coupon.findMany({
        where,
        orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: rows.map((row) => toAdminCouponDTO(row, now)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async createCoupon(
    admin: AuthenticatedSession,
    input: AdminCouponInput,
  ): Promise<AdminCouponDTO> {
    const normalizedCode = input.code.trim().toUpperCase();

    const existing = await this.db.coupon.findUnique({
      where: { code: normalizedCode },
      select: { id: true },
    });
    if (existing) {
      throw new DomainError(
        409,
        "DUPLICATE_COUPON_CODE",
        `Coupon code "${normalizedCode}" already exists.`,
      );
    }

    const created = await this.db.$transaction(async (tx) => {
      const coupon = await tx.coupon.create({
        data: {
          code: normalizedCode,
          description: input.description,
          discountType: input.discountType,
          discountValue: input.discountValue,
          maxDiscountPaise: input.maxDiscountPaise ?? null,
          minOrderPaise: input.minOrderPaise,
          maxUses: input.maxUses ?? null,
          maxUsesPerUser: input.maxUsesPerUser ?? null,
          usedCount: 0,
          startsAt: input.startsAt,
          expiresAt: input.expiresAt,
          isActive: input.isActive,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "COUPON_CREATED",
        entityType: "Coupon",
        entityId: coupon.id,
        metadata: {
          code: coupon.code,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          minOrderPaise: coupon.minOrderPaise,
          isActive: coupon.isActive,
        },
      });

      return coupon;
    });

    return toAdminCouponDTO(created);
  }

  async updateCoupon(
    admin: AuthenticatedSession,
    id: string,
    input: AdminCouponInput,
  ): Promise<AdminCouponDTO> {
    const existing = await this.db.coupon.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "COUPON_NOT_FOUND", "Coupon not found.");
    }

    const normalizedCode = input.code.trim().toUpperCase();
    if (normalizedCode !== existing.code) {
      const conflict = await this.db.coupon.findUnique({
        where: { code: normalizedCode },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new DomainError(
          409,
          "DUPLICATE_COUPON_CODE",
          `Coupon code "${normalizedCode}" already exists.`,
        );
      }
    }

    const updated = await this.db.$transaction(async (tx) => {
      // Explicitly omit `usedCount`: redemption counters are system-managed only.
      const coupon = await tx.coupon.update({
        where: { id },
        data: {
          code: normalizedCode,
          description: input.description,
          discountType: input.discountType,
          discountValue: input.discountValue,
          maxDiscountPaise: input.maxDiscountPaise ?? null,
          minOrderPaise: input.minOrderPaise,
          maxUses: input.maxUses ?? null,
          maxUsesPerUser: input.maxUsesPerUser ?? null,
          startsAt: input.startsAt,
          expiresAt: input.expiresAt,
          isActive: input.isActive,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "COUPON_UPDATED",
        entityType: "Coupon",
        entityId: coupon.id,
        metadata: {
          code: coupon.code,
          previousActive: existing.isActive,
          isActive: coupon.isActive,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
        },
      });

      return coupon;
    });

    return toAdminCouponDTO(updated);
  }

  /**
   * Safe delete or deactivate: if the coupon has historical redemptions (`usedCount > 0`),
   * it is safely deactivated instead of deleted to preserve historical order integrity.
   */
  async deleteOrDeactivateCoupon(
    admin: AuthenticatedSession,
    id: string,
  ): Promise<{ mode: "deleted" | "deactivated"; id: string }> {
    const existing = await this.db.coupon.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "COUPON_NOT_FOUND", "Coupon not found.");
    }

    if (existing.usedCount > 0) {
      await this.db.$transaction(async (tx) => {
        await tx.coupon.update({
          where: { id },
          data: { isActive: false },
        });
        await recordAuditLog(tx, {
          actorUserId: admin.user.id,
          actorRole: admin.user.role,
          action: "COUPON_DEACTIVATED",
          entityType: "Coupon",
          entityId: id,
          metadata: {
            code: existing.code,
            reason: "Preserved because redemption count is non-zero",
            usedCount: existing.usedCount,
          },
        });
      });
      return { mode: "deactivated", id };
    }

    await this.db.$transaction(async (tx) => {
      await tx.cart.updateMany({
        where: { couponId: id },
        data: { couponId: null },
      });
      await tx.coupon.delete({ where: { id } });
      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "COUPON_DELETED",
        entityType: "Coupon",
        entityId: id,
        metadata: { code: existing.code },
      });
    });

    return { mode: "deleted", id };
  }
}

export const defaultAdminCouponsService = new AdminCouponsService();
