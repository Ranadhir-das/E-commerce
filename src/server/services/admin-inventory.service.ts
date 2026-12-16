import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { computeAvailableStock } from "@/server/services/catalogue.service";
import { DomainError } from "@/server/services/domain-errors";
import type { AuthenticatedSession } from "@/types/auth";

export interface AdminInventoryItemDTO {
  variantId: string;
  productId: string;
  productTitle: string;
  productSlug: string;
  productStatus: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  sku: string;
  packLabel: string;
  isCombo: boolean;
  isActive: boolean;
  pricePaise: number;
  stockOnHand: number;
  stockReserved: number;
  availableStock: number;
  effectiveThreshold: number;
  stockState: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
  updatedAt: string;
}

export interface InventoryMovementDTO {
  id: string;
  variantId: string;
  sku: string;
  packLabel: string;
  productTitle: string;
  movementType: string;
  quantityDelta: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  actorName: string | null;
  actorEmail: string | null;
  createdAt: string;
}

export class AdminInventoryService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async listInventory(options: {
    page?: number;
    limit?: number;
    q?: string;
    stockFilter?: "all" | "low_stock" | "out_of_stock" | "in_stock";
  } = {}): Promise<{
    items: AdminInventoryItemDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    defaultThreshold: number;
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 25));
    const q = options.q?.trim() || undefined;

    const settings = await this.db.storeSetting.findUnique({
      where: { id: 1 },
      select: { defaultLowStockThreshold: true },
    });
    const defaultThreshold = settings?.defaultLowStockThreshold ?? 5;

    const where: Prisma.ProductVariantWhereInput = {
      deletedAt: null,
      product: { deletedAt: null },
      ...(q
        ? {
            OR: [
              { sku: { contains: q, mode: "insensitive" } },
              { packLabel: { contains: q, mode: "insensitive" } },
              { product: { title: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const rows = await this.db.productVariant.findMany({
      where,
      orderBy: [{ stockOnHand: "asc" }, { sku: "asc" }],
      include: {
        product: {
          select: { id: true, title: true, slug: true, status: true },
        },
      },
    });

    const mapped: AdminInventoryItemDTO[] = rows.map((v) => {
      const available = computeAvailableStock(v.stockOnHand, v.stockReserved);
      const effectiveThreshold = v.lowStockThreshold ?? defaultThreshold;
      const stockState: AdminInventoryItemDTO["stockState"] =
        available <= 0
          ? "OUT_OF_STOCK"
          : available <= effectiveThreshold
            ? "LOW_STOCK"
            : "IN_STOCK";

      return {
        variantId: v.id,
        productId: v.product.id,
        productTitle: v.product.title,
        productSlug: v.product.slug,
        productStatus: v.product.status,
        sku: v.sku,
        packLabel: v.packLabel,
        isCombo: v.isCombo,
        isActive: v.isActive,
        pricePaise: v.pricePaise,
        stockOnHand: v.stockOnHand,
        stockReserved: v.stockReserved,
        availableStock: available,
        effectiveThreshold,
        stockState,
        updatedAt: v.updatedAt.toISOString(),
      };
    });

    const filtered = mapped.filter((item) => {
      if (options.stockFilter === "out_of_stock") return item.stockState === "OUT_OF_STOCK";
      if (options.stockFilter === "low_stock") return item.stockState === "LOW_STOCK";
      if (options.stockFilter === "in_stock") return item.stockState === "IN_STOCK";
      return true;
    });

    const total = filtered.length;
    const items = filtered.slice((page - 1) * limit, page * limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      defaultThreshold,
    };
  }

  /**
   * Concurrency-safe transactional stock adjustment locked via PostgreSQL `FOR UPDATE`.
   * Prevents negative inventory, stock below active reservations, and lost concurrent updates,
   * while atomically writing both `inventory_movements` and `audit_logs`.
   */
  async adjustStock(
    admin: AuthenticatedSession,
    input: { variantId: string; quantityDelta: number; reason: string },
  ): Promise<{
    variantId: string;
    sku: string;
    stockBefore: number;
    stockAfter: number;
    stockReserved: number;
    availableStock: number;
    movementId: string;
  }> {
    if (!Number.isInteger(input.quantityDelta) || input.quantityDelta === 0) {
      throw new DomainError(
        422,
        "INVALID_STOCK_DELTA",
        "Stock adjustment must be a non-zero whole number.",
      );
    }

    return this.db.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          sku: string;
          stock_on_hand: number;
          stock_reserved: number;
          deleted_at: Date | null;
        }>
      >`
        SELECT id, sku, stock_on_hand, stock_reserved, deleted_at
        FROM product_variants
        WHERE id = ${input.variantId}::uuid
        FOR UPDATE
      `;

      const locked = lockedRows[0];
      if (!locked || locked.deleted_at !== null) {
        throw new DomainError(
          404,
          "VARIANT_NOT_FOUND",
          "Product variant was not found.",
        );
      }

      const stockBefore = locked.stock_on_hand;
      const stockAfter = stockBefore + input.quantityDelta;

      if (stockAfter < 0) {
        throw new DomainError(
          409,
          "NEGATIVE_STOCK_FORBIDDEN",
          `Adjustment would result in negative stock (${stockAfter}). Current on-hand stock is ${stockBefore}.`,
        );
      }

      if (stockAfter < locked.stock_reserved) {
        throw new DomainError(
          409,
          "BELOW_RESERVED_STOCK",
          `Cannot reduce on-hand stock (${stockAfter}) below active reserved stock (${locked.stock_reserved}).`,
        );
      }

      await tx.productVariant.update({
        where: { id: locked.id },
        data: { stockOnHand: stockAfter },
      });

      const movement = await tx.inventoryMovement.create({
        data: {
          variantId: locked.id,
          actorUserId: admin.user.id,
          movementType: "ADMIN_ADJUSTMENT",
          quantityDelta: input.quantityDelta,
          stockBefore,
          stockAfter,
          reason: input.reason.trim(),
        },
        select: { id: true },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "INVENTORY_ADJUSTED",
        entityType: "ProductVariant",
        entityId: locked.id,
        metadata: {
          sku: locked.sku,
          quantityDelta: input.quantityDelta,
          stockBefore,
          stockAfter,
          reason: input.reason.trim(),
          movementId: movement.id,
        },
      });

      return {
        variantId: locked.id,
        sku: locked.sku,
        stockBefore,
        stockAfter,
        stockReserved: locked.stock_reserved,
        availableStock: computeAvailableStock(stockAfter, locked.stock_reserved),
        movementId: movement.id,
      };
    });
  }

  async listMovements(options: {
    page?: number;
    limit?: number;
    variantId?: string;
  } = {}): Promise<{
    items: InventoryMovementDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 25));
    const where: Prisma.InventoryMovementWhereInput = options.variantId
      ? { variantId: options.variantId }
      : {};

    const [total, rows] = await Promise.all([
      this.db.inventoryMovement.count({ where }),
      this.db.inventoryMovement.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          variant: {
            select: {
              sku: true,
              packLabel: true,
              product: { select: { title: true } },
            },
          },
          actor: { select: { name: true, email: true } },
        },
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        variantId: row.variantId,
        sku: row.variant.sku,
        packLabel: row.variant.packLabel,
        productTitle: row.variant.product.title,
        movementType: row.movementType,
        quantityDelta: row.quantityDelta,
        stockBefore: row.stockBefore,
        stockAfter: row.stockAfter,
        reason: row.reason,
        actorName: row.actor?.name ?? null,
        actorEmail: row.actor?.email ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }
}

export const defaultAdminInventoryService = new AdminInventoryService();
