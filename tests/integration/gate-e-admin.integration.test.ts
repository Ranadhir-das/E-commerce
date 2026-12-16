import "dotenv/config";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { assertDedicatedTestDatabaseUrl } from "@/config/env";
import { requireAdminMutation, requireAdminRequest } from "@/server/auth/admin-guard";
import { VersionedBcryptPasswordHasher } from "@/server/auth/password-hasher";
import { SlidingWindowRateLimiter } from "@/server/auth/rate-limiter";
import { AuthError, SessionService } from "@/server/auth/session-service";
import { PrismaAuthRepository } from "@/server/repositories/auth.repository";
import { AdminCatalogueService } from "@/server/services/admin-catalogue.service";
import { AdminContentService } from "@/server/services/admin-content.service";
import { AdminCouponsService } from "@/server/services/admin-coupons.service";
import { AdminCustomersService } from "@/server/services/admin-customers.service";
import { AdminDashboardService } from "@/server/services/admin-dashboard.service";
import { AdminEnquiriesService } from "@/server/services/admin-enquiries.service";
import { AdminInventoryService } from "@/server/services/admin-inventory.service";
import { AuditLogService } from "@/server/services/audit.service";
import { CartService } from "@/server/services/cart.service";
import { CatalogueService } from "@/server/services/catalogue.service";
import { CmsService } from "@/server/services/cms.service";
import { CsvProductImportService } from "@/server/services/csv-import.service";
import { DomainError } from "@/server/services/domain-errors";
import { MediaService } from "@/server/services/media.service";
import { StoreSettingsService } from "@/server/services/store-settings.service";
import { LocalDiskMediaStorageAdapter } from "@/server/storage/media-storage";
import type { AuthenticatedSession } from "@/types/auth";

