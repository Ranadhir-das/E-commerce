import "server-only";
import type { PrismaClient, Prisma } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { sanitizeProductImageUrl } from "@/lib/media-url";
import { mapVariantToDTO } from "@/server/services/catalogue.service";
import { CartService } from "@/server/services/cart.service";
import { DomainError } from "@/server/services/domain-errors";
import type { CartSummaryDTO, WishlistItemDTO } from "@/types/storefront";

const wishlistInclude = {
  product: {
    include: {
      category: { select: { name: true, isActive: true } },
      images: {
        orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }],
        take: 1,
      },
      variants: {
        where: { isActive: true, deletedAt: null },
        orderBy: [{ sortOrder: "asc" as const }, { pricePaise: "asc" as const }],
      },
    },
  },
} satisfies Prisma.WishlistInclude;

type WishlistWithRelations = Prisma.WishlistGetPayload<{
  include: typeof wishlistInclude;
}>;

function mapWishlistRecord(item: WishlistWithRelations): WishlistItemDTO {
  const product = item.product;
  const isPublished =
    product.status === "PUBLISHED" &&
    product.deletedAt === null &&
    product.category.isActive;
  const variants = product.variants.map((v) => mapVariantToDTO(v));

  const preferred = item.preferredVariantId
    ? variants.find((v) => v.id === item.preferredVariantId) ?? null
    : null;
  const firstInStock = variants.find((v) => v.inStock) ?? null;
  const selectedVariant =
    preferred && preferred.inStock
      ? preferred
      : preferred ?? firstInStock ?? variants[0] ?? null;

  let isAvailable = true;
  let availabilityMessage: string | null = null;

  if (!isPublished || variants.length === 0) {
    isAvailable = false;
    availabilityMessage = "This product is currently unavailable.";
  } else if (!firstInStock) {
    isAvailable = false;
    availabilityMessage = "Currently out of stock.";
  } else if (preferred && !preferred.inStock) {
    availabilityMessage = `${preferred.packLabel} is currently out of stock; another pack size is available.`;
  }

  const primaryImage = product.images[0] ?? null;

  return {
    id: item.id,
    productId: product.id,
    productSlug: product.slug,
    productTitle: product.title,
    productTitleHi: product.titleHi,
    categoryName: product.category.name,
    imageUrl: primaryImage ? sanitizeProductImageUrl(primaryImage.url) : null,
    imageAlt: primaryImage?.altText ?? product.title,
    preferredVariantId: item.preferredVariantId,
    selectedVariant,
    isAvailable,
    availabilityMessage,
    isSyntheticDemo: product.isSyntheticDemo,
    createdAt: item.createdAt.toISOString(),
  };
}

export class WishlistService {
  private readonly prisma?: PrismaClient;
  private readonly cartService: CartService;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
    this.cartService = new CartService(prisma);
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async listWishlist(userId: string): Promise<WishlistItemDTO[]> {
    const items = await this.db.wishlist.findMany({
      where: { userId },
      include: wishlistInclude,
      orderBy: { createdAt: "desc" },
    });
    return items.map(mapWishlistRecord);
  }

