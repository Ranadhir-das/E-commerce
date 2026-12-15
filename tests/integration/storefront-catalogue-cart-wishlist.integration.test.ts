import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { assertDedicatedTestDatabaseUrl } from "@/config/env";
import {
  clearSyntheticDemoData,
  seedDevCatalogue,
} from "@/server/db/seed-fixtures";
import { CatalogueService } from "@/server/services/catalogue.service";
import { CartService } from "@/server/services/cart.service";
import { WishlistService } from "@/server/services/wishlist.service";
import { DomainError } from "@/server/services/domain-errors";
import { PrismaAuthRepository } from "@/server/repositories/auth.repository";
import { VersionedBcryptPasswordHasher } from "@/server/auth/password-hasher";
import { productListQuerySchema } from "@/server/validation/storefront";

const testDbUrl = process.env.TEST_DATABASE_URL;
const canRunDbTests = Boolean(
  testDbUrl &&
    !testDbUrl.includes("CHANGE_ME") &&
    (() => {
      try {
        assertDedicatedTestDatabaseUrl(testDbUrl);
        return true;
      } catch {
        return false;
      }
    })(),
);

describe.skipIf(!canRunDbTests)(
  "PostgreSQL Integration — Gate C Catalogue, Cart, Merge, Coupons & Wishlist (sasa_ayurveda_test)",
  () => {
    let pool: Pool;
    let prisma: PrismaClient;
    let catalogueService: CatalogueService;
    let cartService: CartService;
    let wishlistService: WishlistService;
    let userAId: string;
    let userBId: string;

    beforeAll(async () => {
      assertDedicatedTestDatabaseUrl(testDbUrl);
      pool = new Pool({ connectionString: testDbUrl, max: 5 });
      prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

      catalogueService = new CatalogueService(prisma);
      cartService = new CartService(prisma);
      wishlistService = new WishlistService(prisma);

      // Clean test database safely (strictly verified sasa_ayurveda_test)
      await prisma.$executeRawUnsafe(
        "TRUNCATE TABLE wishlists, cart_items, carts, coupons, product_variants, product_images, products, categories, audit_logs, password_reset_tokens, sessions, users RESTART IDENTITY CASCADE",
      );

      await seedDevCatalogue(prisma);

      // Create two test customers for ownership isolation & cart-merge verification
      const authRepo = new PrismaAuthRepository(prisma);
      const hasher = new VersionedBcryptPasswordHasher(10);
      const hash = await hasher.hash("CustomerPass#2026");

      const userA = await authRepo.createUser({
        name: "Customer Alpha",
        email: "alpha.customer@sasa-test.local",
        mobile: "9876543210",
        passwordHash: hash,
        role: "CUSTOMER",
      });
      const userB = await authRepo.createUser({
        name: "Customer Beta",
        email: "beta.customer@sasa-test.local",
        mobile: "9876543211",
        passwordHash: hash,
        role: "CUSTOMER",
      });

      userAId = userA.id;
      userBId = userB.id;
    });

    afterAll(async () => {
      if (prisma) {
        await prisma.$executeRawUnsafe(
          "TRUNCATE TABLE wishlists, cart_items, carts, coupons, product_variants, product_images, products, categories, audit_logs, password_reset_tokens, sessions, users RESTART IDENTITY CASCADE",
        );
        await prisma.$disconnect();
      }
      if (pool) {
        await pool.end();
      }
    });

    it("lists only published products and strictly excludes DRAFT & ARCHIVED products everywhere", async () => {
      const all = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ limit: 48 }),
      );
      expect(all.meta.total).toBe(12);
      const slugs = all.items.map((p) => p.slug);
      expect(slugs).toContain("sasa-pil-preventer");
      expect(slugs).not.toContain("sample-unpublished-draft-item");
      expect(slugs).not.toContain("sample-archived-legacy-item");

      // Direct detail URLs must return null (HTTP 404) for draft, archived, and invalid slugs
      expect(
        await catalogueService.getPublicProductBySlug("sample-unpublished-draft-item"),
      ).toBeNull();
      expect(
        await catalogueService.getPublicProductBySlug("sample-archived-legacy-item"),
      ).toBeNull();
      expect(
        await catalogueService.getPublicProductBySlug("non-existent-slug-999"),
      ).toBeNull();
    });

    it("filters accurately by category, subcategory, search (incl. SQLi payload), inStock, sort & pagination", async () => {
      // Category hierarchy (digestive-care includes herbal-capsules + churnas-powders)
      const categories = await catalogueService.listPublicCategories();
      const digestive = categories.find((c) => c.slug === "digestive-care");
      expect(digestive).toBeDefined();
      expect(digestive!.children.length).toBe(2);
      expect(digestive!.productCount).toBe(3);

      const catRes = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ category: "digestive-care", limit: 20 }),
      );
      expect(catRes.meta.total).toBe(3);

      // Subcategory narrows cleanly
      const subRes = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ subcategory: "churnas-powders", limit: 20 }),
      );
      expect(subRes.meta.total).toBe(2);
      expect(subRes.items.every((p) => p.category.slug === "churnas-powders")).toBe(true);

      // Search by title / SKU + SQL injection safety check
      const searchRes = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ q: "Triphala" }),
      );
      expect(searchRes.items.map((p) => p.slug)).toContain("sample-triphala-churna-blend");

      const sqliRes = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ q: "'; DROP TABLE products; --" }),
      );
      expect(sqliRes.meta.total).toBe(0);

      // In-stock filter excludes fully out-of-stock product
      const inStockRes = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ inStock: "true", limit: 48 }),
      );
      expect(inStockRes.meta.total).toBe(11);
      expect(inStockRes.items.map((p) => p.slug)).not.toContain(
        "sample-seasonal-reserve-blend",
      );

      // Ascending & descending price sorting
      const asc = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ sort: "price_asc", limit: 48 }),
      );
      for (let i = 1; i < asc.items.length; i++) {
        expect(asc.items[i]!.minPricePaise).toBeGreaterThanOrEqual(
          asc.items[i - 1]!.minPricePaise,
        );
      }

      const desc = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ sort: "price_desc", limit: 48 }),
      );
      for (let i = 1; i < desc.items.length; i++) {
        expect(desc.items[i]!.minPricePaise).toBeLessThanOrEqual(
          desc.items[i - 1]!.minPricePaise,
        );
      }

      // Pagination across multiple pages
      const page1 = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ page: 1, limit: 5 }),
      );
      const page2 = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ page: 2, limit: 5 }),
      );
      expect(page1.items.length).toBe(5);
      expect(page2.items.length).toBe(5);
      expect(page1.meta.totalPages).toBe(3);
      expect(page1.items[0]!.id).not.toBe(page2.items[0]!.id);
    });

    it("returns independent variant prices, stock, and combo flags accurately on product detail", async () => {
      const ashw = await catalogueService.getPublicProductBySlug(
        "sample-ashwagandha-root-capsules",
      );
      expect(ashw).not.toBeNull();
      expect(ashw!.variants.length).toBe(3);

      const v60 = ashw!.variants.find((v) => v.sku === "DEMO-ASHW-60C");
      const v120 = ashw!.variants.find((v) => v.sku === "DEMO-ASHW-120C");
      const vDuo = ashw!.variants.find((v) => v.sku === "DEMO-ASHW-DUO");

      expect(v60?.pricePaise).toBe(54900);
      expect(v60?.inStock).toBe(true);
      expect(v120?.pricePaise).toBe(99900);
      expect(v120?.inStock).toBe(false);
      expect(v120?.availableStock).toBe(0);
      expect(vDuo?.isCombo).toBe(true);
      expect(vDuo?.lowStock).toBe(true);
    });

    it("enforces anonymous & authenticated cart persistence, stock limits, server totals, ownership isolation & coupon rules", async () => {
      const pil = await catalogueService.getPublicProductBySlug("sasa-pil-preventer");
      const pilVariantId = pil!.variants[0]!.id;

      const oosProduct = await catalogueService.getPublicProductBySlug(
        "sample-seasonal-reserve-blend",
      );
      const oosVariantId = oosProduct!.variants[0]!.id;

      // Out-of-stock variant rejected cleanly
      await expect(
        cartService.addItem(
          { type: "anonymous", rawToken: null },
          { variantId: oosVariantId, quantity: 1 },
        ),
      ).rejects.toMatchObject({ statusCode: 409, code: "OUT_OF_STOCK" });

      // Draft product variant rejected cleanly
      const draftVariant = await prisma.productVariant.findUniqueOrThrow({
        where: { sku: "DEMO-DRAFT-001" },
      });
      await expect(
        cartService.addItem(
          { type: "anonymous", rawToken: null },
          { variantId: draftVariant.id, quantity: 1 },
        ),
      ).rejects.toMatchObject({ statusCode: 404, code: "VARIANT_UNAVAILABLE" });

      // Add item anonymously -> generates opaque 256-bit token
      const added1 = await cartService.addItem(
        { type: "anonymous", rawToken: null },
        { variantId: pilVariantId, quantity: 1 },
      );
      expect(added1.newAnonymousToken).toBeDefined();
      const anonToken = added1.newAnonymousToken!;
      expect(added1.cart.itemCount).toBe(1);
      expect(added1.cart.totals.subtotalPaise).toBe(79900); // authoritative DB price ₹799

      // Duplicate add increments cleanly & persists across reads
      const added2 = await cartService.addItem(
        { type: "anonymous", rawToken: anonToken },
        { variantId: pilVariantId, quantity: 1 },
      );
      expect(added2.cart.itemCount).toBe(2);
      expect(added2.cart.totals.subtotalPaise).toBe(159800);

      // Quantity cap (> 10) rejected
      await expect(
        cartService.addItem(
          { type: "anonymous", rawToken: anonToken },
          { variantId: pilVariantId, quantity: 9 },
        ),
      ).rejects.toMatchObject({ statusCode: 400, code: "MAX_QUANTITY_EXCEEDED" });

      // Ownership isolation: another anonymous token or User B cannot mutate anon cart's item!
      const anonItemId = added2.cart.items[0]!.id;
      await expect(
        cartService.updateItemQuantity(
          { type: "user", userId: userBId },
          anonItemId,
          1,
        ),
      ).rejects.toMatchObject({ statusCode: 404, code: "CART_ITEM_NOT_FOUND" });

      // Coupon validation: invalid, expired, inactive, exhausted rejected
      await expect(
        cartService.applyOrRemoveCoupon(
          { type: "anonymous", rawToken: anonToken },
          "EXPIRED20",
        ),
      ).rejects.toMatchObject({ statusCode: 400, code: "COUPON_EXPIRED" });

      await expect(
        cartService.applyOrRemoveCoupon(
          { type: "anonymous", rawToken: anonToken },
          "INACTIVE10",
        ),
      ).rejects.toMatchObject({ statusCode: 400, code: "COUPON_INACTIVE" });

      await expect(
        cartService.applyOrRemoveCoupon(
          { type: "anonymous", rawToken: anonToken },
          "MAXEDOUT",
        ),
      ).rejects.toMatchObject({ statusCode: 400, code: "COUPON_USAGE_EXHAUSTED" });

      // Valid coupon WELCOME10 applies 10% (₹159.80 = 15980 paise) WITHOUT incrementing usedCount!
      const withCoupon = await cartService.applyOrRemoveCoupon(
        { type: "anonymous", rawToken: anonToken },
        "WELCOME10",
      );
      expect(withCoupon.totals.couponDiscountPaise).toBe(15980);
      expect(withCoupon.totals.estimatedTotalPaise).toBe(159800 - 15980);

      const couponRow = await prisma.coupon.findUniqueOrThrow({
        where: { code: "WELCOME10" },
      });
      expect(couponRow.usedCount).toBe(0);

      // Remove coupon cleanly
      const withoutCoupon = await cartService.applyOrRemoveCoupon(
        { type: "anonymous", rawToken: anonToken },
        null,
      );
      expect(withoutCoupon.appliedCoupon).toBeNull();
      expect(withoutCoupon.totals.couponDiscountPaise).toBe(0);
    });

    it("merges anonymous cart into authenticated customer cart transactionally and idempotently under concurrent retries", async () => {
      const ashw = await catalogueService.getPublicProductBySlug(
        "sample-ashwagandha-root-capsules",
      );
      // Duo has stockOnHand = 4 (low stock -> tests capping during merge!)
      const duoVariant = ashw!.variants.find((v) => v.sku === "DEMO-ASHW-DUO")!;
      const singleVariant = ashw!.variants.find((v) => v.sku === "DEMO-ASHW-60C")!;

      // User A already has 3 units of Duo in their authenticated cart
      await cartService.addItem(
        { type: "user", userId: userAId },
        { variantId: duoVariant.id, quantity: 3 },
      );

      // Anonymous shopper adds 2 units of Duo (3 + 2 = 5 -> must cap at stock 4!) + 1 unit of Single + WELCOME10 coupon
      const anonAdd1 = await cartService.addItem(
        { type: "anonymous", rawToken: null },
        { variantId: duoVariant.id, quantity: 2 },
      );
      const anonToken = anonAdd1.newAnonymousToken!;
      await cartService.addItem(
        { type: "anonymous", rawToken: anonToken },
        { variantId: singleVariant.id, quantity: 1 },
      );
      await cartService.applyOrRemoveCoupon(
        { type: "anonymous", rawToken: anonToken },
        "WELCOME10",
      );

      // Fire TWO concurrent merge calls simultaneously to test concurrency & idempotency!
      const [m1, m2] = await Promise.all([
        cartService.mergeAnonymousCartIntoUserCart(userAId, anonToken),
        cartService.mergeAnonymousCartIntoUserCart(userAId, anonToken),
      ]);

      // Exactly one performed the merge, the other was a safe idempotent no-op!
      const mergedFlags = [m1.mergeSummary.merged, m2.mergeSummary.merged].sort();
      expect(mergedFlags).toEqual([false, true]);

      const winner = m1.mergeSummary.merged ? m1 : m2;
      expect(winner.mergeSummary.cappedItems.length).toBe(1);
      expect(winner.mergeSummary.couponCarriedOver).toBe("WELCOME10");

      const finalCart = await cartService.getCart({ type: "user", userId: userAId });
      const duoInCart = finalCart.items.find((i) => i.variantId === duoVariant.id);
      const singleInCart = finalCart.items.find((i) => i.variantId === singleVariant.id);

      expect(duoInCart?.quantity).toBe(4); // Capped at live stock (4), NOT doubled to 6!
      expect(singleInCart?.quantity).toBe(1); // NOT doubled to 2!
      expect(finalCart.appliedCoupon?.code).toBe("WELCOME10");
    });

    it("enforces wishlist duplicate prevention, customer ownership isolation, unavailable protection, and move-to-cart", async () => {
      const triphala = await catalogueService.getPublicProductBySlug(
        "sample-triphala-churna-blend",
      );
      const oosProduct = await catalogueService.getPublicProductBySlug(
        "sample-seasonal-reserve-blend",
      );

      // Add + duplicate add returns same entry without creating duplicate DB rows
      const first = await wishlistService.addItem(userAId, {
        productId: triphala!.id,
      });
      const dup = await wishlistService.addItem(userAId, {
        productId: triphala!.id,
      });
      expect(first.created).toBe(true);
      expect(dup.created).toBe(false);
      expect(dup.item.id).toBe(first.item.id);

      // Cross-customer ownership check: User B cannot remove or move User A's wishlist item!
      await expect(
        wishlistService.removeItem(userBId, first.item.id),
      ).rejects.toThrow(DomainError);
      await expect(
        wishlistService.removeItem(userBId, first.item.id),
      ).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });

      await expect(
        wishlistService.moveToCart(userBId, first.item.id),
      ).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });

      // Move available item to User A's cart -> removes from wishlist & adds to cart
      const moved = await wishlistService.moveToCart(userAId, first.item.id);
      expect(moved.wishlist.find((w) => w.id === first.item.id)).toBeUndefined();
      expect(moved.cart.items.some((i) => i.productId === triphala!.id)).toBe(true);

      // Saving an out-of-stock product is allowed, but move-to-cart rejects cleanly with 409
      const savedOos = await wishlistService.addItem(userAId, {
        productId: oosProduct!.id,
      });
      expect(savedOos.item.isAvailable).toBe(false);
      await expect(
        wishlistService.moveToCart(userAId, savedOos.item.id),
      ).rejects.toMatchObject({ statusCode: 409, code: "PRODUCT_UNAVAILABLE" });
    });

    it("removes synthetic demonstration data safely while preserving real audited product records", async () => {
      const cleanup = await clearSyntheticDemoData(prisma);
      expect(cleanup.removedProducts).toBe(13);
      expect(cleanup.removedCoupons).toBe(5);

      const remaining = await catalogueService.listPublicProducts(
        productListQuerySchema.parse({ limit: 48 }),
      );
      expect(remaining.meta.total).toBe(1);
      expect(remaining.items[0]!.slug).toBe("sasa-pil-preventer");
      expect(remaining.items[0]!.isSyntheticDemo).toBe(false);
    });
  },
);
