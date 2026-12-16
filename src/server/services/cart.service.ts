import "server-only";
import type { PrismaClient, Prisma } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { generateOpaqueToken, hashOpaqueToken } from "@/server/auth/tokens";
import { computeCartExpiryDate } from "@/server/auth/cart-cookie";
import { calculateDiscountPercent } from "@/lib/money";
import { sanitizeProductImageUrl } from "@/lib/media-url";
import { computeAvailableStock } from "@/server/services/catalogue.service";
import { evaluateCouponForSubtotal } from "@/server/services/coupon.service";
import { DomainError } from "@/server/services/domain-errors";
import { MAX_CART_ITEM_QUANTITY } from "@/server/validation/storefront";
import type {
  AppliedCouponDTO,
  CartItemDTO,
  CartMergeSummaryDTO,
  CartSummaryDTO,
} from "@/types/storefront";

export type CartActor =
  | { type: "user"; userId: string }
  | { type: "anonymous"; rawToken: string | null };

export interface CartMutationResult {
  cart: CartSummaryDTO;
  newAnonymousToken?: string;
  anonymousExpiresAt?: Date;
}

const cartInclude = {
  coupon: true,
  items: {
    orderBy: { createdAt: "asc" as const },
    include: {
      variant: {
        include: {
          product: {
            include: {
              category: { select: { isActive: true } },
              images: {
                orderBy: [
                  { isPrimary: "desc" as const },
                  { sortOrder: "asc" as const },
                ],
                take: 1,
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

type CartWithRelations = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

const CART_ESTIMATE_NOTE =
  "Estimated item total before delivery charges and applicable taxes, which are calculated at checkout.";

function emptyCartSummary(isAuthenticated: boolean): CartSummaryDTO {
  return {
    cartId: null,
    isAuthenticated,
    items: [],
    itemCount: 0,
    uniqueItemCount: 0,
    hasUnavailableItems: false,
    appliedCoupon: null,
    totals: {
      mrpSubtotalPaise: 0,
      subtotalPaise: 0,
      productSavingsPaise: 0,
      couponDiscountPaise: 0,
      estimatedTotalPaise: 0,
      shippingAndTaxNote: CART_ESTIMATE_NOTE,
    },
  };
}

export function buildCartSummaryFromRecord(
  cart: CartWithRelations | null,
  isAuthenticated: boolean,
  now: Date = new Date(),
): CartSummaryDTO {
  if (!cart) {
    return emptyCartSummary(isAuthenticated);
  }

  let mrpSubtotalPaise = 0;
  let subtotalPaise = 0;
  let itemCount = 0;
  let hasUnavailableItems = false;

  const items: CartItemDTO[] = cart.items.map((item) => {
    const variant = item.variant;
    const product = variant.product;
    const availableStock = computeAvailableStock(
      variant.stockOnHand,
      variant.stockReserved,
    );
    const productPublished =
      product.status === "PUBLISHED" &&
      product.deletedAt === null &&
      product.category.isActive;
    const variantSellable = variant.isActive && variant.deletedAt === null;

    let isAvailable = true;
    let availabilityMessage: string | null = null;

    if (!productPublished || !variantSellable) {
      isAvailable = false;
      availabilityMessage = "This product is no longer available. Remove it to continue.";
    } else if (availableStock <= 0) {
      isAvailable = false;
      availabilityMessage = "Currently out of stock. Remove this item or save it for later.";
    } else if (item.quantity > availableStock) {
      isAvailable = false;
      availabilityMessage = `Only ${availableStock} unit${availableStock === 1 ? "" : "s"} currently available. Please adjust quantity.`;
    }

    if (!isAvailable) {
      hasUnavailableItems = true;
    }

    const lineMrpPaise = variant.mrpPaise * item.quantity;
    const lineSubtotalPaise = variant.pricePaise * item.quantity;

    if (isAvailable) {
      mrpSubtotalPaise += lineMrpPaise;
      subtotalPaise += lineSubtotalPaise;
      itemCount += item.quantity;
    }

    const primaryImage = product.images[0] ?? null;

    return {
      id: item.id,
      variantId: variant.id,
      productId: product.id,
      productSlug: product.slug,
      productTitle: product.title,
      productTitleHi: product.titleHi,
      packLabel: variant.packLabel,
      sku: variant.sku,
      isCombo: variant.isCombo,
      imageUrl: primaryImage ? sanitizeProductImageUrl(primaryImage.url) : null,
      imageAlt: primaryImage?.altText ?? product.title,
      mrpPaise: variant.mrpPaise,
      unitPricePaise: variant.pricePaise,
      discountPercent: calculateDiscountPercent(variant.mrpPaise, variant.pricePaise),
      quantity: item.quantity,
      lineMrpPaise,
      lineSubtotalPaise,
      availableStock,
      maxOrderableQuantity: Math.min(MAX_CART_ITEM_QUANTITY, availableStock),
      isAvailable,
      availabilityMessage,
    };
  });

  const productSavingsPaise = Math.max(0, mrpSubtotalPaise - subtotalPaise);

  let appliedCoupon: AppliedCouponDTO | null = null;
  let couponDiscountPaise = 0;

  if (cart.coupon) {
    const evalResult = evaluateCouponForSubtotal(cart.coupon, subtotalPaise, now);
    if (evalResult.valid) {
      couponDiscountPaise = evalResult.discountPaise;
      appliedCoupon = {
        code: cart.coupon.code,
        description: cart.coupon.description,
        discountType: cart.coupon.discountType,
        discountValue: cart.coupon.discountValue,
        discountPaise: evalResult.discountPaise,
        valid: true,
        notice: null,
      };
    } else {
      appliedCoupon = {
        code: cart.coupon.code,
        description: cart.coupon.description,
        discountType: cart.coupon.discountType,
        discountValue: cart.coupon.discountValue,
        discountPaise: 0,
        valid: false,
        notice: evalResult.message,
      };
    }
  }

  const estimatedTotalPaise = Math.max(0, subtotalPaise - couponDiscountPaise);

  return {
    cartId: cart.id,
    isAuthenticated,
    items,
    itemCount,
    uniqueItemCount: items.length,
    hasUnavailableItems,
    appliedCoupon,
    totals: {
      mrpSubtotalPaise,
      subtotalPaise,
      productSavingsPaise,
      couponDiscountPaise,
      estimatedTotalPaise,
      shippingAndTaxNote: CART_ESTIMATE_NOTE,
    },
  };
}

export class CartService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  private async lockActorForWrite(
    tx: Prisma.TransactionClient,
    actor: CartActor,
  ): Promise<void> {
    if (actor.type === "user") {
      // Serializes all cart create/mutate/merge operations for the same user
      // so concurrent requests cannot race on cart creation or item upserts.
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${actor.userId}::uuid FOR UPDATE
      `;
      return;
    }

    if (actor.rawToken) {
      const tokenHash = hashOpaqueToken(actor.rawToken);
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM carts WHERE anonymous_token_hash = ${tokenHash} AND user_id IS NULL FOR UPDATE
      `;
    }
  }

  private async findActorCart(
    tx: Prisma.TransactionClient | PrismaClient,
    actor: CartActor,
  ): Promise<CartWithRelations | null> {
    if (actor.type === "user") {
      return tx.cart.findUnique({
        where: { userId: actor.userId },
        include: cartInclude,
      });
    }
    if (!actor.rawToken) {
      return null;
    }
    const tokenHash = hashOpaqueToken(actor.rawToken);
    const cart = await tx.cart.findUnique({
      where: { anonymousTokenHash: tokenHash },
      include: cartInclude,
    });
    if (cart && cart.expiresAt && cart.expiresAt.getTime() <= Date.now()) {
      await tx.cart.delete({ where: { id: cart.id } }).catch(() => undefined);
      return null;
    }
    return cart;
  }

  async getCart(actor: CartActor): Promise<CartSummaryDTO> {
    const cart = await this.findActorCart(this.db, actor);
    return buildCartSummaryFromRecord(cart, actor.type === "user");
  }

  async addItem(
    actor: CartActor,
    input: { variantId: string; quantity: number },
  ): Promise<CartMutationResult> {
    if (
      !Number.isInteger(input.quantity) ||
      input.quantity < 1 ||
      input.quantity > MAX_CART_ITEM_QUANTITY
    ) {
      throw new DomainError(
        422,
        "INVALID_QUANTITY",
        `Quantity must be between 1 and ${MAX_CART_ITEM_QUANTITY}.`,
      );
    }

    const variant = await this.db.productVariant.findUnique({
      where: { id: input.variantId },
      include: {
        product: {
          include: {
            category: { select: { isActive: true } },
          },
        },
      },
    });

    if (
      !variant ||
      !variant.isActive ||
      variant.deletedAt !== null ||
      variant.product.status !== "PUBLISHED" ||
      variant.product.deletedAt !== null ||
      !variant.product.category.isActive
    ) {
      throw new DomainError(
        404,
        "VARIANT_UNAVAILABLE",
        "The selected product variant is currently unavailable.",
      );
    }

    const availableStock = computeAvailableStock(
      variant.stockOnHand,
      variant.stockReserved,
    );
    if (availableStock <= 0) {
      throw new DomainError(
        409,
        "OUT_OF_STOCK",
        "This product variant is currently out of stock.",
      );
    }

    let newAnonymousToken: string | undefined;
    let anonymousExpiresAt: Date | undefined;

    const updatedCart = await this.db.$transaction(async (tx) => {
      await this.lockActorForWrite(tx, actor);

      // Re-read variant stock inside the serialized transaction
      const freshVariant = await tx.productVariant.findUnique({
        where: { id: variant.id },
        include: {
          product: {
            include: {
              category: { select: { isActive: true } },
            },
          },
        },
      });
      if (
        !freshVariant ||
        !freshVariant.isActive ||
        freshVariant.deletedAt !== null ||
        freshVariant.product.status !== "PUBLISHED" ||
        freshVariant.product.deletedAt !== null ||
        !freshVariant.product.category.isActive
      ) {
        throw new DomainError(
          404,
          "VARIANT_UNAVAILABLE",
          "The selected product variant is currently unavailable.",
        );
      }

      const freshStock = computeAvailableStock(
        freshVariant.stockOnHand,
        freshVariant.stockReserved,
      );
      if (freshStock <= 0) {
        throw new DomainError(
          409,
          "OUT_OF_STOCK",
          "This product variant is currently out of stock.",
        );
      }

      let cart = await this.findActorCart(tx, actor);

      if (!cart) {
        if (actor.type === "user") {
          cart = await tx.cart.create({
            data: { userId: actor.userId },
            include: cartInclude,
          });
        } else {
          newAnonymousToken = generateOpaqueToken(32);
          anonymousExpiresAt = computeCartExpiryDate();
          cart = await tx.cart.create({
            data: {
              anonymousTokenHash: hashOpaqueToken(newAnonymousToken),
              expiresAt: anonymousExpiresAt,
            },
            include: cartInclude,
          });
        }
      }

      const existingItem = await tx.cartItem.findUnique({
        where: {
          cartId_variantId: {
            cartId: cart.id,
            variantId: freshVariant.id,
          },
        },
      });

      const nextQty = (existingItem?.quantity ?? 0) + input.quantity;
      if (nextQty > MAX_CART_ITEM_QUANTITY) {
        throw new DomainError(
          400,
          "MAX_QUANTITY_EXCEEDED",
          `You can add at most ${MAX_CART_ITEM_QUANTITY} units of this pack per cart.`,
        );
      }
      if (nextQty > freshStock) {
        throw new DomainError(
          409,
          "INSUFFICIENT_STOCK",
          `Only ${freshStock} unit${freshStock === 1 ? "" : "s"} available in stock.`,
        );
      }

      if (existingItem) {
        await tx.cartItem.update({
          where: { id: existingItem.id },
          data: { quantity: nextQty },
        });
      } else {
        await tx.cartItem.create({
          data: {
            cartId: cart.id,
            variantId: freshVariant.id,
            quantity: nextQty,
          },
        });
      }

      if (actor.type === "anonymous" && !anonymousExpiresAt) {
        await tx.cart.update({
          where: { id: cart.id },
          data: { expiresAt: computeCartExpiryDate() },
        });
      }

      return tx.cart.findUnique({
        where: { id: cart.id },
        include: cartInclude,
      });
    });

    return {
      cart: buildCartSummaryFromRecord(updatedCart, actor.type === "user"),
      newAnonymousToken,
      anonymousExpiresAt,
    };
  }

  async updateItemQuantity(
    actor: CartActor,
    cartItemId: string,
    quantity: number,
  ): Promise<CartSummaryDTO> {
    if (
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      quantity > MAX_CART_ITEM_QUANTITY
    ) {
      throw new DomainError(
        422,
        "INVALID_QUANTITY",
        `Quantity must be between 0 and ${MAX_CART_ITEM_QUANTITY}.`,
      );
    }

    const updatedCart = await this.db.$transaction(async (tx) => {
      await this.lockActorForWrite(tx, actor);
      const cart = await this.findActorCart(tx, actor);
      if (!cart) {
        throw new DomainError(
          404,
          "CART_ITEM_NOT_FOUND",
          "Cart item was not found.",
        );
      }

      const existing = cart.items.find((i) => i.id === cartItemId);
      if (!existing) {
        // Strict ownership enforcement: never allow mutating another user's/cart's item ID
        throw new DomainError(
          404,
          "CART_ITEM_NOT_FOUND",
          "Cart item was not found in your cart.",
        );
      }

      if (quantity === 0) {
        await tx.cartItem.delete({ where: { id: existing.id } });
      } else {
        const variant = existing.variant;
        const product = variant.product;
        const availableStock = computeAvailableStock(
          variant.stockOnHand,
          variant.stockReserved,
        );

        if (
          !variant.isActive ||
          variant.deletedAt !== null ||
          product.status !== "PUBLISHED" ||
          product.deletedAt !== null ||
          !product.category.isActive
        ) {
          throw new DomainError(
            409,
            "VARIANT_UNAVAILABLE",
            "This product is no longer available.",
          );
        }

        if (availableStock <= 0) {
          throw new DomainError(
            409,
            "OUT_OF_STOCK",
            "This item is currently out of stock.",
          );
        }

        if (quantity > availableStock) {
          throw new DomainError(
            409,
            "INSUFFICIENT_STOCK",
            `Only ${availableStock} unit${availableStock === 1 ? "" : "s"} available in stock.`,
          );
        }

        await tx.cartItem.update({
          where: { id: existing.id },
          data: { quantity },
        });
      }

      return tx.cart.findUnique({
        where: { id: cart.id },
        include: cartInclude,
      });
    });

    return buildCartSummaryFromRecord(updatedCart, actor.type === "user");
  }

  async removeItem(actor: CartActor, cartItemId: string): Promise<CartSummaryDTO> {
    return this.updateItemQuantity(actor, cartItemId, 0);
  }

  async applyOrRemoveCoupon(
    actor: CartActor,
    code: string | null,
  ): Promise<CartSummaryDTO> {
    const updatedCart = await this.db.$transaction(async (tx) => {
      await this.lockActorForWrite(tx, actor);
      const cart = await this.findActorCart(tx, actor);
      if (!cart) {
        if (code === null) {
          return null;
        }
        throw new DomainError(
          400,
          "COUPON_EMPTY_CART",
          "Add items to your cart before applying a coupon.",
        );
      }

      if (code === null) {
        return tx.cart.update({
          where: { id: cart.id },
          data: { couponId: null },
          include: cartInclude,
        });
      }

      const normalizedCode = code.trim().toUpperCase();
      const coupon = await tx.coupon.findUnique({
        where: { code: normalizedCode },
      });

      if (!coupon) {
        throw new DomainError(
          404,
          "COUPON_NOT_FOUND",
          `Coupon code "${normalizedCode}" was not found.`,
        );
      }

      const currentSummary = buildCartSummaryFromRecord(
        cart,
        actor.type === "user",
      );
      const evaluation = evaluateCouponForSubtotal(
        coupon,
        currentSummary.totals.subtotalPaise,
      );

      if (!evaluation.valid) {
        throw new DomainError(400, evaluation.reasonCode, evaluation.message);
      }

      // Store reference on cart ONLY; never increment usedCount here (Gate F atomic redemption)
      return tx.cart.update({
        where: { id: cart.id },
        data: { couponId: coupon.id },
        include: cartInclude,
      });
    });

    return buildCartSummaryFromRecord(updatedCart, actor.type === "user");
  }

  /**
   * Concurrency-safe, idempotent anonymous-to-authenticated cart merge.
   * Rules (documented in ARCHITECTURE.md & DECISION_LOG.md):
   * - Duplicate variants sum quantities capped at min(MAX_CART_ITEM_QUANTITY, availableStock).
   * - Unpublished, archived, inactive, or zero-stock anonymous items are skipped cleanly.
   * - Anonymous coupon carries over only if user cart has no coupon and coupon is currently valid.
   * - Anonymous cart is deleted inside the same transaction so retries/concurrent requests
   *   cannot double-add items.
   */
  async mergeAnonymousCartIntoUserCart(
    userId: string,
    rawAnonymousToken: string | null,
  ): Promise<{ cart: CartSummaryDTO; mergeSummary: CartMergeSummaryDTO }> {
    const emptyMerge: CartMergeSummaryDTO = {
      merged: false,
      mergedItemCount: 0,
      cappedItems: [],
      skippedUnavailable: [],
      couponCarriedOver: null,
      couponDroppedReason: null,
    };

    if (!rawAnonymousToken) {
      const cart = await this.getCart({ type: "user", userId });
      return { cart, mergeSummary: emptyMerge };
    }

    const anonHash = hashOpaqueToken(rawAnonymousToken);

    const result = await this.db.$transaction(async (tx) => {
      // Deterministic lock order:
      // 1) Lock the destination user row (FOR UPDATE) to prevent duplicate user-cart creation
      //    or racing user cart mutations during simultaneous login/merge requests.
      // 2) Lock the anonymous cart row (FOR UPDATE) so concurrent merges serialize cleanly
      //    and the second caller observes the already-deleted anonymous cart.
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;

      const lockedAnonRows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM carts WHERE anonymous_token_hash = ${anonHash} AND user_id IS NULL FOR UPDATE
      `;

      const lockedAnonId = lockedAnonRows[0]?.id;
      if (!lockedAnonId) {
        const existingUserCart = await tx.cart.findUnique({
          where: { userId },
          include: cartInclude,
        });
        return {
          cartRecord: existingUserCart,
          mergeSummary: emptyMerge,
        };
      }

      const anonCart = await tx.cart.findUnique({
        where: { id: lockedAnonId },
        include: cartInclude,
      });

      if (!anonCart) {
        const existingUserCart = await tx.cart.findUnique({
          where: { userId },
          include: cartInclude,
        });
        return {
          cartRecord: existingUserCart,
          mergeSummary: emptyMerge,
        };
      }

      // Ensure user cart exists
      let userCart = await tx.cart.findUnique({
        where: { userId },
        include: cartInclude,
      });
      if (!userCart) {
        userCart = await tx.cart.create({
          data: { userId },
          include: cartInclude,
        });
      }

      const existingByVariant = new Map(
        userCart.items.map((i) => [i.variantId, i]),
      );

      const cappedItems: string[] = [];
      const skippedUnavailable: string[] = [];
      let mergedItemCount = 0;

      for (const anonItem of anonCart.items) {
        const variant = anonItem.variant;
        const product = variant.product;
        const availableStock = computeAvailableStock(
          variant.stockOnHand,
          variant.stockReserved,
        );
        const isSellable =
          variant.isActive &&
          variant.deletedAt === null &&
          product.status === "PUBLISHED" &&
          product.deletedAt === null &&
          product.category.isActive &&
          availableStock > 0;

        if (!isSellable) {
          skippedUnavailable.push(`${product.title} (${variant.packLabel})`);
          continue;
        }

        const existing = existingByVariant.get(variant.id);
        const desiredQty = (existing?.quantity ?? 0) + anonItem.quantity;
        const maxAllowed = Math.min(MAX_CART_ITEM_QUANTITY, availableStock);
        const finalQty = Math.min(desiredQty, maxAllowed);

        if (finalQty < desiredQty) {
          cappedItems.push(`${product.title} (${variant.packLabel})`);
        }

        if (finalQty <= 0) {
          skippedUnavailable.push(`${product.title} (${variant.packLabel})`);
          continue;
        }

        if (existing) {
          await tx.cartItem.update({
            where: { id: existing.id },
            data: { quantity: finalQty },
          });
        } else {
          await tx.cartItem.create({
            data: {
              cartId: userCart.id,
              variantId: variant.id,
              quantity: finalQty,
            },
          });
        }
        mergedItemCount += 1;
      }

      // Coupon carry-over if user cart has no coupon and anonymous cart coupon is valid
      let couponCarriedOver: string | null = null;
      let couponDroppedReason: string | null = null;

      if (!userCart.couponId && anonCart.coupon) {
        const refreshedBeforeCoupon = await tx.cart.findUnique({
          where: { id: userCart.id },
          include: cartInclude,
        });
        const subtotalAfterMerge = buildCartSummaryFromRecord(
          refreshedBeforeCoupon,
          true,
        ).totals.subtotalPaise;

        const evalCoupon = evaluateCouponForSubtotal(
          anonCart.coupon,
          subtotalAfterMerge,
        );
        if (evalCoupon.valid) {
          await tx.cart.update({
            where: { id: userCart.id },
            data: { couponId: anonCart.coupon.id },
          });
          couponCarriedOver = anonCart.coupon.code;
        } else {
          couponDroppedReason = evalCoupon.message;
        }
      }

      // Delete anonymous cart atomically so repeated/concurrent calls are idempotent
      await tx.cart.delete({ where: { id: anonCart.id } });

      const finalCart = await tx.cart.findUnique({
        where: { id: userCart.id },
        include: cartInclude,
      });

      return {
        cartRecord: finalCart,
        mergeSummary: {
          merged: true,
          mergedItemCount,
          cappedItems,
          skippedUnavailable,
          couponCarriedOver,
          couponDroppedReason,
        },
      };
    });

    return {
      cart: buildCartSummaryFromRecord(result.cartRecord, true),
      mergeSummary: result.mergeSummary,
    };
  }
}

export const defaultCartService = new CartService();
