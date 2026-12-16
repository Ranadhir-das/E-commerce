import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { computeAvailableStock } from "@/server/services/catalogue.service";
import { DomainError } from "@/server/services/domain-errors";
import type { AuthenticatedSession } from "@/types/auth";
import type { z } from "zod";
import type {
  adminCategorySchema,
  adminProductImageAttachSchema,
  adminProductImageUpdateSchema,
  adminProductSchema,
  adminVariantCreateSchema,
  adminVariantUpdateSchema,
} from "@/server/validation/admin";

type CategoryInput = z.infer<typeof adminCategorySchema>;
type ProductInput = z.infer<typeof adminProductSchema>;
type ProductImageAttachInput = z.infer<typeof adminProductImageAttachSchema>;
type ProductImageUpdateInput = z.infer<typeof adminProductImageUpdateSchema>;
type VariantCreateInput = z.infer<typeof adminVariantCreateSchema>;
type VariantUpdateInput = z.infer<typeof adminVariantUpdateSchema>;

export interface AdminCategoryDTO {
  id: string;
  parentId: string | null;
  parentName: string | null;
  name: string;
  nameHi: string | null;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  metaTitle: string | null;
  metaDescription: string | null;
  productCount: number;
  childCount: number;
  updatedAt: string;
}

export interface AdminProductListItemDTO {
  id: string;
  slug: string;
  title: string;
  titleHi: string | null;
  categoryId: string;
  categoryName: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  isFeatured: boolean;
  isSyntheticDemo: boolean;
  complianceReviewedAt: string | null;
  thumbnailUrl: string | null;
  skus: string[];
  variantCount: number;
  minPricePaise: number | null;
  maxPricePaise: number | null;
  totalAvailableStock: number;
  updatedAt: string;
}

export interface AdminProductDetailDTO {
  id: string;
  categoryId: string;
  categoryName: string;
  title: string;
  titleHi: string | null;
  slug: string;
  shortDescription: string | null;
  description: string;
  descriptionHi: string | null;
  ingredients: string | null;
  benefits: string | null;
  directionsForUse: string | null;
  precautions: string | null;
  licenceInfo: string | null;
  manufacturerDetails: string | null;
  disclaimer: string | null;
  hsnCode: string | null;
  gstRateBps: number;
  badges: string[];
  isFeatured: boolean;
  isSyntheticDemo: boolean;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  complianceReviewedAt: string | null;
  complianceReviewedById: string | null;
  internalComplianceNotes: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  createdAt: string;
  updatedAt: string;
  images: Array<{
    id: string;
    url: string;
    altText: string;
    width: number | null;
    height: number | null;
    isPrimary: boolean;
    sortOrder: number;
  }>;
  variants: Array<{
    id: string;
    sku: string;
    packLabel: string;
    packLabelHi: string | null;
    isCombo: boolean;
    mrpPaise: number;
    pricePaise: number;
    stockOnHand: number;
    stockReserved: number;
    availableStock: number;
    lowStockThreshold: number | null;
    weightGrams: number | null;
    isActive: boolean;
    sortOrder: number;
  }>;
}

function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }
  const code = String((error as { code?: unknown }).code);
  return code === "P2002" || code === "23505";
}

