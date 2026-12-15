import "server-only";
import type { PrismaClient, Prisma } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { calculateDiscountPercent } from "@/lib/money";
import { sanitizeProductImageUrl } from "@/lib/media-url";
import {
  productListQuerySchema,
  type ProductListQuery,
} from "@/server/validation/storefront";
import type {
  CategoryTreeNode,
  PaginatedProductsResult,
  ProductCardSummaryDTO,
  ProductDetailDTO,
  ProductImageDTO,
  ProductVariantDTO,
} from "@/types/storefront";

const DEFAULT_LOW_STOCK_THRESHOLD = 5;

const productSummaryInclude = {
  category: {
    select: {
      id: true,
      name: true,
      nameHi: true,
      slug: true,
      isActive: true,
      parent: {
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
        },
      },
    },
  },
  images: {
    orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }],
  },
  variants: {
    where: { isActive: true, deletedAt: null },
    orderBy: [{ sortOrder: "asc" as const }, { pricePaise: "asc" as const }],
  },
} satisfies Prisma.ProductInclude;

type ProductWithSummaryRelations = Prisma.ProductGetPayload<{
  include: typeof productSummaryInclude;
}>;

export function computeAvailableStock(
  stockOnHand: number,
  stockReserved: number,
): number {
  return Math.max(0, stockOnHand - stockReserved);
}

export function mapVariantToDTO(
  variant: ProductWithSummaryRelations["variants"][number],
  defaultLowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
): ProductVariantDTO {
  const availableStock = computeAvailableStock(
    variant.stockOnHand,
    variant.stockReserved,
  );
  const threshold = variant.lowStockThreshold ?? defaultLowStockThreshold;
  return {
    id: variant.id,
    sku: variant.sku,
    packLabel: variant.packLabel,
    packLabelHi: variant.packLabelHi,
    isCombo: variant.isCombo,
    mrpPaise: variant.mrpPaise,
    pricePaise: variant.pricePaise,
    discountPercent: calculateDiscountPercent(variant.mrpPaise, variant.pricePaise),
    availableStock,
    inStock: availableStock > 0,
    lowStock: availableStock > 0 && availableStock <= threshold,
    weightGrams: variant.weightGrams,
    sortOrder: variant.sortOrder,
  };
}

export function mapImageToDTO(
  img: ProductWithSummaryRelations["images"][number],
): ProductImageDTO {
  return {
    id: img.id,
    url: sanitizeProductImageUrl(img.url),
    altText: img.altText,
    width: img.width,
    height: img.height,
    isPrimary: img.isPrimary,
    sortOrder: img.sortOrder,
  };
}

export function mapProductToCardSummary(
  product: ProductWithSummaryRelations,
): ProductCardSummaryDTO {
  const variants = product.variants.map((v) => mapVariantToDTO(v));
  const images = product.images.map(mapImageToDTO);

  const inStockVariants = variants.filter((v) => v.inStock);
  const defaultVariant = inStockVariants[0] ?? variants[0] ?? null;

  // Choose lowest-priced active variant for card price presentation
  const cheapestVariant = variants.reduce<ProductVariantDTO | null>((min, v) => {
    if (!min || v.pricePaise < min.pricePaise) return v;
    return min;
  }, null);

  const maxDiscountPercent = variants.reduce(
    (max, v) => Math.max(max, v.discountPercent),
    0,
  );
  const totalAvailableStock = variants.reduce(
    (sum, v) => sum + v.availableStock,
    0,
  );

  return {
    id: product.id,
    slug: product.slug,
    title: product.title,
    titleHi: product.titleHi,
    shortDescription: product.shortDescription,
    category: {
      id: product.category.id,
      name: product.category.name,
      nameHi: product.category.nameHi,
      slug: product.category.slug,
      parent: product.category.parent
        ? {
            id: product.category.parent.id,
            name: product.category.parent.name,
            slug: product.category.parent.slug,
          }
        : null,
    },
    primaryImage: images[0] ?? null,
    minPricePaise: cheapestVariant?.pricePaise ?? 0,
    matchedMrpPaise: cheapestVariant?.mrpPaise ?? 0,
    maxDiscountPercent,
    defaultVariantId: defaultVariant?.id ?? null,
    defaultPackLabel: defaultVariant?.packLabel ?? null,
    variantCount: variants.length,
    hasCombo: variants.some((v) => v.isCombo),
    inStock: totalAvailableStock > 0,
    totalAvailableStock,
    badges: product.badges,
    isFeatured: product.isFeatured,
    isSyntheticDemo: product.isSyntheticDemo,
  };
}

function parseAttributesJson(raw: Prisma.JsonValue | null): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string" && key.trim()) {
      result[key.trim()] = value;
    }
  }
  return result;
}

