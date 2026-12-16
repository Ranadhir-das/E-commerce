import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const PREVIEW_DIR = path.resolve(
  process.cwd(),
  "docs/project/design-previews/gate-f",
);

const FORBIDDEN_INTERNAL_JARGON = [
  "Gate A",
  "Gate B",
  "Gate C",
  "Gate D",
  "Gate E",
  "Gate F",
  "Gate G",
  "DEV-BLOCKER",
  "migration verification",
  "technical acceptance",
];

function ensurePreviewDir() {
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });
}

async function capturePreview(
  page: Page,
  filename: string,
  options: { fullPage?: boolean } = { fullPage: true },
) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(150);
  await page.screenshot({
    path: path.join(PREVIEW_DIR, filename),
    fullPage: options.fullPage ?? true,
    caret: "initial",
  });
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow, `Horizontal overflow on ${label}`).toBeLessThanOrEqual(2);
}

async function assertNoInternalJargon(page: Page, route: string) {
  const bodyText = await page.locator("body").innerText();
  for (const term of FORBIDDEN_INTERNAL_JARGON) {
    expect(
      bodyText.toLowerCase(),
      `Forbidden internal term "${term}" found on ${route}`,
    ).not.toContain(term.toLowerCase());
  }
}

test.describe("Gate F — End-to-End Commerce, Checkout, Payments, Orders, Invoices, Reviews, Reports & 20 Previews", () => {
  const adminEmail = "e2e-admin-gatef@sasa-local.test";
  const adminPassword = `SasaFAdmin!${crypto.randomBytes(8).toString("base64url")}9A`;
  const customerEmail = `e2e-buyer-${Date.now()}@sasa-local.test`;
  const customerPassword = `SasaBuyer!${crypto.randomBytes(8).toString("base64url")}8B`;
  const otherCustomerEmail = `e2e-other-${Date.now()}@sasa-local.test`;
  const otherCustomerPassword = `SasaOther!${crypto.randomBytes(8).toString("base64url")}7C`;
  const productSlug = "sample-ashwagandha-root-capsules";

  let onlineOrderNumber = "";
  let codOrderNumber = "";

  test.beforeAll(() => {
    ensurePreviewDir();

    const node24 = path.resolve(
      process.cwd(),
      ".runtime/node-v24.24.0-win-x64/node.exe",
    );
    const tsxCli = path.resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");
    execFileSync(
      node24,
      [tsxCli, "--conditions=react-server", "scripts/provision-dev-admin.ts"],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          DEV_ADMIN_EMAIL: adminEmail,
          DEV_ADMIN_NAME: "SASA Commerce Admin",
          DEV_ADMIN_MOBILE: "9876543200",
          DEV_ADMIN_PASSWORD: adminPassword,
        },
        stdio: "pipe",
      },
    );
  });

  test("1. Complete Storefront Online Payment Journey (Failure -> Retry -> Verified Capture) + COD Journey + Admin Fulfilment + Invoices + Verified Review + Reports + 20 Previews", async ({
    browser,
  }) => {
    test.setTimeout(180_000);

    // -----------------------------------------------------------------------
    // A. Customer Context: Register, Add to Bag, Checkout (Online Failure -> Retry -> Paid)
    // -----------------------------------------------------------------------
    const customerContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await customerContext.newPage();

    // Unauthenticated /checkout redirects to /login?next=/checkout
    await page.goto("/checkout", { waitUntil: "load" });
    await expect(page).toHaveURL(/\/login\?next=(%2F|\/)checkout/);

    // Register customer via API inside customerContext so session cookie is attached
    const trustedHeaders = { origin: "http://127.0.0.1:3000" };
    const regRes = await customerContext.request.post("/api/v1/auth/register", {
      headers: trustedHeaders,
      data: {
        name: "Aarav Deshmukh",
        email: customerEmail,
        mobile: "9876543211",
        password: customerPassword,
        confirmPassword: customerPassword,
        acceptPolicies: true,
      },
    });
    expect(regRes.status()).toBe(201);

    // Add product from PDP to Shopping Bag
    await page.goto(`/products/${productSlug}`, { waitUntil: "load" });
    await page.getByTestId("pdp-add-to-cart").click();
    await expect(page.getByTestId("pdp-add-to-cart")).toContainText(/Added to Bag/i);

    // Navigate to /cart and proceed to /checkout
    await page.goto("/cart", { waitUntil: "load" });
    await expect(page.getByTestId("cart-proceed-checkout-btn")).toBeVisible();
    await page.getByTestId("cart-proceed-checkout-btn").click();
    await expect(page).toHaveURL(/\/checkout/);
    await assertNoInternalJargon(page, "/checkout");
    await assertNoHorizontalOverflow(page, "/checkout desktop (new address)");

    // Screenshot 03: Checkout with inline new address form open
    await expect(page.getByTestId("checkout-new-address-form")).toBeVisible();
    await capturePreview(page, "03-checkout-new-address-desktop.png");

    // Fill inline delivery address and save
    await page.fill("#chk-addr-name", "Aarav Deshmukh");
    await page.fill("#chk-addr-phone", "9876543211");
    await page.fill("#chk-addr-line1", "18 Narmada Vihar, Main Road");
    await page.fill("#chk-addr-city", "Narsinghpur");
    await page.selectOption("#chk-addr-state", "Madhya Pradesh");
    await page.fill("#chk-addr-pin", "487221");
    await page.getByTestId("checkout-save-address-btn").click();
    await expect(page.getByText(/Delivery address saved and selected/i)).toBeVisible();

    // Screenshot 01: Checkout desktop ready to place order
    await assertNoHorizontalOverflow(page, "/checkout desktop");
    await capturePreview(page, "01-checkout-desktop.png");

    // Screenshot 02: Checkout mobile (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, "/checkout mobile");
    await capturePreview(page, "02-checkout-mobile.png");
    await page.setViewportSize({ width: 1440, height: 900 });

    // Submit online order -> enters Local Sandbox Payment Verification panel
    await page.getByTestId("checkout-accept-policies").check();
    await page.getByTestId("checkout-submit-order-btn").click();
    await expect(page.getByTestId("checkout-payment-panel")).toBeVisible();
    await assertNoInternalJargon(page, "/checkout payment panel");

    // Screenshot 04: Online payment panel
    await capturePreview(page, "04-checkout-online-payment-panel-desktop.png");

    // Simulate payment failure -> retry without duplicate order -> complete verified test payment
    await page.getByTestId("sandbox-fail-payment-btn").click();
    await expect(page.getByText(/Payment not completed/i)).toBeVisible();

    // Screenshot 05: Payment failure + retry banner
    await capturePreview(page, "05-checkout-payment-failed-retry-desktop.png");

    // Retry attempt #2 on SAME order and complete verified payment
    await page.getByTestId("retry-payment-btn").click();
    await expect(page.getByText(/Attempt #2/i)).toBeVisible();
    await page.getByTestId("sandbox-verify-payment-btn").click();

    await expect(page).toHaveURL(/\/order-confirmation\/SASA-/, { timeout: 20_000 });
    await expect(page.getByTestId("order-confirmation-card")).toBeVisible();
    await expect(page.getByTestId("order-confirmation-card")).toContainText(/Order Confirmed/i);
    await assertNoInternalJargon(page, "/order-confirmation online");

    onlineOrderNumber = page.url().split("/order-confirmation/")[1]!.split("?")[0]!;
    expect(onlineOrderNumber).toMatch(/^SASA-/);

    // Screenshot 06: Online paid order confirmation (desktop)
    await capturePreview(page, "06-order-confirmation-online-paid-desktop.png");

    // Screenshot 08: Order confirmation (mobile 390px)
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, "/order-confirmation mobile");
    await capturePreview(page, "08-order-confirmation-mobile.png");
    await page.setViewportSize({ width: 1440, height: 900 });

    // -----------------------------------------------------------------------
    // B. Second Order: Cash on Delivery (COD) Journey
    // -----------------------------------------------------------------------
    await page.goto(`/products/${productSlug}`, { waitUntil: "load" });
    await page.getByTestId("pdp-add-to-cart").click();
    await expect(page.getByTestId("pdp-add-to-cart")).toContainText(/Added to Bag/i);

    await page.goto("/checkout", { waitUntil: "load" });
    await page.getByTestId("payment-method-cod").check();
    await page.getByTestId("checkout-accept-policies").check();
    await page.getByTestId("checkout-submit-order-btn").click();

    await expect(page).toHaveURL(/\/order-confirmation\/SASA-/, { timeout: 20_000 });
    await expect(page.getByTestId("order-confirmation-card")).toContainText(
      /Cash on Delivery/i,
    );
    codOrderNumber = page.url().split("/order-confirmation/")[1]!.split("?")[0]!;
    expect(codOrderNumber).not.toBe(onlineOrderNumber);

    // Screenshot 07: COD order confirmation (desktop)
    await capturePreview(page, "07-order-confirmation-cod-desktop.png");

    // Customer Order History (/account/orders)
    await page.goto("/account/orders", { waitUntil: "load" });
    await expect(page.getByTestId("customer-orders-list")).toContainText(onlineOrderNumber);
    await expect(page.getByTestId("customer-orders-list")).toContainText(codOrderNumber);
    await assertNoHorizontalOverflow(page, "/account/orders desktop");
    await capturePreview(page, "09-customer-orders-history-desktop.png");

    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, "/account/orders mobile");
    await capturePreview(page, "10-customer-orders-history-mobile.png");
    await page.setViewportSize({ width: 1440, height: 900 });

    // Verify PDF Invoice download returns valid %PDF- bytes
    const pdfRes = await customerContext.request.get(
      `/api/v1/me/orders/${encodeURIComponent(onlineOrderNumber)}/invoice?format=pdf`,
    );
    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()["content-type"]).toContain("application/pdf");
    const pdfBuf = await pdfRes.body();
    expect(pdfBuf.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    // Screenshot 13: Printable HTML Invoice preview
    await page.goto(
      `/api/v1/me/orders/${encodeURIComponent(onlineOrderNumber)}/invoice?format=html`,
      { waitUntil: "load" },
    );
    await expect(page.locator("body")).toContainText("LOCAL TEST PREVIEW");
    await expect(page.locator("body")).toContainText(onlineOrderNumber);
    await capturePreview(page, "13-invoice-html-preview-desktop.png");

    // Cross-customer IDOR verification: second customer CANNOT view onlineOrderNumber or invoice
    const otherContext = await browser.newContext();
    const otherReg = await otherContext.request.post("/api/v1/auth/register", {
      headers: trustedHeaders,
      data: {
        name: "Other Customer",
        email: otherCustomerEmail,
        mobile: "9876543299",
        password: otherCustomerPassword,
        confirmPassword: otherCustomerPassword,
        acceptPolicies: true,
      },
    });
    expect(otherReg.status()).toBe(201);
    const idorOrder = await otherContext.request.get(
      `/api/v1/me/orders/${encodeURIComponent(onlineOrderNumber)}`,
    );
    expect(idorOrder.status()).toBe(403);
    const idorInvoice = await otherContext.request.get(
      `/api/v1/me/orders/${encodeURIComponent(onlineOrderNumber)}/invoice?format=pdf`,
    );
    expect(idorInvoice.status()).toBe(403);
    const idorAdminExport = await otherContext.request.get(
      "/api/v1/admin/exports/orders",
    );
    expect(idorAdminExport.status()).toBe(403);
    await otherContext.close();

    // -----------------------------------------------------------------------
    // C. Admin Context: Dashboard KPIs, Orders Queue, Fulfilment + Courier Tracking,
    //    COD Settlement, Reports & CSV Export
    // -----------------------------------------------------------------------
    const adminContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const adminPage = await adminContext.newPage();

    await adminPage.goto("/admin/login", { waitUntil: "load" });
    await adminPage.locator('input[name="email"]').fill(adminEmail);
    await adminPage.locator('input[name="password"]').fill(adminPassword);
    await adminPage.getByTestId("admin-login-submit").click();
    await expect(adminPage).toHaveURL(/\/admin$/, { timeout: 25_000 });
    await expect(adminPage.locator("body")).toContainText("Net Collected Revenue", {
      timeout: 15_000,
    });
    await assertNoHorizontalOverflow(adminPage, "/admin dashboard");

    // Screenshot 15: Admin Dashboard with Gate F real commerce KPIs
    await capturePreview(adminPage, "15-admin-dashboard-commerce-kpis-desktop.png");

    // Admin Orders List
    await adminPage.goto("/admin/orders", { waitUntil: "load" });
    await expect(adminPage.locator("body")).toContainText(onlineOrderNumber);
    await expect(adminPage.locator("body")).toContainText(codOrderNumber);
    await assertNoHorizontalOverflow(adminPage, "/admin/orders desktop");
    await capturePreview(adminPage, "16-admin-orders-list-desktop.png");

    await adminPage.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(adminPage, "/admin/orders mobile");
    await capturePreview(adminPage, "17-admin-orders-list-mobile.png");
    await adminPage.setViewportSize({ width: 1440, height: 900 });

    // Open Online Order Detail & Advance through PACKED -> SHIPPED (with tracking) -> OUT_FOR_DELIVERY -> DELIVERED
    await adminPage.getByRole("link", { name: onlineOrderNumber }).click();
    await expect(adminPage.getByTestId("admin-order-detail")).toBeVisible({
      timeout: 20_000,
    });

    // CONFIRMED -> PACKED
    await adminPage.getByTestId("admin-advance-fulfilment-btn").click();
    await expect(adminPage.getByText(/Order transitioned to PACKED/i)).toBeVisible({
      timeout: 25_000,
    });

    // PACKED -> SHIPPED (with courier & https:// tracking URL)
    await adminPage.fill("#admin-courier", "Delhivery Surface");
    await adminPage.fill("#admin-tracking-no", "DLV9988776655");
    await adminPage.fill(
      "#admin-tracking-url",
      "https://www.delhivery.com/track/package/DLV9988776655",
    );
    await adminPage.getByTestId("admin-advance-fulfilment-btn").click();
    await expect(adminPage.getByText(/Order transitioned to SHIPPED/i)).toBeVisible({
      timeout: 20_000,
    });

    // Screenshot 18: Admin Order Detail mid-fulfilment with courier tracking & ledger
    await capturePreview(adminPage, "18-admin-order-detail-fulfilment-desktop.png");

    // SHIPPED -> OUT_FOR_DELIVERY -> DELIVERED
    await adminPage.getByTestId("admin-advance-fulfilment-btn").click();
    await expect(
      adminPage.getByText(/Order transitioned to OUT_FOR_DELIVERY/i),
    ).toBeVisible({ timeout: 20_000 });
    await adminPage.getByTestId("admin-advance-fulfilment-btn").click();
    await expect(
      adminPage.getByText(/Order transitioned to DELIVERED/i),
    ).toBeVisible({ timeout: 20_000 });

    // Also record COD settlement independently on COD order
    await adminPage.goto("/admin/orders", { waitUntil: "load" });
    await adminPage.getByRole("link", { name: codOrderNumber }).click();
    await expect(adminPage.getByTestId("admin-mark-cod-captured-btn")).toBeVisible({
      timeout: 20_000,
    });
    await adminPage.getByTestId("admin-mark-cod-captured-btn").click();
    await expect(
      adminPage.getByText(/COD payment status updated to CAPTURED/i),
    ).toBeVisible({ timeout: 25_000 });

    // -----------------------------------------------------------------------
    // D. Customer Views Tracking, Invoice & Submits Verified Review on Delivered Order
    // -----------------------------------------------------------------------
    await page.goto(`/account/orders/${encodeURIComponent(onlineOrderNumber)}`, {
      waitUntil: "load",
    });
    await expect(page.getByTestId("customer-order-detail")).toContainText("Delhivery Surface");
    await expect(page.getByTestId("customer-order-detail")).toContainText("DLV9988776655");
    await expect(page.getByTestId("verified-review-section")).toBeVisible();
    await assertNoHorizontalOverflow(page, "/account/orders/[orderNumber] desktop");

    // Screenshot 11: Customer Order Detail (desktop) with 6-stage tracking & verified review form
    await capturePreview(page, "11-customer-order-detail-tracking-desktop.png");

    // Screenshot 12: Customer Order Detail (mobile 390px)
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, "/account/orders/[orderNumber] mobile");
    await capturePreview(page, "12-customer-order-detail-mobile.png");
    await page.setViewportSize({ width: 1440, height: 900 });

    // Submit verified-purchase review
    await page.fill("#review-title", "Authentic formulation and tidy packaging");
    await page.fill(
      "#review-body",
      "Delivered safely to Narsinghpur with clear usage guidelines and sealed jar.",
    );
    await page.getByTestId("submit-verified-review-btn").click();
    await expect(
      page.getByText(/submitted for moderation/i),
    ).toBeVisible({ timeout: 25_000 });

    // -----------------------------------------------------------------------
    // E. Admin Moderates & Approves Review -> Public Product Page Displays It!
    // -----------------------------------------------------------------------
    await adminPage.goto("/admin/reviews", { waitUntil: "load" });
    await expect(adminPage.getByTestId("admin-reviews-manager")).toContainText(
      "Authentic formulation and tidy packaging",
      { timeout: 20_000 },
    );
    await adminPage.locator('[data-testid^="approve-review-"]').first().click();
    await expect(adminPage.getByText(/Review updated to APPROVED/i)).toBeVisible({
      timeout: 25_000,
    });

    // Screenshot 19: Admin Reviews Moderation
    await capturePreview(adminPage, "19-admin-reviews-moderation-desktop.png");

    // Verify approved review appears publicly on /products/[slug]
    await page.goto(`/products/${productSlug}`, { waitUntil: "load" });
    await expect(page.getByTestId("product-reviews-section")).toContainText(
      "Authentic formulation and tidy packaging",
    );
    await expect(page.getByTestId("product-reviews-section")).toContainText(
      "Verified Purchase",
    );

    // Screenshot 14: Product page displaying approved verified buyer review
    await capturePreview(page, "14-product-page-approved-review-desktop.png");

    // -----------------------------------------------------------------------
    // F. Admin Sales Reports & Audit-Logged CSV Export Verification
    // -----------------------------------------------------------------------
    await adminPage.goto("/admin/reports", { waitUntil: "load" });
    await expect(adminPage.getByTestId("admin-reports-manager")).toContainText(
      "Net Collected Revenue",
    );
    await assertNoHorizontalOverflow(adminPage, "/admin/reports desktop");

    // Screenshot 20: Admin Sales Reports
    await capturePreview(adminPage, "20-admin-sales-reports-desktop.png");

    const ordersCsvRes = await adminContext.request.get("/api/v1/admin/exports/orders");
    expect(ordersCsvRes.status()).toBe(200);
    expect(ordersCsvRes.headers()["content-type"]).toContain("text/csv");
    const ordersCsvText = await ordersCsvRes.text();
    expect(ordersCsvText).toContain(onlineOrderNumber);
    expect(ordersCsvText).toContain(codOrderNumber);

    const customersCsvRes = await adminContext.request.get(
      "/api/v1/admin/exports/customers",
    );
    expect(customersCsvRes.status()).toBe(200);
    expect(await customersCsvRes.text()).toContain(customerEmail);

    await adminContext.close();
    await customerContext.close();
  });
});