describe("Gate E Real PostgreSQL Administration Integration & Concurrency Suite (sasa_ayurveda_test)", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  let hasher: VersionedBcryptPasswordHasher;
  let sessionService: SessionService;
  let catalogueAdmin: AdminCatalogueService;
  let publicCatalogue: CatalogueService;
  let inventoryAdmin: AdminInventoryService;
  let couponsAdmin: AdminCouponsService;
  let customersAdmin: AdminCustomersService;
  let contentAdmin: AdminContentService;
  let publicCms: CmsService;
  let enquiriesAdmin: AdminEnquiriesService;
  let settingsService: StoreSettingsService;
  let dashboardAdmin: AdminDashboardService;
  let csvImportService: CsvProductImportService;
  let auditService: AuditLogService;
  let cartService: CartService;
  let mediaTempDir: string;
  let mediaAdapter: LocalDiskMediaStorageAdapter;
  let mediaService: MediaService;

  let adminSession: AuthenticatedSession;
  let adminCookieHeader: string;
  let customerCookieHeader: string;
  let customerId: string;

  async function cleanTestDb() {
    assertDedicatedTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    await prisma.inventoryMovement.deleteMany();
    await prisma.mediaAsset.deleteMany();
    await prisma.cartItem.deleteMany();
    await prisma.cart.deleteMany();
    await prisma.wishlist.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.faq.deleteMany();
    await prisma.productImage.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    await prisma.cmsPage.deleteMany();
    await prisma.blogPost.deleteMany();
    await prisma.testimonial.deleteMany();
    await prisma.banner.deleteMany();
    await prisma.enquiry.deleteMany();
    await prisma.address.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
    await prisma.storeSetting.deleteMany();
  }

  beforeAll(async () => {
    const testDbUrl = process.env.TEST_DATABASE_URL;
    assertDedicatedTestDatabaseUrl(testDbUrl);

    pool = new Pool({ connectionString: testDbUrl, max: 8 });
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
    hasher = new VersionedBcryptPasswordHasher(4);

    mediaTempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sasa-gate-e-media-"));
    mediaAdapter = new LocalDiskMediaStorageAdapter(mediaTempDir);

    catalogueAdmin = new AdminCatalogueService(prisma);
    publicCatalogue = new CatalogueService(prisma);
    inventoryAdmin = new AdminInventoryService(prisma);
    couponsAdmin = new AdminCouponsService(prisma);
    customersAdmin = new AdminCustomersService(prisma);
    contentAdmin = new AdminContentService(prisma);
    publicCms = new CmsService(prisma);
    enquiriesAdmin = new AdminEnquiriesService(prisma);
    settingsService = new StoreSettingsService(prisma);
    dashboardAdmin = new AdminDashboardService(prisma);
    csvImportService = new CsvProductImportService(prisma);
    auditService = new AuditLogService(prisma);
    cartService = new CartService(prisma);
  });

  beforeEach(async () => {
    await cleanTestDb();

    sessionService = new SessionService({
      repo: new PrismaAuthRepository(prisma),
      hasher,
      rateLimiter: new SlidingWindowRateLimiter({ maxRequests: 20, windowMs: 60_000 }),
      sessionTtlDays: 7,
    });
    mediaService = new MediaService({
      prisma,
      storage: mediaAdapter,
      rateLimiter: new SlidingWindowRateLimiter({ maxRequests: 30, windowMs: 60_000 }),
    });

    const adminHash = await hasher.hash("AdminTestPass#2026!");
    await prisma.user.create({
      data: {
        name: "SASA Integration Admin",
        email: "admin-int@sasa-test.local",
        mobile: "9876543210",
        passwordHash: adminHash,
        role: "ADMIN",
        status: "ACTIVE",
      },
    });
    const issuedAdmin = await sessionService.loginWithPassword(
      { email: "admin-int@sasa-test.local", password: "AdminTestPass#2026!" },
      { userAgent: "vitest-admin" },
    );
    const validatedAdmin = await sessionService.validateSessionToken(issuedAdmin.rawToken);
    if (!validatedAdmin) throw new Error("Failed to create test admin session");
    adminSession = validatedAdmin;
    adminCookieHeader = `sasa_session=${issuedAdmin.rawToken}`;

    const custHash = await hasher.hash("CustomerTestPass#2026!");
    const customerUser = await prisma.user.create({
      data: {
        name: "SASA Test Customer",
        email: "customer-int@sasa-test.local",
        mobile: "9123456780",
        passwordHash: custHash,
        role: "CUSTOMER",
        status: "ACTIVE",
      },
    });
    customerId = customerUser.id;
    const issuedCust = await sessionService.loginWithPassword(
      { email: "customer-int@sasa-test.local", password: "CustomerTestPass#2026!" },
      { userAgent: "vitest-customer" },
    );
    customerCookieHeader = `sasa_session=${issuedCust.rawToken}`;
  });

  afterAll(async () => {
    await cleanTestDb();
    await prisma.$disconnect();
    await pool.end();
    await fs.rm(mediaTempDir, { recursive: true, force: true });
  });

  it("enforces centralized server-side ADMIN RBAC and CSRF origin protection", async () => {
    // 1. Anonymous rejected with 401
    await expect(
      requireAdminRequest(new Request("http://127.0.0.1:3000/api/v1/admin/dashboard"), sessionService),
    ).rejects.toMatchObject({ statusCode: 401 });

    // 2. Authenticated CUSTOMER rejected with 403
    await expect(
      requireAdminRequest(
        new Request("http://127.0.0.1:3000/api/v1/admin/dashboard", {
          headers: { cookie: customerCookieHeader },
        }),
        sessionService,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });

    // 3. Authenticated ADMIN succeeds on GET
    const ok = await requireAdminRequest(
      new Request("http://127.0.0.1:3000/api/v1/admin/dashboard", {
        headers: { cookie: adminCookieHeader },
      }),
      sessionService,
    );
    expect(ok.user.role).toBe("ADMIN");

    // 4. Cross-origin CSRF mutation rejected with 403 even with valid ADMIN cookie
    await expect(
      requireAdminMutation(
        new Request("http://127.0.0.1:3000/api/v1/admin/categories", {
          method: "POST",
          headers: {
            cookie: adminCookieHeader,
            origin: "https://evil.example.com",
            host: "127.0.0.1:3000",
          },
        }),
        sessionService,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("manages categories with duplicate/cycle/delete guards and storefront visibility propagation", async () => {
    const parent = await catalogueAdmin.createCategory(adminSession, {
      name: "Herbal Wellness",
      nameHi: "हर्बल वेलनेस",
      slug: "herbal-wellness",
      parentId: null,
      description: "Core category",
      imageUrl: null,
      isActive: true,
      sortOrder: 1,
      metaTitle: null,
      metaDescription: null,
    });

    const child = await catalogueAdmin.createCategory(adminSession, {
      name: "Daily Tonics",
      nameHi: null,
      slug: "daily-tonics",
      parentId: parent.id,
      description: null,
      imageUrl: null,
      isActive: true,
      sortOrder: 2,
      metaTitle: null,
      metaDescription: null,
    });

    // Duplicate slug rejected 409
    await expect(
      catalogueAdmin.createCategory(adminSession, {
        name: "Duplicate",
        nameHi: null,
        slug: "herbal-wellness",
        parentId: null,
        description: null,
        imageUrl: null,
        isActive: true,
        sortOrder: 3,
        metaTitle: null,
        metaDescription: null,
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: "DUPLICATE_SLUG" });

    // Circular relationship (setting parent's parent to child) rejected 400
    await expect(
      catalogueAdmin.updateCategory(adminSession, parent.id, {
        name: parent.name,
        nameHi: parent.nameHi,
        slug: parent.slug,
        parentId: child.id,
        description: parent.description,
        imageUrl: null,
        isActive: true,
        sortOrder: 1,
        metaTitle: null,
        metaDescription: null,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: "CIRCULAR_CATEGORY_HIERARCHY" });

    // Parent with child cannot be deleted (409)
    await expect(
      catalogueAdmin.deleteCategory(adminSession, parent.id),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Leaf category without products can be deleted safely
    await catalogueAdmin.deleteCategory(adminSession, child.id);
    const remaining = await catalogueAdmin.listCategories();
    expect(remaining.map((c) => c.id)).toEqual([parent.id]);
  });

  it("enforces product publishing compliance gates, private notes hiding, variants, archival, and CSV import", async () => {
    const category = await catalogueAdmin.createCategory(adminSession, {
      name: "Digestive Care",
      nameHi: null,
      slug: "digestive-care",
      parentId: null,
      description: null,
      imageUrl: null,
      isActive: true,
      sortOrder: 1,
      metaTitle: null,
      metaDescription: null,
    });

    // Create draft product
    const draft = await catalogueAdmin.createProduct(adminSession, {
      categoryId: category.id,
      title: "SASA Botanical Churnam",
      titleHi: "सासा बोटैनिकल चूर्णम",
      slug: "sasa-botanical-churnam",
      shortDescription: "Herbal formulation",
      description: "Client-verified botanical formulation prepared in small batches.",
      descriptionHi: null,
      ingredients: "Amla, Haritaki, Bibhitaki",
      benefits: null,
      directionsForUse: "As advised on pack label.",
      precautions: "Keep dry.",
      licenceInfo: null,
      manufacturerDetails: "SASA Ayurveda, Kareli, M.P.",
      disclaimer: "Ayurvedic wellness product. Not intended to diagnose or treat disease.",
      hsnCode: null,
      gstRateBps: 0,
      badges: ["FEATURED"],
      isFeatured: true,
      isSyntheticDemo: false,
      status: "DRAFT",
      complianceReviewed: false,
      internalComplianceNotes: "PRIVATE_INTERNAL_NOTE_DO_NOT_LEAK",
      metaTitle: null,
      metaDescription: null,
    });

    // Attempting to publish without image, active variant, or compliance review fails 422
    await expect(
      catalogueAdmin.updateProduct(adminSession, draft.id, {
        categoryId: category.id,
        title: draft.title,
        titleHi: draft.titleHi,
        slug: draft.slug,
        shortDescription: draft.shortDescription,
        description: draft.description,
        descriptionHi: null,
        ingredients: draft.ingredients,
        benefits: null,
        directionsForUse: draft.directionsForUse,
        precautions: draft.precautions,
        licenceInfo: null,
        manufacturerDetails: draft.manufacturerDetails,
        disclaimer: draft.disclaimer,
        hsnCode: null,
        gstRateBps: 0,
        badges: ["FEATURED"],
        isFeatured: true,
        isSyntheticDemo: false,
        status: "PUBLISHED",
        complianceReviewed: false,
        internalComplianceNotes: draft.internalComplianceNotes,
        metaTitle: null,
        metaDescription: null,
      }),
    ).rejects.toMatchObject({ statusCode: 422, code: "PUBLICATION_VALIDATION_FAILED" });

    // Attach image + add active variant
    await catalogueAdmin.addProductImage(adminSession, draft.id, {
      url: "/images/sasa-product-placeholder.webp",
      altText: "SASA Botanical Churnam bottle",
      isPrimary: true,
      sortOrder: 0,
    });

    const withVariant = await catalogueAdmin.createVariant(adminSession, draft.id, {
      sku: "SASA-CHU-100G",
      packLabel: "100g Jar",
      packLabelHi: "100 ग्राम",
      isCombo: false,
      mrpPaise: 55000,
      pricePaise: 45000,
      stockOnHand: 20,
      lowStockThreshold: 5,
      weightGrams: 100,
      isActive: true,
      sortOrder: 0,
    });
    expect(withVariant.variants[0]?.stockOnHand).toBe(20);

    // Duplicate SKU rejected 409
    await expect(
      catalogueAdmin.createVariant(adminSession, draft.id, {
        sku: "SASA-CHU-100G",
        packLabel: "Duplicate",
        packLabelHi: null,
        isCombo: false,
        mrpPaise: 55000,
        pricePaise: 45000,
        stockOnHand: 5,
        lowStockThreshold: null,
        weightGrams: null,
        isActive: true,
        sortOrder: 1,
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: "DUPLICATE_SKU" });

    // Now publish with compliance review confirmed -> succeeds & appears publicly!
    const published = await catalogueAdmin.updateProduct(adminSession, draft.id, {
      categoryId: category.id,
      title: draft.title,
      titleHi: draft.titleHi,
      slug: draft.slug,
      shortDescription: draft.shortDescription,
      description: draft.description,
      descriptionHi: null,
      ingredients: draft.ingredients,
      benefits: null,
      directionsForUse: draft.directionsForUse,
      precautions: draft.precautions,
      licenceInfo: null,
      manufacturerDetails: draft.manufacturerDetails,
      disclaimer: draft.disclaimer,
      hsnCode: null,
      gstRateBps: 0,
      badges: ["FEATURED"],
      isFeatured: true,
      isSyntheticDemo: false,
      status: "PUBLISHED",
      complianceReviewed: true,
      internalComplianceNotes: "PRIVATE_INTERNAL_NOTE_DO_NOT_LEAK",
      metaTitle: null,
      metaDescription: null,
    });
    expect(published.status).toBe("PUBLISHED");
    expect(published.complianceReviewedAt).not.toBeNull();

    const publicView = await publicCatalogue.getPublicProductBySlug(draft.slug);
    expect(publicView).not.toBeNull();
    expect(JSON.stringify(publicView)).not.toContain("PRIVATE_INTERNAL_NOTE_DO_NOT_LEAK");

    // Archive hides product from public catalogue immediately while preserving DB record
    await catalogueAdmin.archiveProduct(adminSession, draft.id);
    const afterArchive = await publicCatalogue.getPublicProductBySlug(draft.slug);
    expect(afterArchive).toBeNull();

    // CSV Product Import: dry-run reports exact errors on bad category/price
    const badCsv = `product_slug,product_title,category_slug,description,sku,pack_label,mrp_rupees,selling_price_rupees,opening_stock\nbad-item,Bad Item,missing-cat,"Detailed description for csv validation test.",SASA-CSV-1,100g,300,450,5`;
    const dryBad = await csvImportService.importCsv(adminSession, badCsv, { dryRun: true });
    expect(dryBad.valid).toBe(false);
    expect(dryBad.errors.some((e) => e.field === "category_slug")).toBe(true);
    expect(dryBad.errors.some((e) => e.field === "selling_price_rupees")).toBe(true);

    // Valid CSV import commits DRAFT product + variant + CSV_IMPORT movement
    const goodCsv = `product_slug,product_title,category_slug,description,sku,pack_label,mrp_rupees,selling_price_rupees,opening_stock\ncsv-imported-pack,CSV Imported Pack,digestive-care,"Imported draft formulation for administrative review.",SASA-CSV-200G,200g Pack,600,499,12`;
    const committed = await csvImportService.importCsv(adminSession, goodCsv, { dryRun: false });
    expect(committed.valid).toBe(true);
    expect(committed.createdProducts).toBe(1);
    expect(committed.createdVariants).toBe(1);

    const importedDb = await prisma.product.findUnique({
      where: { slug: "csv-imported-pack" },
      include: { variants: { include: { inventoryMovements: true } } },
    });
    expect(importedDb?.status).toBe("DRAFT");
    expect(importedDb?.variants[0]?.inventoryMovements[0]?.movementType).toBe("CSV_IMPORT");
  });

  it("uploads, validates, protects in-use, and deletes media assets safely via Sharp", async () => {
    const pngBuffer = await sharp({
      create: {
        width: 120,
        height: 90,
        channels: 3,
        background: { r: 18, g: 55, b: 42 },
      },
    })
      .png()
      .toBuffer();

    const uploaded = await mediaService.uploadImage(adminSession, {
      buffer: pngBuffer,
      originalFilename: "../../malicious name!.png",
      altText: "Clean WebP test",
    });

    expect(uploaded.mimeType).toBe("image/webp");
    expect(uploaded.width).toBe(120);
    expect(uploaded.height).toBe(90);
    expect(uploaded.publicUrl).toMatch(/^\/api\/v1\/media\/20\d{2}\/\d{2}\/[0-9a-f-]+\.webp$/);

    // File exists in isolated storage
    const storedBytes = await mediaAdapter.get(uploaded.storageKey);
    expect(storedBytes).not.toBeNull();

    // Oversized buffer (>5 MB) rejected 413
    const hugeBuffer = Buffer.alloc(5 * 1024 * 1024 + 10);
    await expect(
      mediaService.uploadImage(adminSession, { buffer: hugeBuffer }),
    ).rejects.toMatchObject({ statusCode: 413, code: "FILE_TOO_LARGE" });

    // SVG masquerading as .png rejected 422
    await expect(
      mediaService.uploadImage(adminSession, {
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
        originalFilename: "fake.png",
      }),
    ).rejects.toMatchObject({ statusCode: 422, code: "UNSUPPORTED_MEDIA_TYPE" });

    // Attach asset to a category -> delete blocked 409 while referenced!
    const cat = await catalogueAdmin.createCategory(adminSession, {
      name: "Media Ref Cat",
      nameHi: null,
      slug: "media-ref-cat",
      parentId: null,
      description: null,
      imageUrl: uploaded.publicUrl,
      isActive: true,
      sortOrder: 1,
      metaTitle: null,
      metaDescription: null,
    });

    await expect(mediaService.deleteAsset(adminSession, uploaded.id)).rejects.toMatchObject({
      statusCode: 409,
    });

    // Detach image -> delete succeeds & removes file from disk
    await catalogueAdmin.updateCategory(adminSession, cat.id, {
      name: cat.name,
      nameHi: null,
      slug: cat.slug,
      parentId: null,
      description: null,
      imageUrl: null,
      isActive: true,
      sortOrder: 1,
      metaTitle: null,
      metaDescription: null,
    });
    await mediaService.deleteAsset(adminSession, uploaded.id);
    expect(await mediaAdapter.get(uploaded.storageKey)).toBeNull();
  });

  it("executes atomic FOR UPDATE inventory adjustments safely under concurrency and blocks negative/reserved violations", async () => {
    const cat = await catalogueAdmin.createCategory(adminSession, {
      name: "Inv Cat",
      nameHi: null,
      slug: "inv-cat",
      parentId: null,
      description: null,
      imageUrl: null,
      isActive: true,
      sortOrder: 1,
      metaTitle: null,
      metaDescription: null,
    });
    const prod = await catalogueAdmin.createProduct(adminSession, {
      categoryId: cat.id,
      title: "Inventory Test Product",
      titleHi: null,
      slug: "inventory-test-product",
      shortDescription: null,
      description: "Test formulation for inventory concurrency verification.",
      descriptionHi: null,
      ingredients: null,
      benefits: null,
      directionsForUse: null,
      precautions: null,
      licenceInfo: null,
      manufacturerDetails: null,
      disclaimer: "Disclaimer text",
      hsnCode: null,
      gstRateBps: 0,
      badges: [],
      isFeatured: false,
      isSyntheticDemo: false,
      status: "DRAFT",
      complianceReviewed: false,
      internalComplianceNotes: null,
      metaTitle: null,
      metaDescription: null,
    });
    const prodWithVariant = await catalogueAdmin.createVariant(adminSession, prod.id, {
      sku: "SASA-INV-CONC",
      packLabel: "100g",
      packLabelHi: null,
      isCombo: false,
      mrpPaise: 40000,
      pricePaise: 35000,
      stockOnHand: 20,
      lowStockThreshold: 5,
      weightGrams: 100,
      isActive: true,
      sortOrder: 0,
    });
    const variant = prodWithVariant.variants[0]!;

    // Simulate 5 reserved units
    await prisma.productVariant.update({
      where: { id: variant.id },
      data: { stockReserved: 5 },
    });

    // Attempting to drop below stockReserved (20 - 16 = 4 < 5) fails 409
    await expect(
      inventoryAdmin.adjustStock(adminSession, {
        variantId: variant.id,
        quantityDelta: -16,
        reason: "Should fail below reserved",
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: "BELOW_RESERVED_STOCK" });

    // Attempting to drop below 0 fails 409
    await expect(
      inventoryAdmin.adjustStock(adminSession, {
        variantId: variant.id,
        quantityDelta: -25,
        reason: "Should fail negative",
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: "NEGATIVE_STOCK_FORBIDDEN" });

    // 5 concurrent adjustments: +10, -4, +7, -3, +5 => net +15 => final 35!
    const deltas = [10, -4, 7, -3, 5];
    await Promise.all(
      deltas.map((delta, i) =>
        inventoryAdmin.adjustStock(adminSession, {
          variantId: variant.id,
          quantityDelta: delta,
          reason: `Concurrent batch #${i + 1}`,
        }),
      ),
    );

    const updated = await prisma.productVariant.findUniqueOrThrow({
      where: { id: variant.id },
    });
    expect(updated.stockOnHand).toBe(35);

    const ledger = await inventoryAdmin.listMovements({ variantId: variant.id, limit: 20 });
    // 1 OPENING_STOCK + 5 concurrent adjustments = 6 ledger entries
    expect(ledger.total).toBe(6);
  });

  it("propagates coupon disablement to active carts, revokes customer sessions on suspend, and audits mutations", async () => {
    // Setup a published product + cart with an active coupon
    const cat = await catalogueAdmin.createCategory(adminSession, {
      name: "Promo Cat",
      nameHi: null,
      slug: "promo-cat",
      parentId: null,
      description: null,
      imageUrl: null,
      isActive: true,
      sortOrder: 1,
      metaTitle: null,
      metaDescription: null,
    });
    const prod = await catalogueAdmin.createProduct(adminSession, {
      categoryId: cat.id,
      title: "Coupon Test Formulation",
      titleHi: null,
      slug: "coupon-test-formulation",
      shortDescription: null,
      description: "Test formulation for live coupon cart re-evaluation.",
      descriptionHi: null,
      ingredients: null,
      benefits: null,
      directionsForUse: null,
      precautions: null,
      licenceInfo: null,
      manufacturerDetails: null,
      disclaimer: "Standard Ayurvedic disclaimer.",
      hsnCode: null,
      gstRateBps: 0,
      badges: [],
      isFeatured: false,
      isSyntheticDemo: false,
      status: "DRAFT",
      complianceReviewed: true,
      internalComplianceNotes: null,
      metaTitle: null,
      metaDescription: null,
    });
    await catalogueAdmin.addProductImage(adminSession, prod.id, {
      url: "/images/sasa-product-placeholder.webp",
      altText: "Formulation image",
      isPrimary: true,
      sortOrder: 0,
    });
    const prodWithCouponVariant = await catalogueAdmin.createVariant(adminSession, prod.id, {
      sku: "SASA-CPN-01",
      packLabel: "100g",
      packLabelHi: null,
      isCombo: false,
      mrpPaise: 100000,
      pricePaise: 100000,
      stockOnHand: 10,
      lowStockThreshold: 2,
      weightGrams: 100,
      isActive: true,
      sortOrder: 0,
    });
    const variant = prodWithCouponVariant.variants[0]!;
    await catalogueAdmin.updateProduct(adminSession, prod.id, {
      categoryId: cat.id,
      title: prod.title,
      titleHi: null,
      slug: prod.slug,
      shortDescription: null,
      description: prod.description,
      descriptionHi: null,
      ingredients: null,
      benefits: null,
      directionsForUse: null,
      precautions: null,
      licenceInfo: null,
      manufacturerDetails: null,
      disclaimer: "Standard Ayurvedic disclaimer.",
      hsnCode: null,
      gstRateBps: 0,
      badges: [],
      isFeatured: false,
      isSyntheticDemo: false,
      status: "PUBLISHED",
      complianceReviewed: true,
      internalComplianceNotes: null,
      metaTitle: null,
      metaDescription: null,
    });

    const coupon = await couponsAdmin.createCoupon(adminSession, {
      code: "LIVE10",
      description: "10% off",
      discountType: "PERCENTAGE",
      discountValue: 1000,
      maxDiscountPaise: null,
      minOrderPaise: 50000,
      maxUses: 50,
      maxUsesPerUser: 1,
      startsAt: null,
      expiresAt: null,
      isActive: true,
    });

    const cartActor = { type: "user" as const, userId: customerId };
    await cartService.addItem(cartActor, { variantId: variant.id, quantity: 1 });
    const withCoupon = await cartService.applyOrRemoveCoupon(cartActor, "LIVE10");
    expect(withCoupon.totals.couponDiscountPaise).toBe(10000);

    // Disable coupon -> active cart immediately drops discount on next evaluation!
    await couponsAdmin.updateCoupon(adminSession, coupon.id, {
      code: "LIVE10",
      description: "10% off",
      discountType: "PERCENTAGE",
      discountValue: 1000,
      maxDiscountPaise: null,
      minOrderPaise: 50000,
      maxUses: 50,
      maxUsesPerUser: 1,
      startsAt: null,
      expiresAt: null,
      isActive: false,
    });
    const afterDisable = await cartService.getCart(cartActor);
    expect(afterDisable.totals.couponDiscountPaise).toBe(0);

    // Customer management: list omits passwordHash, suspending revokes sessions immediately
    const custList = await customersAdmin.listCustomers();
    expect(JSON.stringify(custList)).not.toContain("passwordHash");

    const suspendResult = await customersAdmin.updateCustomerStatus(adminSession, customerId, {
      status: "SUSPENDED",
      reason: "Policy verification",
    });
    expect(suspendResult.revokedSessionCount).toBeGreaterThanOrEqual(1);

    const rawCustToken = customerCookieHeader.replace("sasa_session=", "");
    expect(await sessionService.validateSessionToken(rawCustToken)).toBeNull();
    await expect(
      sessionService.loginWithPassword({
        email: "customer-int@sasa-test.local",
        password: "CustomerTestPass#2026!",
      }),
    ).rejects.toBeInstanceOf(AuthError);

    // Reactivate customer restores login
    await customersAdmin.updateCustomerStatus(adminSession, customerId, {
      status: "ACTIVE",
      reason: "Verified",
    });
    const relogin = await sessionService.loginWithPassword({
      email: "customer-int@sasa-test.local",
      password: "CustomerTestPass#2026!",
    });
    expect(relogin.user.status).toBe("ACTIVE");

    // Cannot suspend ADMIN via customer service
    await expect(
      customersAdmin.updateCustomerStatus(adminSession, adminSession.user.id, {
        status: "SUSPENDED",
        reason: "Attempted hijack",
      }),
    ).rejects.toBeInstanceOf(DomainError);

    // CMS visibility & testimonial governance + enquiry + settings + dashboard + audit logs
    const draftPage = await contentAdmin.createPage(adminSession, {
      slug: "ayurveda-heritage",
      title: "Our Heritage",
      titleHi: null,
      subtitle: null,
      subtitleHi: null,
      bodyMarkdown: "## Authentic Roots\n\nPrepared in Kareli.",
      bodyMarkdownHi: null,
      isPolicy: false,
      status: "DRAFT",
      metaTitle: null,
      metaDescription: null,
    });
    expect(await publicCms.getPublishedPageBySlug("ayurveda-heritage")).toBeNull();

    await contentAdmin.updatePage(adminSession, draftPage.id, {
      slug: "ayurveda-heritage",
      title: "Our Heritage",
      titleHi: null,
      subtitle: null,
      subtitleHi: null,
      bodyMarkdown: "## Authentic Roots\n\nPrepared in Kareli.",
      bodyMarkdownHi: null,
      isPolicy: false,
      status: "PUBLISHED",
      metaTitle: null,
      metaDescription: null,
    });
    expect(await publicCms.getPublishedPageBySlug("ayurveda-heritage")).not.toBeNull();

    // Unverified testimonial blocked from publishing
    await expect(
      contentAdmin.createTestimonial(adminSession, {
        customerName: "Unverified Person",
        city: "Indore",
        rating: 5,
        quote: "Sample quote awaiting verification.",
        quoteHi: null,
        consentRecorded: false,
        isVerifiedClientApproved: false,
        status: "PUBLISHED",
        sortOrder: 0,
      }),
    ).rejects.toMatchObject({ statusCode: 422, code: "TESTIMONIAL_VERIFICATION_REQUIRED" });

    // Enquiry inbox filter + update
    const enq = await prisma.enquiry.create({
      data: {
        enquiryType: "DEALERSHIP",
        fullName: "Rajesh Traders",
        email: "rajesh@example.test",
        phone: "9876500011",
        city: "Jabalpur",
        state: "Madhya Pradesh",
        message: "Interested in district dealership.",
        status: "NEW",
      },
    });
    const updatedEnq = await enquiriesAdmin.updateEnquiry(adminSession, enq.id, {
      status: "RESPONDED",
      adminNotes: "Shared dealership brochure via phone call.",
    });
    expect(updatedEnq.status).toBe("RESPONDED");

    // Store Settings update
    const updatedSettings = await settingsService.updateStoreSettings(adminSession, {
      storeName: "SASA Ayurveda",
      legalEntityName: "SASA Ayurveda Kareli",
      contactPhone: "+91 9685662123",
      whatsappNumber: "919685662123",
      contactEmail: "sasaayurved@gmail.com",
      contactAddress: "Main Road NH 44, Kareli, Dist. Narsinghpur, M.P. 487221",
      businessHours: "Mon-Sat 10:00 AM - 6:30 PM IST",
      instagramUrl: "https://www.instagram.com/sasaayurvedic/",
      facebookUrl: null,
      displayTimezone: "Asia/Kolkata",
      defaultLowStockThreshold: 7,
    });
    expect(updatedSettings.defaultLowStockThreshold).toBe(7);

    // Dashboard metrics reflect real DB counts
    const metrics = await dashboardAdmin.getDashboardMetrics();
    expect(metrics.products.published).toBe(1);
    expect(metrics.enquiries.total).toBe(1);
    expect(metrics.inventory.defaultLowStockThreshold).toBe(7);

    // Audit trail contains recorded actions with zero leaked secrets
    const logs = await auditService.listAuditLogs({ limit: 50 });
    expect(logs.total).toBeGreaterThanOrEqual(8);
    expect(logs.items.some((l) => l.action === "STORE_SETTINGS_UPDATED")).toBe(true);
    expect(logs.items.some((l) => l.action === "CUSTOMER_SUSPENDED")).toBe(true);
    expect(logs.items.some((l) => l.action === "ENQUIRY_UPDATED")).toBe(true);
  });
});