export class CatalogueService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async listPublicCategories(): Promise<CategoryTreeNode[]> {
    const categories = await this.db.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        _count: {
          select: {
            products: {
              where: {
                status: "PUBLISHED",
                deletedAt: null,
                variants: { some: { isActive: true, deletedAt: null } },
              },
            },
          },
        },
      },
    });

    const topLevel = categories.filter((c) => c.parentId === null);
    const childrenByParent = new Map<string, typeof categories>();
    for (const c of categories) {
      if (c.parentId) {
        const list = childrenByParent.get(c.parentId) ?? [];
        list.push(c);
        childrenByParent.set(c.parentId, list);
      }
    }

    return topLevel.map((parent) => {
      const children = (childrenByParent.get(parent.id) ?? []).map((child) => ({
        id: child.id,
        name: child.name,
        nameHi: child.nameHi,
        slug: child.slug,
        description: child.description,
        productCount: child._count.products,
      }));
      const childrenSum = children.reduce((acc, c) => acc + c.productCount, 0);

      return {
        id: parent.id,
        parentId: null,
        name: parent.name,
        nameHi: parent.nameHi,
        slug: parent.slug,
        description: parent.description,
        productCount: parent._count.products + childrenSum,
        children,
      };
    });
  }

  async getPublicCategoryBySlug(slug: string): Promise<{
    id: string;
    name: string;
    nameHi: string | null;
    slug: string;
    description: string | null;
    metaTitle: string | null;
    metaDescription: string | null;
    parent: { id: string; name: string; slug: string } | null;
    children: { id: string; name: string; nameHi: string | null; slug: string }[];
  } | null> {
    const category = await this.db.category.findFirst({
      where: { slug: slug.toLowerCase(), isActive: true },
      include: {
        parent: {
          select: { id: true, name: true, slug: true, isActive: true },
        },
        children: {
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, nameHi: true, slug: true },
        },
      },
    });

    if (!category) return null;
    if (category.parent && !category.parent.isActive) return null;

    return {
      id: category.id,
      name: category.name,
      nameHi: category.nameHi,
      slug: category.slug,
      description: category.description,
      metaTitle: category.metaTitle,
      metaDescription: category.metaDescription,
      parent: category.parent
        ? {
            id: category.parent.id,
            name: category.parent.name,
            slug: category.parent.slug,
          }
        : null,
      children: category.children,
    };
  }

  async listPublicProducts(
    query: ProductListQuery,
  ): Promise<PaginatedProductsResult> {
    const whereClauses: Prisma.ProductWhereInput[] = [
      { status: "PUBLISHED" },
      { deletedAt: null },
      { category: { isActive: true } },
      { variants: { some: { isActive: true, deletedAt: null } } },
    ];

    if (query.subcategory) {
      whereClauses.push({
        category: {
          slug: query.subcategory,
          isActive: true,
        },
      });
    } else if (query.category) {
      whereClauses.push({
        OR: [
          { category: { slug: query.category, isActive: true } },
          { category: { parent: { slug: query.category, isActive: true } } },
        ],
      });
    }

    if (query.q) {
      whereClauses.push({
        OR: [
          { title: { contains: query.q, mode: "insensitive" } },
          { titleHi: { contains: query.q, mode: "insensitive" } },
          { shortDescription: { contains: query.q, mode: "insensitive" } },
          { description: { contains: query.q, mode: "insensitive" } },
          { category: { name: { contains: query.q, mode: "insensitive" } } },
          {
            variants: {
              some: {
                isActive: true,
                deletedAt: null,
                OR: [
                  { sku: { contains: query.q, mode: "insensitive" } },
                  { packLabel: { contains: query.q, mode: "insensitive" } },
                ],
              },
            },
          },
        ],
      });
    }

    if (query.badge) {
      whereClauses.push({ badges: { has: query.badge } });
    }

    if (query.featured !== undefined) {
      whereClauses.push({ isFeatured: query.featured });
    }

    const rawProducts = await this.db.product.findMany({
      where: { AND: whereClauses },
      include: productSummaryInclude,
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }, { title: "asc" }],
    });

    let mapped = rawProducts
      .filter((p) => p.variants.length > 0)
      .map(mapProductToCardSummary);

    // Filter by computed price range & real stock availability deterministically
    if (query.minPrice !== undefined) {
      mapped = mapped.filter((p) => p.minPricePaise >= query.minPrice!);
    }
    if (query.maxPrice !== undefined) {
      mapped = mapped.filter((p) => p.minPricePaise <= query.maxPrice!);
    }
    if (query.inStock) {
      mapped = mapped.filter((p) => p.inStock);
    }

    // Deterministic sorting
    switch (query.sort) {
      case "price_asc":
        mapped.sort(
          (a, b) =>
            a.minPricePaise - b.minPricePaise || a.title.localeCompare(b.title),
        );
        break;
      case "price_desc":
        mapped.sort(
          (a, b) =>
            b.minPricePaise - a.minPricePaise || a.title.localeCompare(b.title),
        );
        break;
      case "newest": {
        const createdAtById = new Map(
          rawProducts.map((p) => [p.id, p.createdAt.getTime()]),
        );
        mapped.sort(
          (a, b) =>
            (createdAtById.get(b.id) ?? 0) - (createdAtById.get(a.id) ?? 0) ||
            a.title.localeCompare(b.title),
        );
        break;
      }
      case "featured":
      default:
        mapped.sort((a, b) => {
          // Prioritize verified real products first, then featured flag, then stock availability
          if (a.isSyntheticDemo !== b.isSyntheticDemo) {
            return a.isSyntheticDemo ? 1 : -1;
          }
          if (a.isFeatured !== b.isFeatured) {
            return a.isFeatured ? -1 : 1;
          }
          if (a.inStock !== b.inStock) {
            return a.inStock ? -1 : 1;
          }
          return a.title.localeCompare(b.title);
        });
        break;
    }

    const total = mapped.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const safePage = Math.min(query.page, totalPages);
    const start = (safePage - 1) * query.limit;
    const items = mapped.slice(start, start + query.limit);

    return {
      items,
      meta: {
        page: safePage,
        limit: query.limit,
        total,
        totalPages,
      },
    };
  }

  async getPublicProductBySlug(slug: string): Promise<ProductDetailDTO | null> {
    const product = await this.db.product.findFirst({
      where: {
        slug: slug.toLowerCase(),
        status: "PUBLISHED",
        deletedAt: null,
        category: { isActive: true },
      },
      include: productSummaryInclude,
    });

    if (!product || product.variants.length === 0) {
      return null;
    }

    const settings = await this.db.storeSetting.findUnique({
      where: { id: 1 },
      select: { defaultLowStockThreshold: true },
    });
    const lowStockThreshold =
      settings?.defaultLowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;

    const summary = mapProductToCardSummary(product);
    const variants = product.variants.map((v) =>
      mapVariantToDTO(v, lowStockThreshold),
    );
    const images = product.images.map(mapImageToDTO);

    // Related published products: prefer same category or parent category first, then others
    const parentId = product.category.parent?.id ?? product.category.id;
    const relatedRaw = await this.db.product.findMany({
      where: {
        id: { not: product.id },
        status: "PUBLISHED",
        deletedAt: null,
        category: { isActive: true },
        variants: { some: { isActive: true, deletedAt: null } },
        OR: [
          { categoryId: product.categoryId },
          { category: { parentId } },
          { isFeatured: true },
        ],
      },
      include: productSummaryInclude,
      take: 8,
    });

    const relatedSorted = relatedRaw
      .sort((a, b) => {
        const aSameCat = a.categoryId === product.categoryId ? 1 : 0;
        const bSameCat = b.categoryId === product.categoryId ? 1 : 0;
        if (aSameCat !== bSameCat) return bSameCat - aSameCat;
        return a.title.localeCompare(b.title);
      })
      .slice(0, 4)
      .map(mapProductToCardSummary);

    return {
      ...summary,
      description: product.description,
      descriptionHi: product.descriptionHi,
      ingredients: product.ingredients,
      benefits: product.benefits,
      directionsForUse: product.directionsForUse,
      precautions: product.precautions,
      licenceInfo: product.licenceInfo,
      manufacturerDetails: product.manufacturerDetails,
      disclaimer: product.disclaimer,
      attributes: parseAttributesJson(product.attributesJson),
      metaTitle: product.metaTitle,
      metaDescription: product.metaDescription,
      images,
      variants,
      relatedProducts: relatedSorted,
    };
  }

  async getHomepageCatalogueData(): Promise<{
    categories: CategoryTreeNode[];
    featuredProducts: ProductCardSummaryDTO[];
    comboOffers: ProductCardSummaryDTO[];
    totalPublishedProducts: number;
  }> {
    const [categories, allPublished] = await Promise.all([
      this.listPublicCategories(),
      this.listPublicProducts(
        productListQuerySchema.parse({
          sort: "featured",
          page: 1,
          limit: 48,
        }),
      ),
    ]);

    const featuredProducts = allPublished.items
      .filter((p) => p.isFeatured)
      .slice(0, 6);

    const comboOffers = allPublished.items
      .filter((p) => p.hasCombo || p.maxDiscountPercent >= 15)
      .slice(0, 4);

    return {
      categories,
      featuredProducts:
        featuredProducts.length > 0
          ? featuredProducts
          : allPublished.items.slice(0, 6),
      comboOffers,
      totalPublishedProducts: allPublished.meta.total,
    };
  }
}

export const defaultCatalogueService = new CatalogueService();
