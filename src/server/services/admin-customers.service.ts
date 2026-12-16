import "server-only";
import type { Prisma, PrismaClient, UserStatus } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { DomainError } from "@/server/services/domain-errors";
import type { AuthenticatedSession } from "@/types/auth";

export interface AdminCustomerListItemDTO {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
  addressCount: number;
  wishlistCount: number;
  activeSessionCount: number;
}

export interface AdminCustomerDetailDTO extends AdminCustomerListItemDTO {
  updatedAt: string;
  addresses: Array<{
    id: string;
    label: string | null;
    recipientName: string;
    phone: string;
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    isDefault: boolean;
  }>;
  wishlistItems: Array<{
    id: string;
    productId: string;
    productTitle: string;
    productSlug: string;
    createdAt: string;
  }>;
}

export class AdminCustomersService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async listCustomers(options: {
    page?: number;
    limit?: number;
    q?: string;
    status?: UserStatus;
  } = {}): Promise<{
    items: AdminCustomerListItemDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 20));
    const q = options.q?.trim();
    const now = new Date();

    const where: Prisma.UserWhereInput = {
      role: "CUSTOMER",
      ...(options.status ? { status: options.status } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { mobile: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.db.user.count({ where }),
      this.db.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          mobile: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          _count: {
            select: {
              addresses: true,
              wishlists: true,
              sessions: {
                where: {
                  revokedAt: null,
                  expiresAt: { gt: now },
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      items: rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        mobile: u.mobile,
        status: u.status,
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
        createdAt: u.createdAt.toISOString(),
        addressCount: u._count.addresses,
        wishlistCount: u._count.wishlists,
        activeSessionCount: u._count.sessions,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /**
   * Returns a safe customer summary. Strictly scoped to `role: "CUSTOMER"` and
   * NEVER selects `passwordHash`, session tokens, or password reset tokens.
   */
  async getCustomerById(id: string): Promise<AdminCustomerDetailDTO> {
    const now = new Date();
    const user = await this.db.user.findFirst({
      where: { id, role: "CUSTOMER" },
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        addresses: {
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
          select: {
            id: true,
            label: true,
            recipientName: true,
            phone: true,
            line1: true,
            line2: true,
            landmark: true,
            city: true,
            state: true,
            postalCode: true,
            country: true,
            isDefault: true,
          },
        },
        wishlists: {
          orderBy: { createdAt: "desc" },
          take: 50,
          select: {
            id: true,
            productId: true,
            createdAt: true,
            product: {
              select: {
                title: true,
                slug: true,
              },
            },
          },
        },
        _count: {
          select: {
            addresses: true,
            wishlists: true,
            sessions: {
              where: {
                revokedAt: null,
                expiresAt: { gt: now },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new DomainError(404, "CUSTOMER_NOT_FOUND", "Customer account not found.");
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      status: user.status,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      addressCount: user._count.addresses,
      wishlistCount: user._count.wishlists,
      activeSessionCount: user._count.sessions,
      addresses: user.addresses,
      wishlistItems: user.wishlists.map((w) => ({
        id: w.id,
        productId: w.productId,
        productTitle: w.product.title,
        productSlug: w.product.slug,
        createdAt: w.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Suspends or reactivates a CUSTOMER account.
   * When suspending, atomically revokes ALL active sessions so the customer is
   * locked out immediately across all devices while preserving saved records.
   * Never alters ADMIN accounts or escalates privileges.
   */
  async updateCustomerStatus(
    admin: AuthenticatedSession,
    customerId: string,
    input: { status: UserStatus; reason: string | null },
  ): Promise<{ customer: AdminCustomerDetailDTO; revokedSessionCount: number }> {
    const existing = await this.db.user.findUnique({
      where: { id: customerId },
      select: { id: true, role: true, status: true, email: true },
    });

    if (!existing) {
      throw new DomainError(404, "CUSTOMER_NOT_FOUND", "Customer account not found.");
    }
    if (existing.role !== "CUSTOMER") {
      throw new DomainError(
        403,
        "ADMIN_ACCOUNT_PROTECTED",
        "Administrator accounts cannot be modified through the customer management module.",
      );
    }

    const now = new Date();
    const revokedSessionCount = await this.db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: customerId },
        data: { status: input.status },
      });

      let revoked = 0;
      if (input.status === "SUSPENDED") {
        const res = await tx.session.updateMany({
          where: {
            userId: customerId,
            revokedAt: null,
          },
          data: { revokedAt: now },
        });
        revoked = res.count;
      }

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action:
          input.status === "SUSPENDED"
            ? "CUSTOMER_SUSPENDED"
            : "CUSTOMER_REACTIVATED",
        entityType: "User",
        entityId: customerId,
        metadata: {
          previousStatus: existing.status,
          newStatus: input.status,
          revokedSessionCount: revoked,
          reason: input.reason ?? null,
        },
      });

      return revoked;
    });

    const customer = await this.getCustomerById(customerId);
    return { customer, revokedSessionCount };
  }
}

export const defaultAdminCustomersService = new AdminCustomersService();
