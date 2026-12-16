import "server-only";
import {
  Prisma,
  type Address,
  type PaymentMethod,
  type PrismaClient,
} from "@/generated/prisma/client";
import { sanitizeProductImageUrl } from "@/lib/media-url";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { computeAvailableStock } from "@/server/services/catalogue.service";
import { evaluateCouponForSubtotal } from "@/server/services/coupon.service";
import { DomainError } from "@/server/services/domain-errors";
import { InvoiceService } from "@/server/services/invoice.service";
import {
  defaultOrderNotificationService,
  type OrderNotificationService,
} from "@/server/services/order-notification.service";
import { calculateAuthoritativeOrderPricing } from "@/server/services/pricing-tax.service";
import { ReservationExpiryService } from "@/server/services/reservation-expiry.service";
import { rowToCommerceRulesDTO } from "@/server/services/store-settings.service";
import { IDEMPOTENCY_KEY_REGEX } from "@/server/validation/commerce";
import type {
  AddressSnapshotDTO,
  CheckoutQuoteDTO,
  CheckoutQuoteLineDTO,
} from "@/types/commerce";

export const ONLINE_RESERVATION_TTL_MINUTES = 15;

export interface CreateOrderResultDTO {
  orderId: string;
  orderNumber: string;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  fulfilmentStatus: string;
  totalPaise: number;
  currency: string;
  reservationExpiresAt: string | null;
  idempotentReplay: boolean;
}

function addressToSnapshot(addr: Address): AddressSnapshotDTO {
  return {
    recipientName: addr.recipientName,
    phone: addr.phone,
    line1: addr.line1,
    line2: addr.line2,
    landmark: addr.landmark,
    city: addr.city,
    state: addr.state,
    postalCode: addr.postalCode,
    country: addr.country,
    label: addr.label,
  };
}

export class CheckoutService {
  private readonly prisma?: PrismaClient;
  private readonly notifications: OrderNotificationService;

