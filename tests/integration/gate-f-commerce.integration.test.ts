import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { assertDedicatedTestDatabaseUrl } from "@/config/env";
import { LocalSandboxMockPaymentProvider } from "@/server/payments/razorpay-provider";
import { AdminReportsService } from "@/server/services/admin-reports.service";
import { CartService } from "@/server/services/cart.service";
import { CheckoutService } from "@/server/services/checkout.service";
import { DomainError } from "@/server/services/domain-errors";
import {
  EmailService,
  InMemoryEmailTransport,
  type EmailTransport,
} from "@/server/services/email.service";
import { InvoiceService } from "@/server/services/invoice.service";
import { OrderFulfilmentService } from "@/server/services/order-fulfilment.service";
import { OrderNotificationService } from "@/server/services/order-notification.service";
import { PaymentService } from "@/server/services/payment.service";
import { ReservationExpiryService } from "@/server/services/reservation-expiry.service";
import { ReviewService } from "@/server/services/review.service";
import type { AuthenticatedSession } from "@/types/auth";

describe("Gate F — Real PostgreSQL Commerce, Concurrency, Payments, Webhooks, Invoices & Reports Integration Suite", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  let cartService: CartService;
  let mailTransport: InMemoryEmailTransport;
  let notifications: OrderNotificationService;
  let checkoutService: CheckoutService;
  let sandboxProvider: LocalSandboxMockPaymentProvider;
  let paymentService: PaymentService;
  let fulfilmentService: OrderFulfilmentService;
  let expiryService: ReservationExpiryService;
  let invoiceService: InvoiceService;
  let reviewService: ReviewService;
  let reportsService: AdminReportsService;

  let adminSession: AuthenticatedSession;
  let categoryId: string;
  let productId: string;
  let variantId: string;

  async function cleanTestDb() {
    assertDedicatedTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    await prisma.notificationEvent.deleteMany();
    await prisma.review.deleteMany();
    await prisma.orderRequest.deleteMany();
    await prisma.couponRedemption.deleteMany();
    await prisma.orderStatusHistory.deleteMany();
    await prisma.stockReservation.deleteMany();
    await prisma.invoice.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.paymentEvent.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.inventoryMovement.deleteMany();
    await prisma.cartItem.deleteMany();
    await prisma.cart.deleteMany();
    await prisma.wishlist.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.productImage.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    await prisma.address.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
    await prisma.storeSetting.deleteMany();
  }

  async function createCustomerWithAddress(
    suffix: string,
    opts?: { name?: string; state?: string; postalCode?: string },
  ) {
    const user = await prisma.user.create({
      data: {
        name: opts?.name ?? `Customer ${suffix}`,
        email: `cust-${suffix}@sasa-test.local`,
        mobile: "9876543210",
        passwordHash: "$2a$12$placeholderhashfortests0000000000000000000000000000000",
        role: "CUSTOMER",
        status: "ACTIVE",
      },
    });
    const address = await prisma.address.create({
      data: {
        userId: user.id,
        recipientName: user.name,
        phone: "9876543210",
        line1: "42 Botanical Lane",
        city: "Bhopal",
        state: opts?.state ?? "Madhya Pradesh",
        postalCode: opts?.postalCode ?? "462001",
        country: "IN",
        isDefault: true,
      },
    });
    return { user, address };
  }

  beforeAll(async () => {
    const testDbUrl = assertDedicatedTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    pool = new Pool({ connectionString: testDbUrl.toString(), max: 12 });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    mailTransport = new InMemoryEmailTransport();
    const emailService = new EmailService(mailTransport);
    notifications = new OrderNotificationService({ prisma, emailService });
    cartService = new CartService(prisma);
    checkoutService = new CheckoutService({ prisma, notifications });
    sandboxProvider = new LocalSandboxMockPaymentProvider({ nodeEnv: "test" });
    paymentService = new PaymentService({
      prisma,
      provider: sandboxProvider,
      notifications,
    });
    fulfilmentService = new OrderFulfilmentService({ prisma, notifications });
    expiryService = new ReservationExpiryService(prisma);
    invoiceService = new InvoiceService(prisma);
    reviewService = new ReviewService(prisma);
    reportsService = new AdminReportsService(prisma);
  });

  beforeEach(async () => {
    await cleanTestDb();
    mailTransport.clear();

    const adminUser = await prisma.user.create({
      data: {
        name: "SASA Gate F Admin",
        email: "admin-gatef@sasa-test.local",
        mobile: "9876500000",
        passwordHash: "$2a$12$placeholderhashfortests0000000000000000000000000000000",
        role: "ADMIN",
        status: "ACTIVE",
      },
    });
    adminSession = {
      session: {
        id: "test-session",
        userId: adminUser.id,
        tokenHash: "0".repeat(64),
        ipAddress: "127.0.0.1",
        userAgent: "vitest",
        expiresAt: new Date(Date.now() + 86400_000),
        revokedAt: null,
        createdAt: new Date(),
      },
      user: {
        id: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
        mobile: adminUser.mobile,
        role: "ADMIN",
        status: "ACTIVE",
      },
    };

    await prisma.storeSetting.create({
      data: {
        id: 1,
        storeName: "SASA Ayurveda",
        legalEntityName: "Pending Client Legal Confirmation",
        sellerStateCode: "23",
        taxMode: "INCLUSIVE",
        defaultGstRateBps: 1200,
        flatShippingPaise: 5000,
        freeShippingThresholdPaise: 100000,
        codEnabled: true,
        codMinOrderPaise: 10000,
        codMaxOrderPaise: 500000,
        codFeePaise: 2000,
        cancellationWindowHours: 24,
        returnWindowDays: 7,
        commerceRulesVerified: false,
      },
    });

    const cat = await prisma.category.create({
      data: { name: "Ayurvedic Herbs", slug: "ayurvedic-herbs", isActive: true },
    });
    categoryId = cat.id;

    const prod = await prisma.product.create({
      data: {
        categoryId,
        title: "Test Ashwagandha Extract",
        slug: "test-ashwagandha-extract",
        description: "Synthetic test product for Gate F integration testing.",
        status: "PUBLISHED",
        gstRateBps: 1200,
        isSyntheticDemo: true,
      },
    });
    productId = prod.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId,
        sku: "TEST-ASHW-60",
        packLabel: "60 Capsules",
        mrpPaise: 59900,
        pricePaise: 49900,
        stockOnHand: 10,
        stockReserved: 0,
        isActive: true,
      },
    });
    variantId = variant.id;
  });

  afterAll(async () => {
    await cleanTestDb();
    await prisma.$disconnect();
    await pool.end();
  });

  it("1. Enforces authoritative pricing, rejects tampered expectedTotalPaise, and handles idempotent duplicate submission", async () => {
    const { user, address } = await createCustomerWithAddress("idemp");
    await cartService.addItem({ type: "user", userId: user.id }, { variantId, quantity: 1 });

    const quote = await checkoutService.getCheckoutQuote(user.id, {
      addressId: address.id,
      paymentMethod: "COD",
    });
    // ₹499 + ₹50 shipping + ₹20 COD fee = ₹569 (56900 paise)
    expect(quote.totals.totalPaise).toBe(56900);

    // Tampered expectedTotalPaise rejected with 409 PRICE_OR_STOCK_CHANGED
    await expect(
      checkoutService.createOrder(
        user.id,
        { addressId: address.id, paymentMethod: "COD", expectedTotalPaise: 100 },
        "idemp-key-tamper-001",
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: "PRICE_OR_STOCK_CHANGED" });

    // Valid creation + exact duplicate submission returns same order idempotently
    const first = await checkoutService.createOrder(
      user.id,
      { addressId: address.id, paymentMethod: "COD", expectedTotalPaise: 56900 },
      "idemp-key-duplicate-001",
    );
    expect(first.idempotentReplay).toBe(false);
    expect(first.totalPaise).toBe(56900);

    const replay = await checkoutService.createOrder(
      user.id,
      { addressId: address.id, paymentMethod: "COD", expectedTotalPaise: 56900 },
      "idemp-key-duplicate-001",
    );
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.orderId).toBe(first.orderId);

    // Stock deducted ONLY once (10 -> 9)
    const vAfter = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    expect(vAfter.stockOnHand).toBe(9);

    // Different user attempting same idempotency key gets 409 conflict
    const other = await createCustomerWithAddress("idemp-other");
    await expect(
      checkoutService.createOrder(
        other.user.id,
        { addressId: other.address.id, paymentMethod: "COD" },
        "idemp-key-duplicate-001",
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
  });

  it("2. Prevents overselling under concurrent checkout race for the final 1 unit in PostgreSQL", async () => {
    await prisma.productVariant.update({
      where: { id: variantId },
      data: { stockOnHand: 1, stockReserved: 0 },
    });

    const buyers = await Promise.all(
      [1, 2, 3, 4, 5].map(async (n) => {
        const b = await createCustomerWithAddress(`race-${n}`);
        await cartService.addItem({ type: "user", userId: b.user.id }, { variantId, quantity: 1 });
        return b;
      }),
    );

    const results = await Promise.allSettled(
      buyers.map((b, idx) =>
        checkoutService.createOrder(
          b.user.id,
          { addressId: b.address.id, paymentMethod: "RAZORPAY" },
          `race-stock-key-000${idx}`,
        ),
      ),
    );

    const succeeded = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");
    expect(succeeded).toHaveLength(1);
    expect(failed).toHaveLength(4);
    for (const f of failed) {
      expect((f as PromiseRejectedResult).reason).toBeInstanceOf(DomainError);
      expect(((f as PromiseRejectedResult).reason as DomainError).code).toBe(
        "INSUFFICIENT_STOCK",
      );
    }

    const vAfter = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    expect(vAfter.stockOnHand).toBe(1);
    expect(vAfter.stockReserved).toBe(1);
  });

  it("3. Enforces atomic coupon usage limit under concurrent checkout race (maxUses = 1)", async () => {
    const coupon = await prisma.coupon.create({
      data: {
        code: "ONEUSE10",
        discountType: "PERCENTAGE",
        discountValue: 1000, // 10%
        minOrderPaise: 10000,
        maxUses: 1,
        maxUsesPerUser: 1,
        isActive: true,
      },
    });

    const buyers = await Promise.all(
      [1, 2, 3, 4].map(async (n) => {
        const b = await createCustomerWithAddress(`coupon-race-${n}`);
        await cartService.addItem({ type: "user", userId: b.user.id }, { variantId, quantity: 1 });
        await cartService.applyOrRemoveCoupon({ type: "user", userId: b.user.id }, "ONEUSE10");
        return b;
      }),
    );

    const results = await Promise.allSettled(
      buyers.map((b, idx) =>
        checkoutService.createOrder(
          b.user.id,
          { addressId: b.address.id, paymentMethod: "COD" },
          `coupon-race-key-000${idx}`,
        ),
      ),
    );

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(3);

    const cAfter = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    expect(cAfter.usedCount).toBe(1);
    const redemptions = await prisma.couponRedemption.count({ where: { couponId: coupon.id } });
    expect(redemptions).toBe(1);
  });

  it("4. Expires stale unpaid reservations idempotently once, restores coupon, and never cancels paid orders", async () => {
    const coupon = await prisma.coupon.create({
      data: {
        code: "EXPIRETEST",
        discountType: "FIXED",
        discountValue: 5000,
        minOrderPaise: 10000,
        maxUses: 5,
        isActive: true,
      },
    });

    const b1 = await createCustomerWithAddress("exp-unpaid");
    await cartService.addItem({ type: "user", userId: b1.user.id }, { variantId, quantity: 3 });
    await cartService.applyOrRemoveCoupon({ type: "user", userId: b1.user.id }, "EXPIRETEST");
    const unpaidOrder = await checkoutService.createOrder(
      b1.user.id,
      { addressId: b1.address.id, paymentMethod: "RAZORPAY" },
      "exp-unpaid-order-0001",
    );

    // Create a second paid online order to ensure worker NEVER cancels paid orders
    const b2 = await createCustomerWithAddress("exp-paid");
    await cartService.addItem({ type: "user", userId: b2.user.id }, { variantId, quantity: 2 });
    const paidOrder = await checkoutService.createOrder(
      b2.user.id,
      { addressId: b2.address.id, paymentMethod: "RAZORPAY" },
      "exp-paid-order-0001",
    );
    const initiatedPaid = await paymentService.initiateOnlinePayment(b2.user.id, paidOrder.orderId);
    await paymentService.verifyOnlinePayment(b2.user.id, {
      orderId: paidOrder.orderId,
      ...initiatedPaid.sandboxTestPayment!,
    });

    // Backdate unpaid order reservation to expired
    await prisma.stockReservation.updateMany({
      where: { orderId: unpaidOrder.orderId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    // Run expiry worker TWICE concurrently to assert strict idempotency
    const [r1, r2] = await Promise.all([
      expiryService.expireStaleReservations(),
      expiryService.expireStaleReservations(),
    ]);
    expect(r1.expiredOrderCount + r2.expiredOrderCount).toBe(1);
    expect(r1.releasedUnits + r2.releasedUnits).toBe(3);

    const vAfter = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    // Started 10 -> 2 committed by paidOrder -> 8 on hand, 0 reserved!
    expect(vAfter.stockOnHand).toBe(8);
    expect(vAfter.stockReserved).toBe(0);

    const cAfter = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    expect(cAfter.usedCount).toBe(0);

    const unpaidAfter = await prisma.order.findUniqueOrThrow({ where: { id: unpaidOrder.orderId } });
    expect(unpaidAfter.fulfilmentStatus).toBe("CANCELLED");

    const paidAfter = await prisma.order.findUniqueOrThrow({ where: { id: paidOrder.orderId } });
    expect(paidAfter.paymentStatus).toBe("CAPTURED");
    expect(paidAfter.fulfilmentStatus).toBe("CONFIRMED");
  });

  it("5. Verifies online payment signatures, authorized vs captured separation, retry without duplicate order, and stale failure protection", async () => {
    const { user, address } = await createCustomerWithAddress("pay-flow");
    await cartService.addItem({ type: "user", userId: user.id }, { variantId, quantity: 2 });
    const created = await checkoutService.createOrder(
      user.id,
      { addressId: address.id, paymentMethod: "RAZORPAY" },
      "pay-flow-order-0001",
    );

    // Attempt 1: bad signature fails 400
    const att1 = await paymentService.initiateOnlinePayment(user.id, created.orderId);
    await expect(
      paymentService.verifyOnlinePayment(user.id, {
        orderId: created.orderId,
        providerOrderId: att1.providerOrderId,
        providerPaymentId: "pay_mock_cap_fake",
        providerSignature: "0".repeat(64),
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_PAYMENT_SIGNATURE" });

    // Record failure on attempt 1 -> order remains PLACED so customer can retry
    const fail1 = await paymentService.recordPaymentFailure(user.id, {
      orderId: created.orderId,
      providerOrderId: att1.providerOrderId,
      failureCode: "CARD_DECLINED",
      failureReason: "Test card declined",
    });
    expect(fail1.paymentStatus).toBe("FAILED");

    // Attempt 2: authorized-only payment MUST NOT confirm order or commit stock!
    const att2 = await paymentService.initiateOnlinePayment(user.id, created.orderId);
    expect(att2.attemptNumber).toBe(2);
    const authOnlyFixture = sandboxProvider.buildLocalSandboxCaptureFixture({
      providerOrderId: att2.providerOrderId,
      amountPaise: created.totalPaise,
      status: "authorized",
    });
    const authRes = await paymentService.verifyOnlinePayment(user.id, {
      orderId: created.orderId,
      ...authOnlyFixture,
    });
    expect(authRes.paymentStatus).toBe("AUTHORIZED");
    expect(authRes.fulfilmentStatus).toBe("PLACED");

    // Now capture verified payment -> commits stock, confirms order, issues invoice
    const capFixture = sandboxProvider.buildLocalSandboxCaptureFixture({
      providerOrderId: att2.providerOrderId,
      amountPaise: created.totalPaise,
      status: "captured",
    });
    const capRes = await paymentService.verifyOnlinePayment(user.id, {
      orderId: created.orderId,
      ...capFixture,
    });
    expect(capRes.paymentStatus).toBe("CAPTURED");
    expect(capRes.fulfilmentStatus).toBe("CONFIRMED");
    expect(capRes.alreadyCaptured).toBe(false);

    // Duplicate verify replay is idempotent (no double stock deduction)
    const replayVerify = await paymentService.verifyOnlinePayment(user.id, {
      orderId: created.orderId,
      ...capFixture,
    });
    expect(replayVerify.alreadyCaptured).toBe(true);

    // Delayed/stale failure callback CANNOT overwrite CAPTURED payment
    const staleFail = await paymentService.recordPaymentFailure(user.id, {
      orderId: created.orderId,
      providerOrderId: att1.providerOrderId,
      failureReason: "Late failure callback",
    });
    expect(staleFail.ignored).toBe(true);
    expect(staleFail.paymentStatus).toBe("CAPTURED");

    // Verify still strictly ONE order in DB (retries never duplicated order)
    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(1);
    const vAfter = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    expect(vAfter.stockOnHand).toBe(8);
    expect(vAfter.stockReserved).toBe(0);
  });

  it("6. Processes signed raw-body webhooks with deduplication AND late-payment recovery vs PAID_OUT_OF_STOCK_REVIEW", async () => {
    // Reject invalid signature with 401
    await expect(
      paymentService.processRazorpayWebhook({
        rawBody: JSON.stringify({ event: "payment.captured" }),
        signature: "bad_signature",
        eventIdHeader: "evt_bad_1",
      }),
    ).rejects.toMatchObject({ statusCode: 401, code: "INVALID_WEBHOOK_SIGNATURE" });

    // Case A: Late webhook payment after expiry when stock IS available -> clean recovery!
    const bA = await createCustomerWithAddress("late-ok");
    await cartService.addItem({ type: "user", userId: bA.user.id }, { variantId, quantity: 2 });
    const orderA = await checkoutService.createOrder(
      bA.user.id,
      { addressId: bA.address.id, paymentMethod: "RAZORPAY" },
      "late-ok-order-0001",
    );
    const attA = await paymentService.initiateOnlinePayment(bA.user.id, orderA.orderId);
    await prisma.stockReservation.updateMany({
      where: { orderId: orderA.orderId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    await expiryService.expireStaleReservations();

    const bodyA = JSON.stringify({
      id: "evt_late_recover_1",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_webhook_late_a",
            order_id: attA.providerOrderId,
            amount: orderA.totalPaise,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });
    const sigA = sandboxProvider.signSandboxWebhook(bodyA);
    const whA1 = await paymentService.processRazorpayWebhook({
      rawBody: bodyA,
      signature: sigA,
      eventIdHeader: "evt_late_recover_1",
    });
    expect(whA1.duplicate).toBe(false);
    expect(whA1.actionTaken).toBe("captured_confirmed");

    // Replay same event ID -> deduplicated no-op
    const whA2 = await paymentService.processRazorpayWebhook({
      rawBody: bodyA,
      signature: sigA,
      eventIdHeader: "evt_late_recover_1",
    });
    expect(whA2.duplicate).toBe(true);

    // Case B: Late webhook payment after expiry when stock is EXHAUSTED -> NEVER oversells, flags PAID_OUT_OF_STOCK_REVIEW!
    await prisma.productVariant.update({
      where: { id: variantId },
      data: { stockOnHand: 1, stockReserved: 0 },
    });
    const bB = await createCustomerWithAddress("late-oos");
    await cartService.addItem({ type: "user", userId: bB.user.id }, { variantId, quantity: 1 });
    const orderB = await checkoutService.createOrder(
      bB.user.id,
      { addressId: bB.address.id, paymentMethod: "RAZORPAY" },
      "late-oos-order-0001",
    );
    const attB = await paymentService.initiateOnlinePayment(bB.user.id, orderB.orderId);
    await prisma.stockReservation.updateMany({
      where: { orderId: orderB.orderId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    await expiryService.expireStaleReservations();

    // Another customer purchases the final unit via COD (stockOnHand becomes 0)
    const bC = await createCustomerWithAddress("late-winner");
    await cartService.addItem({ type: "user", userId: bC.user.id }, { variantId, quantity: 1 });
    await checkoutService.createOrder(
      bC.user.id,
      { addressId: bC.address.id, paymentMethod: "COD" },
      "late-winner-order-0001",
    );

    // Now late captured webhook arrives for orderB
    const bodyB = JSON.stringify({
      id: "evt_late_oos_1",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_webhook_late_b",
            order_id: attB.providerOrderId,
            amount: orderB.totalPaise,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });
    const whB = await paymentService.processRazorpayWebhook({
      rawBody: bodyB,
      signature: sandboxProvider.signSandboxWebhook(bodyB),
      eventIdHeader: "evt_late_oos_1",
    });
    expect(whB.actionTaken).toBe("captured_flagged_out_of_stock");

    const orderBAfter = await prisma.order.findUniqueOrThrow({ where: { id: orderB.orderId } });
    expect(orderBAfter.paymentStatus).toBe("CAPTURED");
    expect(orderBAfter.reconciliationStatus).toBe("PAID_OUT_OF_STOCK_REVIEW");
    const vFinal = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    expect(vFinal.stockOnHand).toBe(0); // Never negative!
  });

  it("7. Runs full COD lifecycle (delivery never auto-marks paid), IDOR checks, immutable invoices, cancellations, returns, refunds, verified reviews, reports, CSV & fault-tolerant deduplicated notifications", async () => {
    const c1 = await createCustomerWithAddress("e2e-full", {
      name: "=HYPERLINK(\"http://evil\") Priya",
    });
    const c2 = await createCustomerWithAddress("idor-other");

    await cartService.addItem({ type: "user", userId: c1.user.id }, { variantId, quantity: 2 });
    const codOrder = await checkoutService.createOrder(
      c1.user.id,
      { addressId: c1.address.id, paymentMethod: "COD" },
      "cod-full-order-0001",
    );

    // Concurrent invoice generation returns strictly 1 invoice
    const [inv1, inv2, inv3] = await Promise.all([
      invoiceService.ensureInvoiceForOrder(codOrder.orderId),
      invoiceService.ensureInvoiceForOrder(codOrder.orderId),
      invoiceService.ensureInvoiceForOrder(codOrder.orderId),
    ]);
    expect(inv1.invoiceNumber).toBe(inv2.invoiceNumber);
    expect(inv2.invoiceNumber).toBe(inv3.invoiceNumber);
    expect(inv1.isTestPreview).toBe(true);

    // Mutating live product price later does NOT alter historical order/invoice totals
    await prisma.productVariant.update({
      where: { id: variantId },
      data: { mrpPaise: 109900, pricePaise: 99900 },
    });
    const invRecheck = await invoiceService.getAuthorizedInvoiceByOrderNumber({
      orderNumber: codOrder.orderNumber,
      requestingUserId: c1.user.id,
      isAdmin: false,
    });
    expect(invRecheck.totals.totalPaise).toBe(codOrder.totalPaise);

    // Cross-customer IDOR protection on order & invoice
    await expect(
      fulfilmentService.getCustomerOrderByNumber(c2.user.id, codOrder.orderNumber),
    ).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
    await expect(
      invoiceService.getAuthorizedInvoiceByOrderNumber({
        orderNumber: codOrder.orderNumber,
        requestingUserId: c2.user.id,
        isAdmin: false,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });

    // Advance full 6-stage fulfilment: CONFIRMED -> PACKED -> SHIPPED -> OUT_FOR_DELIVERY -> DELIVERED
    await fulfilmentService.transitionAdminFulfilmentStatus(adminSession, codOrder.orderId, {
      fulfilmentStatus: "PACKED",
    });
    await fulfilmentService.transitionAdminFulfilmentStatus(adminSession, codOrder.orderId, {
      fulfilmentStatus: "SHIPPED",
      courierName: "Delhivery",
      trackingNumber: "DLV123456789",
      trackingUrl: "https://www.delhivery.com/track/DLV123456789",
    });

    // Cannot cancel once SHIPPED
    await expect(
      fulfilmentService.cancelOrder(
        { type: "CUSTOMER", userId: c1.user.id },
        codOrder.orderId,
        { reason: "Too late to cancel" },
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: "ORDER_CANCELLATION_NOT_ALLOWED" });

    await fulfilmentService.transitionAdminFulfilmentStatus(adminSession, codOrder.orderId, {
      fulfilmentStatus: "OUT_FOR_DELIVERY",
    });
    const delivered = await fulfilmentService.transitionAdminFulfilmentStatus(
      adminSession,
      codOrder.orderId,
      { fulfilmentStatus: "DELIVERED" },
    );

    // CRITICAL: Delivery MUST NOT auto-mark COD order as CAPTURED!
    expect(delivered.fulfilmentStatus).toBe("DELIVERED");
    expect(delivered.paymentStatus).toBe("AWAITING_COD");

    // Before COD collected, Sales Report shows pendingCodPaise and 0 collectedCodPaise
    const reportBeforeCod = await reportsService.getSalesReport();
    expect(reportBeforeCod.kpis.collectedCodPaise).toBe(0);
    expect(reportBeforeCod.kpis.pendingCodPaise).toBe(codOrder.totalPaise);
    expect(reportBeforeCod.kpis.netCollectedRevenuePaise).toBe(0);

    // Admin records COD payment collected independently
    const codPaid = await paymentService.recordCodPaymentStatus(
      adminSession,
      codOrder.orderId,
      { paymentStatus: "CAPTURED", note: "Cash settled by courier" },
    );
    expect(codPaid.paymentStatus).toBe("CAPTURED");
    expect(codPaid.codCollectedAt).not.toBeNull();

    // Verified-purchase review checks
    // c2 (never purchased) rejected 403
    await expect(
      reviewService.submitVerifiedReview(c2.user.id, productId, {
        orderId: codOrder.orderId,
        rating: 5,
        body: "Fake review attempt without purchase",
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: "VERIFIED_PURCHASE_REQUIRED" });

    // c1 submits review -> starts PENDING (hidden publicly)
    const rev = await reviewService.submitVerifiedReview(c1.user.id, productId, {
      orderId: codOrder.orderId,
      rating: 5,
      title: "Genuine quality",
      body: "Clean packaging and smooth delivery across Madhya Pradesh.",
    });
    expect(rev.status).toBe("PENDING");
    expect((await reviewService.getPublicProductReviews(productId)).reviewCount).toBe(0);

    // Duplicate review for same order + product blocked 409
    await expect(
      reviewService.submitVerifiedReview(c1.user.id, productId, {
        orderId: codOrder.orderId,
        rating: 4,
        body: "Duplicate review attempt for same delivered order.",
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: "REVIEW_ALREADY_SUBMITTED" });

    // Admin approves review -> appears publicly with rating 5.0
    await reviewService.moderateReview(adminSession, rev.id, {
      status: "APPROVED",
      moderationReason: "Verified delivered purchase",
    });
    const pubReviews = await reviewService.getPublicProductReviews(productId);
    expect(pubReviews.reviewCount).toBe(1);
    expect(pubReviews.averageRating).toBe(5);

    // Manual refund checks: partial completed + REQUESTED non-completed + over-refund guard
    const detailAfterCod = await fulfilmentService.getAdminOrderById(codOrder.orderId);
    const codPaymentId = detailAfterCod.payments[0]!.id;

    const rPartial = await fulfilmentService.recordAdminRefund(
      adminSession,
      codOrder.orderId,
      {
        paymentId: codPaymentId,
        amountPaise: 20000,
        reason: "Partial goodwill refund",
        status: "COMPLETED",
        idempotencyKey: "refund-partial-0001",
      },
    );
    expect(rPartial.idempotentReplay).toBe(false);

    // Duplicate refund idempotency key replays safely
    const rReplay = await fulfilmentService.recordAdminRefund(
      adminSession,
      codOrder.orderId,
      {
        paymentId: codPaymentId,
        amountPaise: 20000,
        reason: "Partial goodwill refund",
        status: "COMPLETED",
        idempotencyKey: "refund-partial-0001",
      },
    );
    expect(rReplay.idempotentReplay).toBe(true);

    // Over-refund rejected 409 REFUND_EXCEEDS_CAPTURED
    await expect(
      fulfilmentService.recordAdminRefund(adminSession, codOrder.orderId, {
        paymentId: codPaymentId,
        amountPaise: codOrder.totalPaise,
        reason: "Over-refund attempt",
        status: "COMPLETED",
        idempotencyKey: "refund-over-0001",
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: "REFUND_EXCEEDS_CAPTURED" });

    // REQUESTED refund does NOT reduce net collected revenue until COMPLETED
    await fulfilmentService.recordAdminRefund(adminSession, codOrder.orderId, {
      paymentId: codPaymentId,
      amountPaise: 10000,
      reason: "Pending review refund",
      status: "REQUESTED",
      idempotencyKey: "refund-req-0001",
    });

    const reportFinal = await reportsService.getSalesReport();
    expect(reportFinal.kpis.collectedCodPaise).toBe(codOrder.totalPaise);
    expect(reportFinal.kpis.completedRefundsPaise).toBe(20000);
    expect(reportFinal.kpis.netCollectedRevenuePaise).toBe(
      codOrder.totalPaise - 20000,
    );

    // Return request + verified explicit restock strictly once
    const stockBeforeReturn = (
      await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })
    ).stockOnHand;
    const retReq = await fulfilmentService.submitCustomerOrderRequest(
      c1.user.id,
      codOrder.orderId,
      { requestType: "RETURN", reason: "Seal damaged during courier transit." },
    );
    await fulfilmentService.reviewAdminOrderRequest(adminSession, retReq.id, {
      status: "APPROVED",
      adminDecisionNote: "Inspected return items intact; restocking approved.",
      restockApproved: true,
    });
    const stockAfterReturn = (
      await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })
    ).stockOnHand;
    expect(stockAfterReturn).toBe(stockBeforeReturn + 2);

    // CSV export formula-injection sanitization & audit logging
    const ordersCsv = await reportsService.exportOrdersCsv(adminSession);
    expect(ordersCsv.csv).toContain(`"'=HYPERLINK(""http://evil"") Priya"`);
    expect(ordersCsv.csv).not.toContain("passwordHash");
    const customersCsv = await reportsService.exportCustomersCsv(adminSession);
    expect(customersCsv.csv).toContain(`"'=HYPERLINK(""http://evil"") Priya"`);

    // Notification deduplication & email failure non-corruption
    const countBefore = mailTransport.outbox.length;
    await notifications.notifyOrderConfirmed({
      orderId: codOrder.orderId,
      orderNumber: codOrder.orderNumber,
      recipientEmail: c1.user.email,
      recipientName: c1.user.name,
      paymentMethod: "COD",
      totalPaise: codOrder.totalPaise,
    });
    // Duplicate dedupe_key sends ZERO additional emails!
    expect(mailTransport.outbox.length).toBe(countBefore);

    // Failing email transport records FAILED without throwing or corrupting DB
    const failingTransport: EmailTransport = {
      driver: "memory",
      async send() {
        throw new Error("Simulated SMTP outage");
      },
    };
    const faultyNotifier = new OrderNotificationService({
      prisma,
      emailService: new EmailService(failingTransport),
    });
    const failRes = await faultyNotifier.dispatchOnce({
      dedupeKey: `fault-test:${codOrder.orderId}`,
      orderId: codOrder.orderId,
      orderNumber: codOrder.orderNumber,
      recipientEmail: c1.user.email,
      recipientName: c1.user.name,
      category: "order_delivered",
      subject: "Fault tolerance check",
      heading: "Fault tolerance",
      summaryLine: "Testing mail failure safety.",
      details: [],
    });
    expect(failRes.delivered).toBe(false);
    const failedEvent = await prisma.notificationEvent.findUnique({
      where: { dedupeKey: `fault-test:${codOrder.orderId}` },
    });
    expect(failedEvent?.status).toBe("FAILED");
  });
});
