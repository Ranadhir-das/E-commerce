import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { assertDedicatedTestDatabaseUrl } from "@/config/env";
import { PrismaAuthRepository } from "@/server/repositories/auth.repository";
import { VersionedBcryptPasswordHasher } from "@/server/auth/password-hasher";
import { SlidingWindowRateLimiter } from "@/server/auth/rate-limiter";
import { AuthError, SessionService } from "@/server/auth/session-service";
import { hashOpaqueToken } from "@/server/auth/tokens";
import { AccountService } from "@/server/services/account.service";
import { AddressService } from "@/server/services/address.service";
import { CartService } from "@/server/services/cart.service";
import { CmsService } from "@/server/services/cms.service";
import { DomainError } from "@/server/services/domain-errors";
import {
  EmailService,
  InMemoryEmailTransport,
} from "@/server/services/email.service";
import { EnquiryService } from "@/server/services/enquiry.service";
import { PasswordRecoveryService } from "@/server/services/password-recovery.service";
import { seedDevCatalogue } from "@/server/db/seed-fixtures";
import { seedDevContent } from "@/server/db/seed-content-fixtures";

describe("Gate D Real PostgreSQL Integration & Concurrency Suite (sasa_ayurveda_test)", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  let hasher: VersionedBcryptPasswordHasher;
  let mailTransport: InMemoryEmailTransport;
  let emailService: EmailService;

  let sessionService: SessionService;
  let recoveryService: PasswordRecoveryService;
  let accountService: AccountService;
  let addressService: AddressService;
  let cartService: CartService;
  let cmsService: CmsService;
  let enquiryService: EnquiryService;

  beforeAll(async () => {
    const testDbUrl = process.env.TEST_DATABASE_URL;
    assertDedicatedTestDatabaseUrl(testDbUrl);

    pool = new Pool({ connectionString: testDbUrl, max: 6 });
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

    // Lower bcrypt rounds strictly inside automated integration tests for fast concurrency checks
    hasher = new VersionedBcryptPasswordHasher(4);
    mailTransport = new InMemoryEmailTransport();
    emailService = new EmailService(mailTransport);

    cartService = new CartService(prisma);
    cmsService = new CmsService(prisma);
    addressService = new AddressService(prisma);
    accountService = new AccountService({ prisma, hasher, sessionTtlDays: 7 });
  });

  beforeEach(async () => {
    assertDedicatedTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    mailTransport.clear();

    // Fresh rate limiters per test
    sessionService = new SessionService({
      repo: new PrismaAuthRepository(prisma),
      hasher,
      rateLimiter: new SlidingWindowRateLimiter({ maxRequests: 10, windowMs: 60_000 }),
      sessionTtlDays: 7,
    });
    recoveryService = new PasswordRecoveryService({
      prisma,
      emailService,
      hasher,
      forgotRateLimiter: new SlidingWindowRateLimiter({ maxRequests: 5, windowMs: 60_000 }),
      resetRateLimiter: new SlidingWindowRateLimiter({ maxRequests: 10, windowMs: 60_000 }),
      appUrl: "http://127.0.0.1:3000",
      resetTtlMinutes: 30,
    });
    enquiryService = new EnquiryService({
      prisma,
      emailService,
      rateLimiter: new SlidingWindowRateLimiter({ maxRequests: 5, windowMs: 60_000 }),
    });

    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE enquiries, banners, testimonials, faqs, blog_posts, cms_pages, addresses, wishlists, cart_items, carts, coupons, product_variants, product_images, products, categories, audit_logs, password_reset_tokens, sessions, users RESTART IDENTITY CASCADE`,
    );

    await seedDevCatalogue(prisma);
    await seedDevContent(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it("handles customer registration, duplicate email concurrency, and registration-triggered anonymous cart merge", async () => {
    const pilVariant = await prisma.productVariant.findUniqueOrThrow({
      where: { sku: "SASA-PP-STD-01" },
    });

    // Anonymous guest adds 2 units before registering
    const anonAdd = await cartService.addItem(
      { type: "anonymous", rawToken: null },
      { variantId: pilVariant.id, quantity: 2 },
    );
    expect(anonAdd.newAnonymousToken).toBeTruthy();

    // Concurrent duplicate registration for the same email: strictly 1 succeeds, 1 gets 409
    const regAttempts = await Promise.allSettled([
      sessionService.registerCustomerWithSession({
        name: "Ananya Verma",
        email: "ANANYA@example.net",
        mobile: "+919876543210",
        password: "Password123",
      }),
      sessionService.registerCustomerWithSession({
        name: "Ananya Duplicate",
        email: "ananya@example.net",
        mobile: "+919876543211",
        password: "Password123",
      }),
    ]);

    const fulfilled = regAttempts.filter((r) => r.status === "fulfilled");
    const rejected = regAttempts.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(AuthError);
    expect(((rejected[0] as PromiseRejectedResult).reason as AuthError).code).toBe(
      "EMAIL_ALREADY_EXISTS",
    );

    const created = (fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<SessionService["registerCustomerWithSession"]>>>).value;
    expect(created.user.role).toBe("CUSTOMER");
    expect(created.user.email).toBe("ananya@example.net");

    // Merge guest cart into newly registered customer cart
    const merged = await cartService.mergeAnonymousCartIntoUserCart(
      created.user.id,
      anonAdd.newAnonymousToken!,
    );
    expect(merged.mergeSummary.merged).toBe(true);
    expect(merged.cart.itemCount).toBe(2);

    // Anonymous cart is gone after merge
    const remainingAnon = await cartService.getCart({
      type: "anonymous",
      rawToken: anonAdd.newAnonymousToken!,
    });
    expect(remainingAnon.items).toHaveLength(0);
  });

  it("enforces password recovery security: uniform responses, hashed-only tokens, single-use concurrency, and full session revocation", async () => {
    const user = await sessionService.registerCustomer({
      name: "Rohan Joshi",
      email: "rohan@example.net",
      mobile: "+919826012345",
      password: "OldPassword123",
    });

    // Create two active sessions across two devices
    const sessionA = await sessionService.loginWithPassword({
      email: "rohan@example.net",
      password: "OldPassword123",
    });
    const sessionB = await sessionService.loginWithPassword({
      email: "rohan@example.net",
      password: "OldPassword123",
    });

    // 1. Uniform response for non-existent and existing accounts
    const unknownRes = await recoveryService.requestPasswordReset(
      { email: "nobody@example.net" },
      { ipAddress: "127.0.0.1" },
    );
    const knownRes = await recoveryService.requestPasswordReset(
      { email: "rohan@example.net" },
      { ipAddress: "127.0.0.1" },
    );
    expect(unknownRes).toEqual(knownRes);
    expect(mailTransport.outbox).toHaveLength(1);

    const firstEmail = mailTransport.outbox[0]!;
    const firstMatch = /\/reset-password\?token=([A-Za-z0-9_-]+)/.exec(firstEmail.text);
    expect(firstMatch?.[1]).toBeTruthy();
    const firstRawToken = firstMatch![1]!;
    expect(firstEmail.text).toContain("http://127.0.0.1:3000/reset-password?token=");

    // Confirm ONLY the SHA-256 hash is stored in DB, never plaintext token
    const dbToken = await prisma.passwordResetToken.findFirstOrThrow({
      where: { userId: user.id, usedAt: null },
    });
    expect(dbToken.tokenHash).toBe(hashOpaqueToken(firstRawToken));
    expect(dbToken.tokenHash).not.toBe(firstRawToken);

    // 2. Issuing a second reset token invalidates the first one
    await recoveryService.requestPasswordReset(
      { email: "rohan@example.net" },
      { ipAddress: "127.0.0.1" },
    );
    expect(mailTransport.outbox).toHaveLength(2);
    const secondMatch = /\/reset-password\?token=([A-Za-z0-9_-]+)/.exec(
      mailTransport.outbox[1]!.text,
    );
    const secondRawToken = secondMatch![1]!;

    await expect(
      recoveryService.resetPasswordWithToken({
        token: firstRawToken,
        newPassword: "NewPassword456",
      }),
    ).rejects.toThrow(/invalid, expired, or has already been used/i);

    // 3. Expired token is rejected
    const expiredRaw = "expired_test_token_value_32_characters_long";
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashOpaqueToken(expiredRaw),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    await expect(
      recoveryService.resetPasswordWithToken({
        token: expiredRaw,
        newPassword: "NewPassword456",
      }),
    ).rejects.toThrow(/invalid, expired, or has already been used/i);

    // 4. Concurrent double-submit of the valid token: strictly 1 succeeds, 1 fails
    const concurrentResets = await Promise.allSettled([
      recoveryService.resetPasswordWithToken({
        token: secondRawToken,
        newPassword: "NewPassword456",
      }),
      recoveryService.resetPasswordWithToken({
        token: secondRawToken,
        newPassword: "OtherPassword789",
      }),
    ]);

    const resetSuccesses = concurrentResets.filter((r) => r.status === "fulfilled");
    const resetFailures = concurrentResets.filter((r) => r.status === "rejected");
    expect(resetSuccesses).toHaveLength(1);
    expect(resetFailures).toHaveLength(1);

    // 5. Both prior active sessions are revoked
    expect(await sessionService.validateSessionToken(sessionA.rawToken)).toBeNull();
    expect(await sessionService.validateSessionToken(sessionB.rawToken)).toBeNull();

    // 6. Rate limiting blocks excessive forgot-password calls
    const limitedRecovery = new PasswordRecoveryService({
      prisma,
      emailService,
      hasher,
      forgotRateLimiter: new SlidingWindowRateLimiter({ maxRequests: 2, windowMs: 60_000 }),
      appUrl: "http://127.0.0.1:3000",
    });
    await limitedRecovery.requestPasswordReset({ email: "a@example.net" }, { ipAddress: "10.0.0.5" });
    await limitedRecovery.requestPasswordReset({ email: "b@example.net" }, { ipAddress: "10.0.0.5" });
    await expect(
      limitedRecovery.requestPasswordReset({ email: "c@example.net" }, { ipAddress: "10.0.0.5" }),
    ).rejects.toMatchObject({ statusCode: 429, code: "RATE_LIMITED" });
  });

  it("enforces account profile edits, password change rotation, session revocation, and concurrent change serialization", async () => {
    await sessionService.registerCustomer({
      name: "Kavita Nair",
      email: "kavita@example.net",
      mobile: "+919811122233",
      password: "InitialPass123",
    });

    const primaryLogin = await sessionService.loginWithPassword({
      email: "kavita@example.net",
      password: "InitialPass123",
    });
    const otherDeviceLogin = await sessionService.loginWithPassword({
      email: "kavita@example.net",
      password: "InitialPass123",
    });

    // Update profile
    const updatedProfile = await accountService.updateProfile(primaryLogin.user.id, {
      name: "Kavita Nair-Desai",
      mobile: "+919811199988",
    });
    expect(updatedProfile.name).toBe("Kavita Nair-Desai");
    expect(updatedProfile.mobile).toBe("+919811199988");
    expect(updatedProfile.email).toBe("kavita@example.net");

    // Wrong current password rejected
    const activeAuth = (await sessionService.validateSessionToken(primaryLogin.rawToken))!;
    await expect(
      accountService.changePassword(activeAuth, {
        currentPassword: "WrongPassword1",
        newPassword: "RotatedPass456",
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: "CURRENT_PASSWORD_INCORRECT" });

    // Concurrent password change with same old password: strictly 1 succeeds, 1 fails
    const pwRace = await Promise.allSettled([
      accountService.changePassword(activeAuth, {
        currentPassword: "InitialPass123",
        newPassword: "RotatedPass456",
      }),
      accountService.changePassword(activeAuth, {
        currentPassword: "InitialPass123",
        newPassword: "SecondRacePass789",
      }),
    ]);

    const pwSucceeded = pwRace.filter((r) => r.status === "fulfilled");
    const pwFailed = pwRace.filter((r) => r.status === "rejected");
    expect(pwSucceeded).toHaveLength(1);
    expect(pwFailed).toHaveLength(1);

    const rotated = (
      pwSucceeded[0] as PromiseFulfilledResult<
        Awaited<ReturnType<AccountService["changePassword"]>>
      >
    ).value;

    // Old primary session & other device session are both revoked; new rotated session works!
    expect(await sessionService.validateSessionToken(primaryLogin.rawToken)).toBeNull();
    expect(await sessionService.validateSessionToken(otherDeviceLogin.rawToken)).toBeNull();
    expect(await sessionService.validateSessionToken(rotated.rawToken)).not.toBeNull();
  });

  it("enforces address CRUD, strict cross-account ownership isolation, and concurrent default-address consistency", async () => {
    const customerA = await sessionService.registerCustomer({
      name: "Customer A",
      email: "customera@example.net",
      mobile: "+919800000001",
      password: "Password123",
    });
    const customerB = await sessionService.registerCustomer({
      name: "Customer B",
      email: "customerb@example.net",
      mobile: "+919800000002",
      password: "Password123",
    });

    const addr1 = await addressService.createAddress(customerA.id, {
      label: "Home",
      recipientName: "Customer A",
      phone: "+919800000001",
      line1: "12 Main Road",
      line2: null,
      landmark: "Near Bus Stand",
      city: "Kareli",
      state: "Madhya Pradesh",
      postalCode: "487221",
      country: "IN",
      isDefault: false,
    });
    expect(addr1.isDefault).toBe(true); // First address automatically becomes default

    const addr2 = await addressService.createAddress(customerA.id, {
      label: "Office",
      recipientName: "Customer A",
      phone: "+919800000001",
      line1: "45 Civil Lines",
      line2: "Floor 2",
      landmark: null,
      city: "Jabalpur",
      state: "Madhya Pradesh",
      postalCode: "482001",
      country: "IN",
      isDefault: false,
    });
    const addr3 = await addressService.createAddress(customerA.id, {
      label: "Family",
      recipientName: "Customer A",
      phone: "+919800000001",
      line1: "78 Arera Colony",
      line2: null,
      landmark: null,
      city: "Bhopal",
      state: "Madhya Pradesh",
      postalCode: "462016",
      country: "IN",
      isDefault: false,
    });

    // Strict cross-account ownership isolation
    await expect(addressService.getAddress(customerB.id, addr1.id)).rejects.toMatchObject({
      statusCode: 403,
      code: "FORBIDDEN",
    });
    await expect(
      addressService.setDefaultAddress(customerB.id, addr2.id),
    ).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
    await expect(addressService.deleteAddress(customerB.id, addr1.id)).rejects.toMatchObject({
      statusCode: 403,
      code: "FORBIDDEN",
    });

    // Concurrent default-address switches serialize cleanly and leave STRICTLY 1 default
    await Promise.all([
      addressService.setDefaultAddress(customerA.id, addr2.id),
      addressService.setDefaultAddress(customerA.id, addr3.id),
      addressService.setDefaultAddress(customerA.id, addr1.id),
    ]);

    const afterRace = await addressService.listAddresses(customerA.id);
    const defaultRows = afterRace.filter((a) => a.isDefault);
    expect(defaultRows).toHaveLength(1);

    // Deleting the active default automatically promotes another saved address
    const delResult = await addressService.deleteAddress(
      customerA.id,
      defaultRows[0]!.id,
    );
    expect(delResult.promotedDefaultId).toBeTruthy();

    const remaining = await addressService.listAddresses(customerA.id);
    expect(remaining).toHaveLength(2);
    expect(remaining.filter((a) => a.isDefault)).toHaveLength(1);
  });

  it("verifies Gate C cart concurrency hardening: concurrent user/anon addItem and simultaneous merge idempotency", async () => {
    const customer = await sessionService.registerCustomer({
      name: "Concurrency Tester",
      email: "conc@example.net",
      mobile: "+919800000099",
      password: "Password123",
    });

    const pilVariant = await prisma.productVariant.findUniqueOrThrow({
      where: { sku: "SASA-PP-STD-01" },
    });
    const triphalaVariant = await prisma.productVariant.findUniqueOrThrow({
      where: { sku: "DEMO-TRIP-100G" },
    });

    // 1. Concurrent authenticated addItem calls: strictly 1 user cart, exact summed quantity (4)
    await Promise.all([
      cartService.addItem({ type: "user", userId: customer.id }, { variantId: pilVariant.id, quantity: 1 }),
      cartService.addItem({ type: "user", userId: customer.id }, { variantId: pilVariant.id, quantity: 1 }),
      cartService.addItem({ type: "user", userId: customer.id }, { variantId: pilVariant.id, quantity: 1 }),
      cartService.addItem({ type: "user", userId: customer.id }, { variantId: pilVariant.id, quantity: 1 }),
    ]);

    const userCartCount = await prisma.cart.count({ where: { userId: customer.id } });
    expect(userCartCount).toBe(1);
    const userCartAfterAdds = await cartService.getCart({
      type: "user",
      userId: customer.id,
    });
    expect(userCartAfterAdds.itemCount).toBe(4);

    // 2. Concurrent anonymous addItem calls on the same anonymous cart token
    const firstAnon = await cartService.addItem(
      { type: "anonymous", rawToken: null },
      { variantId: triphalaVariant.id, quantity: 1 },
    );
    const anonToken = firstAnon.newAnonymousToken!;

    await Promise.all([
      cartService.addItem({ type: "anonymous", rawToken: anonToken }, { variantId: triphalaVariant.id, quantity: 1 }),
      cartService.addItem({ type: "anonymous", rawToken: anonToken }, { variantId: triphalaVariant.id, quantity: 1 }),
    ]);
    const anonSummary = await cartService.getCart({ type: "anonymous", rawToken: anonToken });
    expect(anonSummary.itemCount).toBe(3);

    // Apply valid WELCOME10 coupon to anonymous cart before concurrent merge
    await cartService.applyOrRemoveCoupon(
      { type: "anonymous", rawToken: anonToken },
      "WELCOME10",
    );

    // 3. Simultaneous triple merge race: anonymous cart merges STRICTLY ONCE (4 + 3 = 7 total!)
    const mergeResults = await Promise.all([
      cartService.mergeAnonymousCartIntoUserCart(customer.id, anonToken),
      cartService.mergeAnonymousCartIntoUserCart(customer.id, anonToken),
      cartService.mergeAnonymousCartIntoUserCart(customer.id, anonToken),
    ]);

    const mergedWinners = mergeResults.filter((m) => m.mergeSummary.merged);
    expect(mergedWinners).toHaveLength(1);
    expect(mergedWinners[0]!.mergeSummary.couponCarriedOver).toBe("WELCOME10");

    const finalUserCart = await cartService.getCart({
      type: "user",
      userId: customer.id,
    });
    expect(finalUserCart.itemCount).toBe(7);
    expect(finalUserCart.appliedCoupon?.code).toBe("WELCOME10");
  });

  it("strictly enforces published-only visibility across CMS pages, policies, blog posts, FAQs, banners, and testimonials", async () => {
    // Published CMS pages accessible
    const about = await cmsService.getPublishedPageBySlug("about");
    expect(about?.title).toBe("About SASA Ayurveda");

    const howItWorks = await cmsService.getPublishedPageBySlug("how-it-works");
    expect(howItWorks).not.toBeNull();

    // Draft & Archived CMS pages strictly excluded
    expect(await cmsService.getPublishedPageBySlug("sample-unpublished-cms-draft")).toBeNull();
    expect(await cmsService.getPublishedPageBySlug("sample-archived-cms-page")).toBeNull();

    // Draft policy pages NEVER expose draft text on public endpoints
    expect(await cmsService.getPublishedPageBySlug("privacy-policy")).toBeNull();
    const policyRes = await cmsService.getPolicyPageResolution("privacy-policy");
    expect(policyRes).toEqual({ state: "pending_publication", slug: "privacy-policy" });

    // Published blog listing & pagination excludes draft & archived posts
    const blogPage1 = await cmsService.listPublishedBlogPosts({ page: 1, limit: 2 });
    expect(blogPage1.total).toBe(4);
    expect(blogPage1.totalPages).toBe(2);
    expect(blogPage1.items).toHaveLength(2);
    expect(blogPage1.items.every((p) => !p.slug.includes("draft") && !p.slug.includes("archived"))).toBe(true);

    expect(await cmsService.getPublishedBlogPostBySlug("sample-draft-wellness-article")).toBeNull();
    expect(await cmsService.getPublishedBlogPostBySlug("sample-archived-wellness-article")).toBeNull();

    // Published FAQs exclude draft FAQ
    const faqs = await cmsService.listPublishedFaqs();
    expect(faqs.length).toBeGreaterThanOrEqual(6);
    expect(faqs.some((f) => f.question.includes("Unpublished Draft"))).toBe(false);

    // Unverified testimonials NEVER render publicly even if marked PUBLISHED without approval+consent
    await prisma.testimonial.create({
      data: {
        customerName: "Unapproved Published Attempt",
        quote: "Should remain hidden without client approval and consent.",
        rating: 5,
        status: "PUBLISHED",
        isVerifiedClientApproved: false,
        consentRecorded: false,
      },
    });
    expect(await cmsService.listVerifiedTestimonials()).toEqual([]);

    // Active banners exclude DRAFT banners
    const banners = await cmsService.listActiveBanners();
    expect(banners.some((b) => b.title.includes("Unpublished Draft"))).toBe(false);
    expect(banners.some((b) => b.placement === "HERO")).toBe(true);
  });

  it("persists all 4 enquiry types, drops honeypot spam silently, and enforces rate limiting", async () => {
    const types = ["GENERAL", "DEALERSHIP", "NETWORK_MARKETING", "CAREER"] as const;
    for (const type of types) {
      const res = await enquiryService.submitEnquiry(
        {
          enquiryType: type,
          fullName: `Applicant ${type}`,
          email: `${type.toLowerCase()}@example.net`,
          phone: "+919876543210",
          city: "Kareli",
          state: "Madhya Pradesh",
          companyOrExperience: "Relevant experience summary",
          subject: `${type} Enquiry`,
          message: `Detailed enquiry message for ${type} verification test.`,
          consentAccepted: true,
          website: "",
        },
        { ipAddress: `10.1.0.${types.indexOf(type) + 1}` },
      );
      expect(res.referenceId).toMatch(/^SASA-/);
      expect(res.enquiryType).toBe(type);
    }

    expect(await prisma.enquiry.count()).toBe(4);
    expect(mailTransport.outbox).toHaveLength(4);

    // Honeypot submission silently succeeds WITHOUT creating DB record or sending email
    const spamRes = await enquiryService.submitEnquiry(
      {
        enquiryType: "GENERAL",
        fullName: "Spam Bot",
        email: "bot@example.net",
        phone: "+919876543210",
        city: null,
        state: null,
        companyOrExperience: null,
        subject: "Buy links",
        message: "Automated spam submission caught by honeypot field.",
        consentAccepted: true,
        website: "https://spam-trap.invalid",
      },
      { ipAddress: "10.1.0.99" },
    );
    expect(spamRes.referenceId).toBeTruthy();
    expect(await prisma.enquiry.count()).toBe(4);
    expect(mailTransport.outbox).toHaveLength(4);

    // Rate limiting blocks repeated submissions from same IP
    const strictEnquiry = new EnquiryService({
      prisma,
      emailService,
      rateLimiter: new SlidingWindowRateLimiter({ maxRequests: 1, windowMs: 60_000 }),
    });
    await strictEnquiry.submitEnquiry(
      {
        enquiryType: "GENERAL",
        fullName: "First User",
        email: "first@example.net",
        phone: "+919876543210",
        city: null,
        state: null,
        companyOrExperience: null,
        subject: null,
        message: "First enquiry within rate limit threshold.",
        consentAccepted: true,
        website: "",
      },
      { ipAddress: "10.9.9.9" },
    );
    await expect(
      strictEnquiry.submitEnquiry(
        {
          enquiryType: "GENERAL",
          fullName: "Second User",
          email: "second@example.net",
          phone: "+919876543210",
          city: null,
          state: null,
          companyOrExperience: null,
          subject: null,
          message: "Second enquiry should be blocked by rate limiter.",
          consentAccepted: true,
          website: "",
        },
        { ipAddress: "10.9.9.9" },
      ),
    ).rejects.toMatchObject({ statusCode: 429, code: "RATE_LIMITED" });

    // Confirm DomainError is cleanly constructible and unaffected
    expect(new DomainError(403, "FORBIDDEN", "Denied").statusCode).toBe(403);
  });
});