  constructor(options?: {
    prisma?: PrismaClient;
    notifications?: OrderNotificationService;
  }) {
    this.prisma = options?.prisma;
    this.notifications = options?.notifications ?? defaultOrderNotificationService;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async getCheckoutQuote(
    userId: string,
    input: {
      addressId?: string | null;
      billingAddressId?: string | null;
      paymentMethod: PaymentMethod;
    },
    now: Date = new Date(),
  ): Promise<CheckoutQuoteDTO> {
    // Lazily release any expired unpaid reservations before checking live stock
    const expiryService = new ReservationExpiryService(this.db);
    await expiryService.expireStaleReservations({ now, batchSize: 20 });

    const [cart, settingsRow, userAddresses] = await Promise.all([
      this.db.cart.findUnique({
        where: { userId },
        include: {
          coupon: true,
          items: {
            orderBy: { createdAt: "asc" },
            include: {
              variant: {
                include: {
                  product: {
                    include: {
                      category: { select: { isActive: true } },
                      images: {
                        orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
                        take: 1,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.db.storeSetting.findUnique({ where: { id: 1 } }),
      this.db.address.findMany({
        where: { userId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    const rules = rowToCommerceRulesDTO(settingsRow);
    const blockingReasons: string[] = [];

    let selectedAddress: Address | null = null;
    if (input.addressId) {
      selectedAddress =
        userAddresses.find((a) => a.id === input.addressId) ?? null;
      if (!selectedAddress) {
        throw new DomainError(
          404,
          "ADDRESS_NOT_FOUND",
          "Selected delivery address was not found in your account.",
        );
      }
    } else {
      selectedAddress = userAddresses[0] ?? null;
    }

    let selectedBillingAddress: Address | null = selectedAddress;
    if (input.billingAddressId) {
      selectedBillingAddress =
        userAddresses.find((a) => a.id === input.billingAddressId) ?? null;
      if (!selectedBillingAddress) {
        throw new DomainError(
          404,
          "ADDRESS_NOT_FOUND",
          "Selected billing address was not found in your account.",
        );
      }
    }

    const cartItems = cart?.items ?? [];
    if (cartItems.length === 0) {
      blockingReasons.push("Your cart is empty.");
    }

    const validPricingInputs: Array<{
      id: string;
      unitPricePaise: number;
      mrpPaise: number;
      quantity: number;
      gstRateBps: number;
      cartItem: (typeof cartItems)[number];
      availableStock: number;
    }> = [];

    for (const item of cartItems) {
      const variant = item.variant;
      const product = variant.product;
      const availableStock = computeAvailableStock(
        variant.stockOnHand,
        variant.stockReserved,
      );
      const sellable =
        product.status === "PUBLISHED" &&
        product.deletedAt === null &&
        product.category.isActive &&
        variant.isActive &&
        variant.deletedAt === null;

      if (!sellable) {
        blockingReasons.push(
          `"${product.title} (${variant.packLabel})" is no longer available. Remove it from your cart to continue.`,
        );
        continue;
      }
      if (availableStock < item.quantity) {
        blockingReasons.push(
          availableStock <= 0
            ? `"${product.title} (${variant.packLabel})" is out of stock.`
            : `Only ${availableStock} unit(s) available for "${product.title} (${variant.packLabel})".`,
        );
      }

      validPricingInputs.push({
        id: item.id,
        unitPricePaise: variant.pricePaise,
        mrpPaise: variant.mrpPaise,
        quantity: item.quantity,
        gstRateBps: product.gstRateBps,
        cartItem: item,
        availableStock,
      });
    }

    const rawSubtotalPaise = validPricingInputs.reduce(
      (sum, entry) => sum + entry.unitPricePaise * entry.quantity,
      0,
    );

    let appliedCoupon: CheckoutQuoteDTO["appliedCoupon"] = null;
    let couponDiscountPaise = 0;

    if (cart?.coupon) {
      const coupon = cart.coupon;
      const baseEval = evaluateCouponForSubtotal(coupon, rawSubtotalPaise, now);
      if (!baseEval.valid) {
        appliedCoupon = {
          code: coupon.code,
          description: coupon.description,
          discountPaise: 0,
          valid: false,
          notice: baseEval.message,
        };
      } else {
        // Check per-user redemption limit against persisted coupon_redemptions
        let perUserExceeded = false;
        if (coupon.maxUsesPerUser !== null) {
          const userRedemptionCount = await this.db.couponRedemption.count({
            where: {
              couponId: coupon.id,
              userId,
              status: { in: ["RESERVED", "APPLIED"] },
            },
          });
          if (userRedemptionCount >= coupon.maxUsesPerUser) {
            perUserExceeded = true;
          }
        }

        if (perUserExceeded) {
          appliedCoupon = {
            code: coupon.code,
            description: coupon.description,
            discountPaise: 0,
            valid: false,
            notice: `You have already reached the per-account redemption limit for "${coupon.code}".`,
          };
        } else {
          couponDiscountPaise = baseEval.discountPaise;
          appliedCoupon = {
            code: coupon.code,
            description: coupon.description,
            discountPaise: baseEval.discountPaise,
            valid: true,
            notice: null,
          };
        }
      }
    }

    const computed = calculateAuthoritativeOrderPricing({
      items: validPricingInputs.map((e) => ({
        id: e.id,
        unitPricePaise: e.unitPricePaise,
        mrpPaise: e.mrpPaise,
        quantity: e.quantity,
        gstRateBps: e.gstRateBps,
      })),
      couponDiscountPaise,
      shippingAddress: selectedAddress
        ? {
            state: selectedAddress.state,
            postalCode: selectedAddress.postalCode,
            country: selectedAddress.country,
          }
        : null,
      paymentMethod: input.paymentMethod,
      settings: rules,
    });

    if (!computed.serviceable && computed.serviceabilityMessage) {
      blockingReasons.push(computed.serviceabilityMessage);
    }
    if (
      input.paymentMethod === "COD" &&
      !computed.codEligible &&
      computed.codIneligibleReason
    ) {
      blockingReasons.push(computed.codIneligibleReason);
    }

    const linesById = new Map(computed.lines.map((l) => [l.id, l]));
    const quoteItems: CheckoutQuoteLineDTO[] = validPricingInputs.map((entry) => {
      const line = linesById.get(entry.id)!;
      const variant = entry.cartItem.variant;
      const product = variant.product;
      const primaryImage = product.images[0] ?? null;

      return {
        cartItemId: entry.id,
        productId: product.id,
        productSlug: product.slug,
        productTitle: product.title,
        variantId: variant.id,
        sku: variant.sku,
        packLabel: variant.packLabel,
        imageUrl: primaryImage ? sanitizeProductImageUrl(primaryImage.url) : null,
        hsnCode: product.hsnCode,
        gstRateBps: line.gstRateBps,
        mrpPaise: variant.mrpPaise,
        unitPricePaise: variant.pricePaise,
        quantity: entry.quantity,
        availableStock: entry.availableStock,
        lineSubtotalPaise: line.lineSubtotalPaise,
        discountPaise: line.discountPaise,
        taxablePaise: line.taxablePaise,
        taxPaise: line.taxPaise,
        cgstPaise: line.cgstPaise,
        sgstPaise: line.sgstPaise,
        igstPaise: line.igstPaise,
        lineTotalPaise: line.lineTotalPaise,
      };
    });

    return {
      items: quoteItems,
      itemCount: quoteItems.reduce((sum, i) => sum + i.quantity, 0),
      address: selectedAddress ? addressToSnapshot(selectedAddress) : null,
      addressId: selectedAddress?.id ?? null,
      billingAddress: selectedBillingAddress
        ? addressToSnapshot(selectedBillingAddress)
        : null,
      billingAddressId: selectedBillingAddress?.id ?? null,
      paymentMethod: input.paymentMethod,
      serviceable: computed.serviceable,
      serviceabilityMessage: computed.serviceabilityMessage,
      codEligible: computed.codEligible,
      codIneligibleReason: computed.codIneligibleReason,
      appliedCoupon,
      totals: {
        mrpSubtotalPaise: computed.mrpSubtotalPaise,
        subtotalPaise: computed.subtotalPaise,
        productSavingsPaise: computed.productSavingsPaise,
        discountPaise: computed.discountPaise,
        shippingPaise: computed.shippingPaise,
        codFeePaise: computed.codFeePaise,
        taxablePaise: computed.taxablePaise,
        taxPaise: computed.taxPaise,
        cgstPaise: computed.cgstPaise,
        sgstPaise: computed.sgstPaise,
        igstPaise: computed.igstPaise,
        taxMode: computed.taxMode,
        isIntrastate: computed.isIntrastate,
        totalPaise: computed.totalPaise,
      },
      freeShippingThresholdPaise: rules.freeShippingThresholdPaise,
      commerceRulesVerified: rules.commerceRulesVerified,
      canPlaceOrder: blockingReasons.length === 0 && quoteItems.length > 0,
      blockingReasons,
    };
  }

  /**
   * Server-authoritative, concurrency-safe, idempotent order creation.
   * - Enforces `Idempotency-Key` uniqueness across retries and double-clicks.
   * - Acquires row locks (`FOR UPDATE`) in deterministic order:
   *   User -> ProductVariants (ascending UUID) -> Coupon (if applied).
   * - Reserves stock (15m TTL) for online payments OR commits stock deduction for COD.
   * - Never trusts client-supplied prices, discounts, tax, shipping, or totals.
   * - Sends COD confirmation email post-commit so mail failures never corrupt orders.
   */
  async createOrder(
    userId: string,
    input: {
      addressId: string;
      billingAddressId?: string | null;
      paymentMethod: PaymentMethod;
      expectedTotalPaise?: number;
    },
    idempotencyKey: string,
    now: Date = new Date(),
  ): Promise<CreateOrderResultDTO> {
    const trimmedKey = idempotencyKey.trim();
    if (!IDEMPOTENCY_KEY_REGEX.test(trimmedKey)) {
      throw new DomainError(
        400,
        "MISSING_IDEMPOTENCY_KEY",
        "A valid Idempotency-Key header (12–128 characters) is required to submit an order.",
      );
    }

    // Fast path idempotency replay check before acquiring write locks
    const existingFast = await this.db.order.findUnique({
      where: { idempotencyKey: trimmedKey },
      include: {
        stockReservations: {
          where: { status: "ACTIVE" },
          orderBy: { expiresAt: "asc" },
          take: 1,
        },
      },
    });
    if (existingFast) {
      if (existingFast.userId !== userId) {
        throw new DomainError(
          409,
          "IDEMPOTENCY_CONFLICT",
          "Idempotency key is already associated with another request.",
        );
      }
      return {
        orderId: existingFast.id,
        orderNumber: existingFast.orderNumber,
        paymentMethod: existingFast.paymentMethod,
        paymentStatus: existingFast.paymentStatus,
        fulfilmentStatus: existingFast.fulfilmentStatus,
        totalPaise: existingFast.totalPaise,
        currency: existingFast.currency,
        reservationExpiresAt:
          existingFast.stockReservations[0]?.expiresAt.toISOString() ?? null,
        idempotentReplay: true,
      };
    }

    // Release expired unpaid reservations outside this transaction to prevent lock inversion
    const expiryService = new ReservationExpiryService(this.db);
    await expiryService.expireStaleReservations({ now, batchSize: 20 });

    const createdResult = await this.db.$transaction(async (tx) => {
      // 1) Serialize checkout per user
      await tx.$queryRaw`
        SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;

      // Re-check idempotency inside user lock
      const existingLocked = await tx.order.findUnique({
        where: { idempotencyKey: trimmedKey },
        include: {
          stockReservations: {
            where: { status: "ACTIVE" },
            orderBy: { expiresAt: "asc" },
            take: 1,
          },
        },
      });
      if (existingLocked) {
        if (existingLocked.userId !== userId) {
          throw new DomainError(
            409,
            "IDEMPOTENCY_CONFLICT",
            "Idempotency key conflict.",
          );
        }
        return {
          dto: {
            orderId: existingLocked.id,
            orderNumber: existingLocked.orderNumber,
            paymentMethod: existingLocked.paymentMethod,
            paymentStatus: existingLocked.paymentStatus,
            fulfilmentStatus: existingLocked.fulfilmentStatus,
            totalPaise: existingLocked.totalPaise,
            currency: existingLocked.currency,
            reservationExpiresAt:
              existingLocked.stockReservations[0]?.expiresAt.toISOString() ?? null,
            idempotentReplay: true,
          } satisfies CreateOrderResultDTO,
          notifyCodPayload: null as null | {
            orderId: string;
            orderNumber: string;
            recipientEmail: string;
            recipientName: string;
            totalPaise: number;
          },
        };
      }

      const [user, cart, shippingAddress, settingsRow] = await Promise.all([
        tx.user.findUnique({
          where: { id: userId },
          select: { id: true, name: true, email: true, status: true },
        }),
        tx.cart.findUnique({
          where: { userId },
          include: {
            items: {
              orderBy: { createdAt: "asc" },
            },
          },
        }),
        tx.address.findFirst({
          where: { id: input.addressId, userId },
        }),
        tx.storeSetting.findUnique({ where: { id: 1 } }),
      ]);

      if (!user || user.status !== "ACTIVE") {
        throw new DomainError(403, "ACCOUNT_INACTIVE", "Active account required.");
      }
      if (!shippingAddress) {
        throw new DomainError(
          404,
          "ADDRESS_NOT_FOUND",
          "Delivery address was not found in your account.",
        );
      }

      let billingAddress = shippingAddress;
      if (input.billingAddressId && input.billingAddressId !== input.addressId) {
        const foundBilling = await tx.address.findFirst({
          where: { id: input.billingAddressId, userId },
        });
        if (!foundBilling) {
          throw new DomainError(
            404,
            "ADDRESS_NOT_FOUND",
            "Billing address was not found in your account.",
          );
        }
        billingAddress = foundBilling;
      }

      if (!cart || cart.items.length === 0) {
        throw new DomainError(
          400,
          "CART_EMPTY",
          "Your shopping cart is empty. Add products before placing an order.",
        );
      }

      const rules = rowToCommerceRulesDTO(settingsRow);

      // 2) Lock all involved ProductVariants in deterministic ascending UUID order
      const sortedVariantIds = Array.from(
        new Set(cart.items.map((i) => i.variantId)),
      ).sort((a, b) => a.localeCompare(b));

      for (const variantId of sortedVariantIds) {
        await tx.$queryRaw`
          SELECT id FROM product_variants WHERE id = ${variantId}::uuid FOR UPDATE
        `;
      }

      // Fetch fresh authoritative variant + product state AFTER locking
      const lockedVariants = await tx.productVariant.findMany({
        where: { id: { in: sortedVariantIds } },
        include: {
          product: {
            include: {
              category: { select: { isActive: true } },
              images: {
                orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
                take: 1,
              },
            },
          },
        },
      });
      const variantMap = new Map(lockedVariants.map((v) => [v.id, v]));

      // Validate live publication, active status, and available inventory
      for (const item of cart.items) {
        const variant = variantMap.get(item.variantId);
        if (
          !variant ||
          !variant.isActive ||
          variant.deletedAt !== null ||
          variant.product.status !== "PUBLISHED" ||
          variant.product.deletedAt !== null ||
          !variant.product.category.isActive
        ) {
          throw new DomainError(
            409,
            "VARIANT_UNAVAILABLE",
            "One or more items in your cart are no longer available. Please review your cart.",
          );
        }

        const availableStock = computeAvailableStock(
          variant.stockOnHand,
          variant.stockReserved,
        );
        if (availableStock < item.quantity) {
          throw new DomainError(
            409,
            "INSUFFICIENT_STOCK",
            availableStock <= 0
              ? `"${variant.product.title} (${variant.packLabel})" is now out of stock.`
              : `Only ${availableStock} unit(s) left for "${variant.product.title} (${variant.packLabel})". Please update your cart.`,
          );
        }
      }

      const rawSubtotalPaise = cart.items.reduce((sum, item) => {
        const variant = variantMap.get(item.variantId)!;
        return sum + variant.pricePaise * item.quantity;
      }, 0);

      // 3) Lock and validate coupon atomically if attached to cart
      let lockedCoupon: {
        id: string;
        code: string;
        discountPaise: number;
      } | null = null;

      if (cart.couponId) {
        await tx.$queryRaw`
          SELECT id FROM coupons WHERE id = ${cart.couponId}::uuid FOR UPDATE
        `;
        const coupon = await tx.coupon.findUnique({
          where: { id: cart.couponId },
        });
        if (!coupon) {
          throw new DomainError(
            409,
            "COUPON_UNAVAILABLE",
            "The applied coupon is no longer available. Please review your cart.",
          );
        }

        const couponEval = evaluateCouponForSubtotal(coupon, rawSubtotalPaise, now);
        if (!couponEval.valid) {
          throw new DomainError(409, couponEval.reasonCode, couponEval.message);
        }

        if (coupon.maxUsesPerUser !== null) {
          const usedByUser = await tx.couponRedemption.count({
            where: {
              couponId: coupon.id,
              userId,
              status: { in: ["RESERVED", "APPLIED"] },
            },
          });
          if (usedByUser >= coupon.maxUsesPerUser) {
            throw new DomainError(
              409,
              "COUPON_USER_LIMIT_REACHED",
              `You have already used coupon "${coupon.code}" the maximum number of times.`,
            );
          }
        }

        lockedCoupon = {
          id: coupon.id,
          code: coupon.code,
          discountPaise: couponEval.discountPaise,
        };
      }

      // 4) Authoritative server-side pricing, shipping, COD, and GST calculation
      const pricing = calculateAuthoritativeOrderPricing({
        items: cart.items.map((item) => {
          const v = variantMap.get(item.variantId)!;
          return {
            id: item.id,
            unitPricePaise: v.pricePaise,
            mrpPaise: v.mrpPaise,
            quantity: item.quantity,
            gstRateBps: v.product.gstRateBps,
          };
        }),
        couponDiscountPaise: lockedCoupon?.discountPaise ?? 0,
        shippingAddress: {
          state: shippingAddress.state,
          postalCode: shippingAddress.postalCode,
          country: shippingAddress.country,
        },
        paymentMethod: input.paymentMethod,
        settings: rules,
      });

      if (!pricing.serviceable) {
        throw new DomainError(
          422,
          "ADDRESS_NOT_SERVICEABLE",
          pricing.serviceabilityMessage ||
            "Selected address is not serviceable for delivery.",
        );
      }

      if (input.paymentMethod === "COD" && !pricing.codEligible) {
        throw new DomainError(
          422,
          "COD_NOT_ELIGIBLE",
          pricing.codIneligibleReason || "Cash on Delivery is not eligible for this order.",
        );
      }

      // Guard against silent price or cart drift between customer review and submission
      if (
        input.expectedTotalPaise !== undefined &&
        input.expectedTotalPaise !== pricing.totalPaise
      ) {
        throw new DomainError(
          409,
          "PRICE_OR_STOCK_CHANGED",
          "Your cart total changed since you reviewed checkout. Please review the refreshed summary and confirm again.",
        );
      }

      // 5) Concurrency-safe order number generation
      const seqRows = await tx.$queryRaw<Array<{ nextval: bigint }>>`
        SELECT nextval('order_number_seq') AS nextval
      `;
      const seqNum = Number(seqRows[0]?.nextval ?? Date.now());
      const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
      const orderNumber = `SASA-${ym}-${String(seqNum).padStart(5, "0")}`;

      const isCod = input.paymentMethod === "COD";
      const reservationExpiresAt = isCod
        ? null
        : new Date(now.getTime() + ONLINE_RESERVATION_TTL_MINUTES * 60 * 1000);

      const linesByCartItemId = new Map(pricing.lines.map((l) => [l.id, l]));

      // 6) Persist Order & Immutable OrderItem Snapshots
      const order = await tx.order.create({
        data: {
          orderNumber,
          userId,
          idempotencyKey: trimmedKey,
          paymentMethod: input.paymentMethod,
          paymentStatus: isCod ? "AWAITING_COD" : "PENDING",
          fulfilmentStatus: isCod ? "CONFIRMED" : "PLACED",
          reconciliationStatus: "NORMAL",
          currency: "INR",
          subtotalPaise: pricing.subtotalPaise,
          discountPaise: pricing.discountPaise,
          shippingPaise: pricing.shippingPaise,
          codFeePaise: pricing.codFeePaise,
          taxablePaise: pricing.taxablePaise,
          taxPaise: pricing.taxPaise,
          cgstPaise: pricing.cgstPaise,
          sgstPaise: pricing.sgstPaise,
          igstPaise: pricing.igstPaise,
          taxMode: pricing.taxMode,
          totalPaise: pricing.totalPaise,
          couponCodeSnapshot: lockedCoupon?.code ?? null,
          shippingAddressSnapshot: addressToSnapshot(
            shippingAddress,
          ) as unknown as Prisma.InputJsonValue,
          billingAddressSnapshot: addressToSnapshot(
            billingAddress,
          ) as unknown as Prisma.InputJsonValue,
          placedAt: now,
          confirmedAt: isCod ? now : null,
          items: {
            create: cart.items.map((item) => {
              const v = variantMap.get(item.variantId)!;
              const line = linesByCartItemId.get(item.id)!;
              const img = v.product.images[0] ?? null;
              return {
                productId: v.product.id,
                variantId: v.id,
                skuSnapshot: v.sku,
                productTitleSnapshot: v.product.title,
                packLabelSnapshot: v.packLabel,
                imageUrlSnapshot: img ? sanitizeProductImageUrl(img.url) : null,
                hsnCodeSnapshot: v.product.hsnCode,
                gstRateBpsSnapshot: line.gstRateBps,
                mrpPaiseSnapshot: v.mrpPaise,
                unitPricePaise: v.pricePaise,
                quantity: item.quantity,
                lineSubtotalPaise: line.lineSubtotalPaise,
                discountPaise: line.discountPaise,
                taxablePaise: line.taxablePaise,
                taxPaise: line.taxPaise,
                cgstPaise: line.cgstPaise,
                sgstPaise: line.sgstPaise,
                igstPaise: line.igstPaise,
                lineTotalPaise: line.lineTotalPaise,
              };
            }),
          },
        },
      });

      // 7) Inventory Reservation (Online) OR Immediate Committed Deduction (COD)
      for (const item of cart.items) {
        const variant = variantMap.get(item.variantId)!;
        if (isCod) {
          const nextOnHand = variant.stockOnHand - item.quantity;
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { stockOnHand: nextOnHand },
          });
          await tx.stockReservation.create({
            data: {
              orderId: order.id,
              variantId: variant.id,
              quantity: item.quantity,
              status: "COMMITTED",
              expiresAt: now,
              resolvedAt: now,
            },
          });
          await tx.inventoryMovement.create({
            data: {
              variantId: variant.id,
              movementType: "COMMIT_SALE",
              quantityDelta: -item.quantity,
              stockBefore: variant.stockOnHand,
              stockAfter: nextOnHand,
              reason: `Committed stock for COD order ${orderNumber}`,
              orderId: order.id,
              actorUserId: userId,
            },
          });
        } else {
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { stockReserved: variant.stockReserved + item.quantity },
          });
          await tx.stockReservation.create({
            data: {
              orderId: order.id,
              variantId: variant.id,
              quantity: item.quantity,
              status: "ACTIVE",
              expiresAt: reservationExpiresAt!,
            },
          });
          await tx.inventoryMovement.create({
            data: {
              variantId: variant.id,
              movementType: "RESERVE",
              quantityDelta: 0,
              stockBefore: variant.stockOnHand,
              stockAfter: variant.stockOnHand,
              reason: `Reserved ${item.quantity} unit(s) for online order ${orderNumber} (${ONLINE_RESERVATION_TTL_MINUTES}m TTL)`,
              orderId: order.id,
              actorUserId: userId,
            },
          });
        }
      }

      // 8) Atomic Coupon Redemption
      if (lockedCoupon) {
        await tx.coupon.update({
          where: { id: lockedCoupon.id },
          data: { usedCount: { increment: 1 } },
        });
        await tx.couponRedemption.create({
          data: {
            couponId: lockedCoupon.id,
            userId,
            orderId: order.id,
            discountPaise: pricing.discountPaise,
            status: isCod ? "APPLIED" : "RESERVED",
          },
        });
      }

      // 9) Initial Order Status History & COD Payment Record / Invoice
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: null,
          toStatus: "PLACED",
          actorUserId: userId,
          actorType: "CUSTOMER",
          note: isCod
            ? "Order placed with Cash on Delivery."
            : "Order placed; awaiting verified online payment.",
        },
      });

      if (isCod) {
        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            fromStatus: "PLACED",
            toStatus: "CONFIRMED",
            actorType: "SYSTEM",
            note: "Cash on Delivery order confirmed and stock allocated. Payment remains AWAITING_COD until collected.",
          },
        });

        await tx.payment.create({
          data: {
            orderId: order.id,
            attemptNumber: 1,
            provider: "COD",
            amountPaise: order.totalPaise,
            currency: "INR",
            status: "PENDING",
          },
        });

        // Issue immutable invoice snapshot cleanly for confirmed COD orders
        const invoiceService = new InvoiceService(this.db);
        await invoiceService.ensureInvoiceForOrder(order.id, tx);
      }

      // 10) Clear customer's cart items & applied coupon
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({
        where: { id: cart.id },
        data: { couponId: null },
      });

      await recordAuditLog(tx, {
        actorUserId: userId,
        actorRole: "CUSTOMER",
        action: "ORDER_CREATED",
        entityType: "Order",
        entityId: order.id,
        metadata: {
          orderNumber,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          fulfilmentStatus: order.fulfilmentStatus,
          totalPaise: order.totalPaise,
          itemCount: cart.items.reduce((sum, i) => sum + i.quantity, 0),
        },
      });

      return {
        dto: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          fulfilmentStatus: order.fulfilmentStatus,
          totalPaise: order.totalPaise,
          currency: order.currency,
          reservationExpiresAt: reservationExpiresAt?.toISOString() ?? null,
          idempotentReplay: false,
        } satisfies CreateOrderResultDTO,
        notifyCodPayload: isCod
          ? {
              orderId: order.id,
              orderNumber: order.orderNumber,
              recipientEmail: user.email,
              recipientName: user.name,
              totalPaise: order.totalPaise,
            }
          : null,
      };
    });

    // Post-commit transactional notification (never blocks or corrupts committed order)
    if (createdResult.notifyCodPayload) {
      await this.notifications
        .notifyOrderConfirmed({
          ...createdResult.notifyCodPayload,
          paymentMethod: "COD",
        })
        .catch(() => undefined);
    }

    return createdResult.dto;
  }
}

export const defaultCheckoutService = new CheckoutService();