  async addItem(
    userId: string,
    input: { productId: string; variantId?: string | null },
  ): Promise<{ item: WishlistItemDTO; created: boolean }> {
    const product = await this.db.product.findFirst({
      where: {
        id: input.productId,
        status: "PUBLISHED",
        deletedAt: null,
        category: { isActive: true },
      },
      include: {
        variants: {
          where: { isActive: true, deletedAt: null },
          select: { id: true },
        },
      },
    });

    if (!product) {
      throw new DomainError(
        404,
        "PRODUCT_NOT_FOUND",
        "This product could not be found or is unavailable.",
      );
    }

    let preferredVariantId: string | null = null;
    if (input.variantId) {
      const belongs = product.variants.some((v) => v.id === input.variantId);
      if (!belongs) {
        throw new DomainError(
          400,
          "INVALID_VARIANT",
          "The selected pack variant does not belong to this product.",
        );
      }
      preferredVariantId = input.variantId;
    }

    const existing = await this.db.wishlist.findUnique({
      where: { userId_productId: { userId, productId: product.id } },
      include: wishlistInclude,
    });

    if (existing) {
      if (preferredVariantId && existing.preferredVariantId !== preferredVariantId) {
        const updated = await this.db.wishlist.update({
          where: { id: existing.id },
          data: { preferredVariantId },
          include: wishlistInclude,
        });
        return { item: mapWishlistRecord(updated), created: false };
      }
      return { item: mapWishlistRecord(existing), created: false };
    }

    const created = await this.db.wishlist.create({
      data: {
        userId,
        productId: product.id,
        preferredVariantId,
      },
      include: wishlistInclude,
    });

    return { item: mapWishlistRecord(created), created: true };
  }

  async removeItem(userId: string, wishlistItemId: string): Promise<void> {
    const existing = await this.db.wishlist.findUnique({
      where: { id: wishlistItemId },
      select: { id: true, userId: true },
    });

    if (!existing) {
      throw new DomainError(
        404,
        "WISHLIST_ITEM_NOT_FOUND",
        "Wishlist item was not found.",
      );
    }

    if (existing.userId !== userId) {
      throw new DomainError(
        403,
        "FORBIDDEN",
        "You do not have permission to modify this wishlist item.",
      );
    }

    await this.db.wishlist.delete({ where: { id: existing.id } });
  }

  async moveToCart(
    userId: string,
    wishlistItemId: string,
    explicitVariantId?: string | null,
  ): Promise<{ cart: CartSummaryDTO; wishlist: WishlistItemDTO[] }> {
    const existing = await this.db.wishlist.findUnique({
      where: { id: wishlistItemId },
      include: wishlistInclude,
    });

    if (!existing) {
      throw new DomainError(
        404,
        "WISHLIST_ITEM_NOT_FOUND",
        "Wishlist item was not found.",
      );
    }

    if (existing.userId !== userId) {
      throw new DomainError(
        403,
        "FORBIDDEN",
        "You do not have permission to access this wishlist item.",
      );
    }

    const mapped = mapWishlistRecord(existing);
    if (!mapped.isAvailable) {
      throw new DomainError(
        409,
        "PRODUCT_UNAVAILABLE",
        mapped.availabilityMessage ?? "This product is currently unavailable.",
      );
    }

    const activeVariants = existing.product.variants.map((v) => mapVariantToDTO(v));
    let targetVariantId: string | null = null;

    if (explicitVariantId) {
      const matched = activeVariants.find((v) => v.id === explicitVariantId);
      if (!matched) {
        throw new DomainError(
          400,
          "INVALID_VARIANT",
          "Selected variant is invalid for this product.",
        );
      }
      if (!matched.inStock) {
        throw new DomainError(
          409,
          "OUT_OF_STOCK",
          "The selected pack is currently out of stock.",
        );
      }
      targetVariantId = matched.id;
    } else {
      const preferred = existing.preferredVariantId
        ? activeVariants.find((v) => v.id === existing.preferredVariantId && v.inStock)
        : null;
      const fallback = activeVariants.find((v) => v.inStock);
      targetVariantId = preferred?.id ?? fallback?.id ?? null;
    }

    if (!targetVariantId) {
      throw new DomainError(
        409,
        "OUT_OF_STOCK",
        "No in-stock pack variant is currently available for this product.",
      );
    }

    const added = await this.cartService.addItem(
      { type: "user", userId },
      { variantId: targetVariantId, quantity: 1 },
    );

    await this.db.wishlist.delete({ where: { id: existing.id } });
    const wishlist = await this.listWishlist(userId);

    return {
      cart: added.cart,
      wishlist,
    };
  }
}

export const defaultWishlistService = new WishlistService();