export class AdminCatalogueService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  // =========================================================================
  // CATEGORIES
  // =========================================================================

  async listCategories(options: { q?: string } = {}): Promise<AdminCategoryDTO[]> {
    const q = options.q?.trim() || undefined;
    const rows = await this.db.category.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { slug: { contains: q, mode: "insensitive" } },
              { nameHi: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
      include: {
        parent: { select: { name: true } },
        _count: {
          select: {
            products: { where: { deletedAt: null } },
            children: true,
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      parentId: row.parentId,
      parentName: row.parent?.name ?? null,
      name: row.name,
      nameHi: row.nameHi,
      slug: row.slug,
      description: row.description,
      imageUrl: row.imageUrl,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      metaTitle: row.metaTitle,
      metaDescription: row.metaDescription,
      productCount: row._count.products,
      childCount: row._count.children,
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  private async assertNoCategoryCycle(
    tx: Prisma.TransactionClient,
    categoryId: string,
    candidateParentId: string | null,
  ): Promise<void> {
    if (!candidateParentId) return;
    if (candidateParentId === categoryId) {
      throw new DomainError(
        400,
        "CIRCULAR_CATEGORY_HIERARCHY",
        "A category cannot be its own parent.",
      );
    }

    const visited = new Set<string>([categoryId]);
    let cursor: string | null = candidateParentId;
    let depth = 0;

    while (cursor && depth < 25) {
      if (visited.has(cursor)) {
        throw new DomainError(
          400,
          "CIRCULAR_CATEGORY_HIERARCHY",
          "Selected parent would create a circular category hierarchy.",
        );
      }
      visited.add(cursor);
      const node: { id: string; parentId: string | null } | null =
        await tx.category.findUnique({
          where: { id: cursor },
          select: { id: true, parentId: true },
        });
      if (!node) {
        throw new DomainError(
          404,
          "PARENT_CATEGORY_NOT_FOUND",
          "Selected parent category was not found.",
        );
      }
      cursor = node.parentId;
      depth += 1;
    }
  }

  async createCategory(
    admin: AuthenticatedSession,
    input: CategoryInput,
  ): Promise<AdminCategoryDTO> {
    try {
      const created = await this.db.$transaction(async (tx) => {
        if (input.parentId) {
          const parent = await tx.category.findUnique({
            where: { id: input.parentId },
            select: { id: true },
          });
          if (!parent) {
            throw new DomainError(
              404,
              "PARENT_CATEGORY_NOT_FOUND",
              "Selected parent category does not exist.",
            );
          }
        }

        const row = await tx.category.create({
          data: {
            parentId: input.parentId,
            name: input.name,
            nameHi: input.nameHi,
            slug: input.slug,
            description: input.description,
            imageUrl: input.imageUrl,
            isActive: input.isActive,
            sortOrder: input.sortOrder,
            metaTitle: input.metaTitle,
            metaDescription: input.metaDescription,
          },
          include: {
            parent: { select: { name: true } },
            _count: { select: { products: true, children: true } },
          },
        });

        await recordAuditLog(tx, {
          actorUserId: admin.user.id,
          actorRole: admin.user.role,
          action: "CATEGORY_CREATED",
          entityType: "Category",
          entityId: row.id,
          metadata: { slug: row.slug, name: row.name, isActive: row.isActive },
        });

        return row;
      });

      return {
        id: created.id,
        parentId: created.parentId,
        parentName: created.parent?.name ?? null,
        name: created.name,
        nameHi: created.nameHi,
        slug: created.slug,
        description: created.description,
        imageUrl: created.imageUrl,
        isActive: created.isActive,
        sortOrder: created.sortOrder,
        metaTitle: created.metaTitle,
        metaDescription: created.metaDescription,
        productCount: created._count.products,
        childCount: created._count.children,
        updatedAt: created.updatedAt.toISOString(),
      };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new DomainError(
          409,
          "DUPLICATE_SLUG",
          `A category with slug "${input.slug}" already exists.`,
        );
      }
      throw error;
    }
  }

  async updateCategory(
    admin: AuthenticatedSession,
    categoryId: string,
    input: CategoryInput,
  ): Promise<AdminCategoryDTO> {
    try {
      const updated = await this.db.$transaction(async (tx) => {
        const existing = await tx.category.findUnique({
          where: { id: categoryId },
        });
        if (!existing) {
          throw new DomainError(404, "CATEGORY_NOT_FOUND", "Category not found.");
        }

        await this.assertNoCategoryCycle(tx, categoryId, input.parentId);

        const row = await tx.category.update({
          where: { id: categoryId },
          data: {
            parentId: input.parentId,
            name: input.name,
            nameHi: input.nameHi,
            slug: input.slug,
            description: input.description,
            imageUrl: input.imageUrl,
            isActive: input.isActive,
            sortOrder: input.sortOrder,
            metaTitle: input.metaTitle,
            metaDescription: input.metaDescription,
          },
          include: {
            parent: { select: { name: true } },
            _count: {
              select: {
                products: { where: { deletedAt: null } },
                children: true,
              },
            },
          },
        });

        await recordAuditLog(tx, {
          actorUserId: admin.user.id,
          actorRole: admin.user.role,
          action: "CATEGORY_UPDATED",
          entityType: "Category",
          entityId: row.id,
          metadata: {
            slug: row.slug,
            isActive: row.isActive,
            parentId: row.parentId,
          },
        });

        return row;
      });

      return {
        id: updated.id,
        parentId: updated.parentId,
        parentName: updated.parent?.name ?? null,
        name: updated.name,
        nameHi: updated.nameHi,
        slug: updated.slug,
        description: updated.description,
        imageUrl: updated.imageUrl,
        isActive: updated.isActive,
        sortOrder: updated.sortOrder,
        metaTitle: updated.metaTitle,
        metaDescription: updated.metaDescription,
        productCount: updated._count.products,
        childCount: updated._count.children,
        updatedAt: updated.updatedAt.toISOString(),
      };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new DomainError(
          409,
          "DUPLICATE_SLUG",
          `A category with slug "${input.slug}" already exists.`,
        );
      }
      throw error;
    }
  }

  async deleteCategory(
    admin: AuthenticatedSession,
    categoryId: string,
  ): Promise<{ deletedId: string }> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.category.findUnique({
        where: { id: categoryId },
        include: {
          _count: { select: { products: true, children: true } },
        },
      });
      if (!existing) {
        throw new DomainError(404, "CATEGORY_NOT_FOUND", "Category not found.");
      }

      if (existing._count.products > 0) {
        throw new DomainError(
          409,
          "CATEGORY_HAS_PRODUCTS",
          `Cannot delete "${existing.name}" because ${existing._count.products} product${existing._count.products === 1 ? "" : "s"} belong to it. Reassign products or deactivate the category instead.`,
        );
      }

      if (existing._count.children > 0) {
        throw new DomainError(
          409,
          "CATEGORY_HAS_CHILDREN",
          `Cannot delete "${existing.name}" while ${existing._count.children} subcategor${existing._count.children === 1 ? "y exists" : "ies exist"}. Remove or reassign subcategories first.`,
        );
      }

      await tx.category.delete({ where: { id: categoryId } });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "CATEGORY_DELETED",
        entityType: "Category",
        entityId: existing.id,
        metadata: { slug: existing.slug, name: existing.name },
      });

      return { deletedId: existing.id };
    });
  }

  // =========================================================================
  // PRODUCTS & PUBLICATION VALIDATION
  // =========================================================================

  async listProducts(options: {
    page?: number;
    limit?: number;
    q?: string;
    categoryId?: string;
    status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
    stockFilter?: "all" | "in_stock" | "low_stock" | "out_of_stock";
  } = {}): Promise<{
    items: AdminProductListItemDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 15));
    const q = options.q?.trim() || undefined;

    const settings = await this.db.storeSetting.findUnique({
      where: { id: 1 },
      select: { defaultLowStockThreshold: true },
    });
    const defaultThreshold = settings?.defaultLowStockThreshold ?? 5;

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      ...(options.categoryId ? { categoryId: options.categoryId } : {}),
      ...(options.status ? { status: options.status } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { slug: { contains: q, mode: "insensitive" } },
              {
                variants: {
                  some: {
                    sku: { contains: q, mode: "insensitive" },
                    deletedAt: null,
                  },
                },
              },
            ],
          }
        : {}),
    };

    const allMatched = await this.db.product.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      include: {
        category: { select: { name: true } },
        images: {
          orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
          take: 1,
        },
        variants: {
          where: { deletedAt: null },
          orderBy: { sortOrder: "asc" },
        },
      },
    });

    const mapped = allMatched.map((p) => {
      const activeVariants = p.variants.filter((v) => v.isActive);
      const prices = activeVariants.map((v) => v.pricePaise);
      const totalAvailableStock = activeVariants.reduce(
        (sum, v) => sum + computeAvailableStock(v.stockOnHand, v.stockReserved),
        0,
      );
      const hasLowStock = activeVariants.some((v) => {
        const avail = computeAvailableStock(v.stockOnHand, v.stockReserved);
        const threshold = v.lowStockThreshold ?? defaultThreshold;
        return avail > 0 && avail <= threshold;
      });
      const isOutOfStock = activeVariants.length === 0 || totalAvailableStock <= 0;

      return {
        dto: {
          id: p.id,
          slug: p.slug,
          title: p.title,
          titleHi: p.titleHi,
          categoryId: p.categoryId,
          categoryName: p.category.name,
          status: p.status,
          isFeatured: p.isFeatured,
          isSyntheticDemo: p.isSyntheticDemo,
          complianceReviewedAt: p.complianceReviewedAt
            ? p.complianceReviewedAt.toISOString()
            : null,
          thumbnailUrl: p.images[0]?.url ?? null,
          skus: p.variants.map((v) => v.sku),
          variantCount: p.variants.length,
          minPricePaise: prices.length > 0 ? Math.min(...prices) : null,
          maxPricePaise: prices.length > 0 ? Math.max(...prices) : null,
          totalAvailableStock,
          updatedAt: p.updatedAt.toISOString(),
        } satisfies AdminProductListItemDTO,
        hasLowStock,
        isOutOfStock,
      };
    });

    const filtered = mapped.filter((item) => {
      if (options.stockFilter === "out_of_stock") return item.isOutOfStock;
      if (options.stockFilter === "low_stock") return item.hasLowStock;
      if (options.stockFilter === "in_stock") return !item.isOutOfStock;
      return true;
    });

    const total = filtered.length;
    const slice = filtered
      .slice((page - 1) * limit, page * limit)
      .map((i) => i.dto);

    return {
      items: slice,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getProductById(productId: string): Promise<AdminProductDetailDTO | null> {
    const p = await this.db.product.findFirst({
      where: { id: productId, deletedAt: null },
      include: {
        category: { select: { name: true } },
        images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
        variants: {
          where: { deletedAt: null },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        },
      },
    });
    if (!p) return null;

    return {
      id: p.id,
      categoryId: p.categoryId,
      categoryName: p.category.name,
      title: p.title,
      titleHi: p.titleHi,
      slug: p.slug,
      shortDescription: p.shortDescription,
      description: p.description,
      descriptionHi: p.descriptionHi,
      ingredients: p.ingredients,
      benefits: p.benefits,
      directionsForUse: p.directionsForUse,
      precautions: p.precautions,
      licenceInfo: p.licenceInfo,
      manufacturerDetails: p.manufacturerDetails,
      disclaimer: p.disclaimer,
      hsnCode: p.hsnCode,
      gstRateBps: p.gstRateBps,
      badges: p.badges,
      isFeatured: p.isFeatured,
      isSyntheticDemo: p.isSyntheticDemo,
      status: p.status,
      complianceReviewedAt: p.complianceReviewedAt
        ? p.complianceReviewedAt.toISOString()
        : null,
      complianceReviewedById: p.complianceReviewedById,
      internalComplianceNotes: p.internalComplianceNotes,
      metaTitle: p.metaTitle,
      metaDescription: p.metaDescription,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      images: p.images.map((img) => ({
        id: img.id,
        url: img.url,
        altText: img.altText,
        width: img.width,
        height: img.height,
        isPrimary: img.isPrimary,
        sortOrder: img.sortOrder,
      })),
      variants: p.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        packLabel: v.packLabel,
        packLabelHi: v.packLabelHi,
        isCombo: v.isCombo,
        mrpPaise: v.mrpPaise,
        pricePaise: v.pricePaise,
        stockOnHand: v.stockOnHand,
        stockReserved: v.stockReserved,
        availableStock: computeAvailableStock(v.stockOnHand, v.stockReserved),
        lowStockThreshold: v.lowStockThreshold,
        weightGrams: v.weightGrams,
        isActive: v.isActive,
        sortOrder: v.sortOrder,
      })),
    };
  }

  /**
   * Enforces explicit publication readiness before allowing status = PUBLISHED.
   */
  private async validateProductForPublication(
    tx: Prisma.TransactionClient,
    params: {
      productId: string | null;
      categoryId: string;
      disclaimer: string | null;
      isSyntheticDemo: boolean;
      complianceReviewed: boolean;
      existingComplianceReviewedAt: Date | null;
    },
  ): Promise<void> {
    const reasons: string[] = [];

    if (process.env.NODE_ENV === "production" && params.isSyntheticDemo) {
      reasons.push(
        "Synthetic demonstration products cannot be published in production.",
      );
    }

    const category = await tx.category.findUnique({
      where: { id: params.categoryId },
      select: { id: true, isActive: true },
    });
    if (!category || !category.isActive) {
      reasons.push("Product must belong to an active category before publishing.");
    }

    if (!params.disclaimer || params.disclaimer.trim().length < 15) {
      reasons.push(
        "A clear regulatory product disclaimer is required before publishing.",
      );
    }

    if (!params.complianceReviewed && !params.existingComplianceReviewedAt) {
      reasons.push(
        "Administrator compliance review confirmation must be checked before publishing.",
      );
    }

    if (!params.productId) {
      reasons.push(
        "Save the product as DRAFT first, then attach at least one product image and one active sellable variant before publishing.",
      );
    } else {
      const [imageCount, activeVariants] = await Promise.all([
        tx.productImage.count({ where: { productId: params.productId } }),
        tx.productVariant.findMany({
          where: {
            productId: params.productId,
            isActive: true,
            deletedAt: null,
          },
          select: { id: true, mrpPaise: true, pricePaise: true },
        }),
      ]);

      if (imageCount < 1) {
        reasons.push("At least one product image is required before publishing.");
      }

      const validVariants = activeVariants.filter(
        (v) => v.mrpPaise >= 100 && v.pricePaise >= 100 && v.pricePaise <= v.mrpPaise,
      );
      if (validVariants.length < 1) {
        reasons.push(
          "At least one active sellable variant with valid MRP and selling price is required before publishing.",
        );
      }
    }

    if (reasons.length > 0) {
      throw new DomainError(
        422,
        "PUBLICATION_VALIDATION_FAILED",
        `Cannot publish product yet: ${reasons.join(" ")}`,
        { status: reasons },
      );
    }
  }

  async createProduct(
    admin: AuthenticatedSession,
    input: ProductInput,
    now: Date = new Date(),
  ): Promise<AdminProductDetailDTO> {
    try {
      const createdId = await this.db.$transaction(async (tx) => {
        const category = await tx.category.findUnique({
          where: { id: input.categoryId },
          select: { id: true },
        });
        if (!category) {
          throw new DomainError(404, "CATEGORY_NOT_FOUND", "Category not found.");
        }

        if (input.status === "PUBLISHED") {
          await this.validateProductForPublication(tx, {
            productId: null,
            categoryId: input.categoryId,
            disclaimer: input.disclaimer,
            isSyntheticDemo: input.isSyntheticDemo,
            complianceReviewed: input.complianceReviewed,
            existingComplianceReviewedAt: null,
          });
        }

        const product = await tx.product.create({
          data: {
            categoryId: input.categoryId,
            title: input.title,
            titleHi: input.titleHi,
            slug: input.slug,
            shortDescription: input.shortDescription,
            description: input.description,
            descriptionHi: input.descriptionHi,
            ingredients: input.ingredients,
            benefits: input.benefits,
            directionsForUse: input.directionsForUse,
            precautions: input.precautions,
            licenceInfo: input.licenceInfo,
            manufacturerDetails: input.manufacturerDetails,
            disclaimer: input.disclaimer,
            hsnCode: input.hsnCode,
            gstRateBps: input.gstRateBps,
            badges: input.badges,
            isFeatured: input.status === "ARCHIVED" ? false : input.isFeatured,
            isSyntheticDemo: input.isSyntheticDemo,
            status: input.status,
            complianceReviewedAt: input.complianceReviewed ? now : null,
            complianceReviewedById: input.complianceReviewed ? admin.user.id : null,
            internalComplianceNotes: input.internalComplianceNotes,
            metaTitle: input.metaTitle,
            metaDescription: input.metaDescription,
          },
          select: { id: true, slug: true, title: true, status: true },
        });

        await recordAuditLog(tx, {
          actorUserId: admin.user.id,
          actorRole: admin.user.role,
          action: "PRODUCT_CREATED",
          entityType: "Product",
          entityId: product.id,
          metadata: {
            slug: product.slug,
            title: product.title,
            status: product.status,
          },
        });

        return product.id;
      });

      const detail = await this.getProductById(createdId);
      if (!detail) {
        throw new DomainError(500, "PRODUCT_LOAD_FAILED", "Created product could not be loaded.");
      }
      return detail;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new DomainError(
          409,
          "DUPLICATE_SLUG",
          `A product with slug "${input.slug}" already exists.`,
        );
      }
      throw error;
    }
  }

  async updateProduct(
    admin: AuthenticatedSession,
    productId: string,
    input: ProductInput,
    now: Date = new Date(),
  ): Promise<AdminProductDetailDTO> {
    try {
      await this.db.$transaction(async (tx) => {
        const existing = await tx.product.findFirst({
          where: { id: productId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainError(404, "PRODUCT_NOT_FOUND", "Product not found.");
        }

        const category = await tx.category.findUnique({
          where: { id: input.categoryId },
          select: { id: true },
        });
        if (!category) {
          throw new DomainError(404, "CATEGORY_NOT_FOUND", "Category not found.");
        }

        if (input.status === "PUBLISHED") {
          await this.validateProductForPublication(tx, {
            productId: existing.id,
            categoryId: input.categoryId,
            disclaimer: input.disclaimer,
            isSyntheticDemo: input.isSyntheticDemo,
            complianceReviewed: input.complianceReviewed,
            existingComplianceReviewedAt: existing.complianceReviewedAt,
          });
        }

        const nextReviewedAt = input.complianceReviewed
          ? existing.complianceReviewedAt ?? now
          : null;
        const nextReviewedBy = input.complianceReviewed
          ? existing.complianceReviewedById ?? admin.user.id
          : null;

        await tx.product.update({
          where: { id: existing.id },
          data: {
            categoryId: input.categoryId,
            title: input.title,
            titleHi: input.titleHi,
            slug: input.slug,
            shortDescription: input.shortDescription,
            description: input.description,
            descriptionHi: input.descriptionHi,
            ingredients: input.ingredients,
            benefits: input.benefits,
            directionsForUse: input.directionsForUse,
            precautions: input.precautions,
            licenceInfo: input.licenceInfo,
            manufacturerDetails: input.manufacturerDetails,
            disclaimer: input.disclaimer,
            hsnCode: input.hsnCode,
            gstRateBps: input.gstRateBps,
            badges: input.badges,
            isFeatured: input.status === "ARCHIVED" ? false : input.isFeatured,
            isSyntheticDemo: input.isSyntheticDemo,
            status: input.status,
            complianceReviewedAt: nextReviewedAt,
            complianceReviewedById: nextReviewedBy,
            internalComplianceNotes: input.internalComplianceNotes,
            metaTitle: input.metaTitle,
            metaDescription: input.metaDescription,
          },
        });

        const action =
          existing.status !== input.status
            ? input.status === "ARCHIVED"
              ? "PRODUCT_ARCHIVED"
              : "PRODUCT_PUBLICATION_CHANGED"
            : "PRODUCT_UPDATED";

        await recordAuditLog(tx, {
          actorUserId: admin.user.id,
          actorRole: admin.user.role,
          action,
          entityType: "Product",
          entityId: existing.id,
          metadata: {
            slug: input.slug,
            previousStatus: existing.status,
            status: input.status,
          },
        });
      });

      const detail = await this.getProductById(productId);
      if (!detail) {
        throw new DomainError(404, "PRODUCT_NOT_FOUND", "Product not found.");
      }
      return detail;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new DomainError(
          409,
          "DUPLICATE_SLUG",
          `A product with slug "${input.slug}" already exists.`,
        );
      }
      throw error;
    }
  }

  /**
   * Safe archival (never destructive deletion) so historical order snapshots and
   * cart/wishlist references remain intact while removing the product from public discovery.
   */
  async archiveProduct(
    admin: AuthenticatedSession,
    productId: string,
  ): Promise<AdminProductDetailDTO> {
    await this.db.$transaction(async (tx) => {
      const existing = await tx.product.findFirst({
        where: { id: productId, deletedAt: null },
      });
      if (!existing) {
        throw new DomainError(404, "PRODUCT_NOT_FOUND", "Product not found.");
      }

      await tx.product.update({
        where: { id: existing.id },
        data: {
          status: "ARCHIVED",
          isFeatured: false,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "PRODUCT_ARCHIVED",
        entityType: "Product",
        entityId: existing.id,
        metadata: { slug: existing.slug, previousStatus: existing.status },
      });
    });

    const detail = await this.getProductById(productId);
    if (!detail) {
      throw new DomainError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    }
    return detail;
  }

  // =========================================================================
  // PRODUCT IMAGES
  // =========================================================================

  async addProductImage(
    admin: AuthenticatedSession,
    productId: string,
    input: ProductImageAttachInput,
  ): Promise<AdminProductDetailDTO> {
    await this.db.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, deletedAt: null },
        select: { id: true, slug: true },
      });
      if (!product) {
        throw new DomainError(404, "PRODUCT_NOT_FOUND", "Product not found.");
      }

      const existingCount = await tx.productImage.count({
        where: { productId },
      });
      const makePrimary = existingCount === 0 || Boolean(input.isPrimary);
      if (makePrimary) {
        await tx.productImage.updateMany({
          where: { productId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const img = await tx.productImage.create({
        data: {
          productId,
          url: input.url,
          altText: input.altText,
          width: input.width ?? null,
          height: input.height ?? null,
          isPrimary: makePrimary,
          sortOrder: input.sortOrder,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "PRODUCT_IMAGE_ADDED",
        entityType: "Product",
        entityId: productId,
        metadata: { imageId: img.id, isPrimary: img.isPrimary },
      });
    });

    return (await this.getProductById(productId))!;
  }

  async updateProductImage(
    admin: AuthenticatedSession,
    productId: string,
    imageId: string,
    input: ProductImageUpdateInput,
  ): Promise<AdminProductDetailDTO> {
    await this.db.$transaction(async (tx) => {
      const existing = await tx.productImage.findFirst({
        where: { id: imageId, productId },
      });
      if (!existing) {
        throw new DomainError(404, "IMAGE_NOT_FOUND", "Product image not found.");
      }

      if (input.isPrimary === true) {
        await tx.productImage.updateMany({
          where: { productId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      await tx.productImage.update({
        where: { id: imageId },
        data: {
          ...(input.altText !== undefined ? { altText: input.altText } : {}),
          ...(input.isPrimary !== undefined ? { isPrimary: input.isPrimary } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "PRODUCT_IMAGE_UPDATED",
        entityType: "Product",
        entityId: productId,
        metadata: { imageId, isPrimary: input.isPrimary, sortOrder: input.sortOrder },
      });
    });

    return (await this.getProductById(productId))!;
  }

  async removeProductImage(
    admin: AuthenticatedSession,
    productId: string,
    imageId: string,
  ): Promise<AdminProductDetailDTO> {
    await this.db.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, deletedAt: null },
        select: { id: true, status: true },
      });
      if (!product) {
        throw new DomainError(404, "PRODUCT_NOT_FOUND", "Product not found.");
      }

      const existing = await tx.productImage.findFirst({
        where: { id: imageId, productId },
      });
      if (!existing) {
        throw new DomainError(404, "IMAGE_NOT_FOUND", "Product image not found.");
      }

      const imageCount = await tx.productImage.count({ where: { productId } });
      if (product.status === "PUBLISHED" && imageCount <= 1) {
        throw new DomainError(
          409,
          "CANNOT_REMOVE_LAST_IMAGE_OF_PUBLISHED_PRODUCT",
          "Published products must retain at least one image. Upload a replacement image or move the product to DRAFT first.",
        );
      }

      await tx.productImage.delete({ where: { id: imageId } });

      if (existing.isPrimary) {
        const nextImg = await tx.productImage.findFirst({
          where: { productId },
          orderBy: { sortOrder: "asc" },
        });
        if (nextImg) {
          await tx.productImage.update({
            where: { id: nextImg.id },
            data: { isPrimary: true },
          });
        }
      }

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "PRODUCT_IMAGE_REMOVED",
        entityType: "Product",
        entityId: productId,
        metadata: { imageId },
      });
    });

    return (await this.getProductById(productId))!;
  }

  // =========================================================================
  // VARIANTS & COMBO PACKS
  // =========================================================================

  async createVariant(
    admin: AuthenticatedSession,
    productId: string,
    input: VariantCreateInput,
  ): Promise<AdminProductDetailDTO> {
    try {
      await this.db.$transaction(async (tx) => {
        const product = await tx.product.findFirst({
          where: { id: productId, deletedAt: null },
          select: { id: true, slug: true },
        });
        if (!product) {
          throw new DomainError(404, "PRODUCT_NOT_FOUND", "Product not found.");
        }

        const variant = await tx.productVariant.create({
          data: {
            productId,
            sku: input.sku,
            packLabel: input.packLabel,
            packLabelHi: input.packLabelHi,
            isCombo: input.isCombo,
            mrpPaise: input.mrpPaise,
            pricePaise: input.pricePaise,
            stockOnHand: input.stockOnHand,
            stockReserved: 0,
            lowStockThreshold: input.lowStockThreshold ?? null,
            weightGrams: input.weightGrams ?? null,
            isActive: input.isActive,
            sortOrder: input.sortOrder,
          },
        });

        if (input.stockOnHand > 0) {
          await tx.inventoryMovement.create({
            data: {
              variantId: variant.id,
              actorUserId: admin.user.id,
              movementType: "OPENING_STOCK",
              quantityDelta: input.stockOnHand,
              stockBefore: 0,
              stockAfter: input.stockOnHand,
              reason: "Opening stock recorded on variant creation",
            },
          });
        }

        await recordAuditLog(tx, {
          actorUserId: admin.user.id,
          actorRole: admin.user.role,
          action: "VARIANT_CREATED",
          entityType: "ProductVariant",
          entityId: variant.id,
          metadata: {
            productId,
            sku: variant.sku,
            mrpPaise: variant.mrpPaise,
            pricePaise: variant.pricePaise,
            openingStock: variant.stockOnHand,
          },
        });
      });

      return (await this.getProductById(productId))!;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new DomainError(
          409,
          "DUPLICATE_SKU",
          `A variant with SKU "${input.sku}" already exists.`,
        );
      }
      throw error;
    }
  }

  async updateVariant(
    admin: AuthenticatedSession,
    variantId: string,
    input: VariantUpdateInput,
  ): Promise<AdminProductDetailDTO> {
    try {
      const productId = await this.db.$transaction(async (tx) => {
        const existing = await tx.productVariant.findFirst({
          where: { id: variantId, deletedAt: null },
          include: { product: { select: { id: true, status: true } } },
        });
        if (!existing) {
          throw new DomainError(404, "VARIANT_NOT_FOUND", "Product variant not found.");
        }

        if (!input.isActive && existing.isActive && existing.product.status === "PUBLISHED") {
          const otherActiveCount = await tx.productVariant.count({
            where: {
              productId: existing.productId,
              id: { not: existing.id },
              isActive: true,
              deletedAt: null,
            },
          });
          if (otherActiveCount === 0) {
            throw new DomainError(
              409,
              "LAST_ACTIVE_VARIANT_OF_PUBLISHED_PRODUCT",
              "Cannot deactivate the last active variant of a published product. Add another active variant or unpublish the product first.",
            );
          }
        }

        await tx.productVariant.update({
          where: { id: existing.id },
          data: {
            sku: input.sku,
            packLabel: input.packLabel,
            packLabelHi: input.packLabelHi,
            isCombo: input.isCombo,
            mrpPaise: input.mrpPaise,
            pricePaise: input.pricePaise,
            lowStockThreshold: input.lowStockThreshold ?? null,
            weightGrams: input.weightGrams ?? null,
            isActive: input.isActive,
            sortOrder: input.sortOrder,
          },
        });

        await recordAuditLog(tx, {
          actorUserId: admin.user.id,
          actorRole: admin.user.role,
          action: "VARIANT_UPDATED",
          entityType: "ProductVariant",
          entityId: existing.id,
          metadata: {
            productId: existing.productId,
            sku: input.sku,
            mrpPaise: input.mrpPaise,
            pricePaise: input.pricePaise,
            isActive: input.isActive,
          },
        });

        return existing.productId;
      });

      return (await this.getProductById(productId))!;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new DomainError(
          409,
          "DUPLICATE_SKU",
          `A variant with SKU "${input.sku}" already exists.`,
        );
      }
      throw error;
    }
  }

  /**
   * Safe deactivation (never destructive deletion) preserving cart & future order references.
   */
  async deactivateVariant(
    admin: AuthenticatedSession,
    variantId: string,
  ): Promise<AdminProductDetailDTO> {
    const productId = await this.db.$transaction(async (tx) => {
      const existing = await tx.productVariant.findFirst({
        where: { id: variantId, deletedAt: null },
        include: { product: { select: { id: true, status: true } } },
      });
      if (!existing) {
        throw new DomainError(404, "VARIANT_NOT_FOUND", "Product variant not found.");
      }

      if (existing.product.status === "PUBLISHED") {
        const otherActive = await tx.productVariant.count({
          where: {
            productId: existing.productId,
            id: { not: existing.id },
            isActive: true,
            deletedAt: null,
          },
        });
        if (otherActive === 0) {
          throw new DomainError(
            409,
            "LAST_ACTIVE_VARIANT_OF_PUBLISHED_PRODUCT",
            "Cannot deactivate the last active variant of a published product.",
          );
        }
      }

      await tx.productVariant.update({
        where: { id: existing.id },
        data: { isActive: false },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "VARIANT_DEACTIVATED",
        entityType: "ProductVariant",
        entityId: existing.id,
        metadata: { productId: existing.productId, sku: existing.sku },
      });

      return existing.productId;
    });

    return (await this.getProductById(productId))!;
  }
}

export const defaultAdminCatalogueService = new AdminCatalogueService();
