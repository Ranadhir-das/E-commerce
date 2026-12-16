import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const PREVIEW_DIR = path.resolve(
  process.cwd(),
  "docs/project/design-previews/gate-e",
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
  "catalogue readiness",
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
  await page.waitForTimeout(120);
  await page.screenshot({
    path: path.join(PREVIEW_DIR, filename),
    fullPage: options.fullPage ?? true,
    caret: "initial",
  });
}

async function assertNoHorizontalOverflow(page: Page, contextLabel: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow, `Horizontal overflow on ${contextLabel}`).toBeLessThanOrEqual(2);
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

test.describe("Gate E — Administration Panel E2E, RBAC, Storefront Propagation & 23 Previews", () => {
  const e2eAdminEmail = "e2e-admin@sasa-local.test";
  // Ephemeral random password generated solely per test run — never hardcoded or logged
  const e2eAdminPassword = `SasaE2e!${crypto.randomBytes(9).toString("base64url")}9A`;
  let samplePngPath = "";

  test.beforeAll(async () => {
    ensurePreviewDir();

    // Provision temporary dev-only administrator via official env-driven script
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
        DEV_ADMIN_EMAIL: e2eAdminEmail,
        DEV_ADMIN_NAME: "SASA Store Admin",
        DEV_ADMIN_MOBILE: "9876543210",
        DEV_ADMIN_PASSWORD: e2eAdminPassword,
      },
      stdio: "pipe",
    });

    // Generate a clean synthetic PNG for Media Library upload testing
    const tmpDir = path.resolve(process.cwd(), ".local/e2e-tmp");
    fs.mkdirSync(tmpDir, { recursive: true });
    samplePngPath = path.join(tmpDir, "sasa-e2e-sample-bottle.png");
    await sharp({
      create: {
        width: 480,
        height: 360,
        channels: 3,
        background: { r: 24, g: 72, b: 54 },
      },
    })
      .png()
      .toFile(samplePngPath);
  });

  test.afterAll(() => {
    if (samplePngPath && fs.existsSync(samplePngPath)) {
      fs.rmSync(samplePngPath, { force: true });
    }
  });

  test("1. Enforces anonymous and customer RBAC boundaries on /admin routes and /api/v1/admin/*", async ({
    page,
    request,
  }) => {
    // Anonymous API call rejected with 401
    const anonDashboard = await request.get("/api/v1/admin/dashboard");
    expect(anonDashboard.status()).toBe(401);

    const anonSettings = await request.get("/api/v1/admin/settings");
    expect(anonSettings.status()).toBe(401);

    // Anonymous page navigation redirects server-side to /admin/login
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/products", { waitUntil: "load" });
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(
      page.getByRole("heading", { level: 1, name: /Administrator Sign In/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/login");
    await assertNoHorizontalOverflow(page, "/admin/login desktop");

    // Capture Screenshot 01 BEFORE entering any credentials
    await capturePreview(page, "01-admin-login-desktop.png");

    // Register a fresh synthetic CUSTOMER and verify customer cannot access /admin/login or /api/v1/admin/dashboard
    const custEmail = `cust-rbac-${Date.now()}@sasa-local.test`;
    const custPass = `CustPass!${crypto.randomBytes(6).toString("base64url")}8B`;
    const trustedHeaders = { origin: "http://127.0.0.1:3000" };
    const regRes = await request.post("/api/v1/auth/register", {
      headers: trustedHeaders,
      data: {
        name: "Synthetic Customer",
        email: custEmail,
        mobile: "9876501234",
        password: custPass,
        confirmPassword: custPass,
        acceptPolicies: true,
      },
    });
    expect(regRes.status()).toBe(201);

    // Customer attempting direct admin API gets 403
    const custAdminApi = await request.get("/api/v1/admin/dashboard");
    expect(custAdminApi.status()).toBe(403);

    // Customer attempting admin login gets 403
    const custAdminLogin = await request.post("/api/v1/admin/auth/login", {
      headers: trustedHeaders,
      data: { email: custEmail, password: custPass },
    });
    expect(custAdminLogin.status()).toBe(403);
  });

  test("2. Exercises full Admin Panel operations, live storefront settings propagation, and captures desktop & mobile previews (02–23)", async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Ensure at least one synthetic dealership enquiry exists so the Enquiries Inbox & Detail previews are informative
    await request.post("/api/v1/enquiries", {
      headers: { origin: "http://127.0.0.1:3000" },
      data: {
        enquiryType: "DEALERSHIP",
        fullName: "Synthetic Wellness Distributors",
        email: `dealer-e2e-${Date.now()}@sasa-local.test`,
        phone: "9826000011",
        city: "Bhopal",
        state: "Madhya Pradesh",
        companyOrExperience: "Ayurvedic retail distribution (5 years)",
        subject: "District Dealership Information Request",
        message:
          "Synthetic test enquiry requesting retail dealership terms and pack catalogue information.",
        consentAccepted: true,
      },
    });

    await page.setViewportSize({ width: 1440, height: 900 });

    // Sign in at /admin/login
    await page.goto("/admin/login", { waitUntil: "load" });
    await page.locator('input[name="email"]').fill(e2eAdminEmail);
    await page.locator('input[name="password"]').fill(e2eAdminPassword);
    await page.getByTestId("admin-login-submit").click();

    await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
    await expect(
      page.getByRole("heading", { level: 1, name: /Operations Overview/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin");
    await assertNoHorizontalOverflow(page, "/admin desktop");
    await capturePreview(page, "02-admin-dashboard-desktop.png");

    // 03. Products List
    await page.goto("/admin/products", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Product Catalogue/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/products");
    await assertNoHorizontalOverflow(page, "/admin/products desktop");
    await capturePreview(page, "03-admin-products-list-desktop.png");

    // 04. Add Product page
    await page.goto("/admin/products/new", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Add New Product/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/products/new");
    await capturePreview(page, "04-admin-product-new-desktop.png");

    // 05 & 06. Edit Product & Variants tabs (open first product from /admin/products)
    await page.goto("/admin/products", { waitUntil: "load" });
    const firstEditLink = page.locator('a[href*="/admin/products/"][href*="/edit"]').first();
    await expect(firstEditLink).toBeVisible();
    const editHref = await firstEditLink.getAttribute("href");
    expect(editHref).toBeTruthy();

    await page.goto(editHref!, { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /Edit Product/i })).toBeVisible();
    await assertNoInternalJargon(page, editHref!);
    await capturePreview(page, "05-admin-product-edit-desktop.png");

    await page.getByTestId("product-tab-variants").click();
    await expect(page.getByTestId("variant-form")).toBeVisible();
    await capturePreview(page, "06-admin-product-variants-desktop.png");

    // 07. Media Library — upload real synthetic PNG -> optimized WebP
    await page.goto("/admin/media", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Media Library/i }),
    ).toBeVisible();
    await page.getByTestId("media-upload-input").setInputFiles(samplePngPath);
    await expect(page.getByText(/Uploaded and optimized to WebP/i)).toBeVisible({
      timeout: 15_000,
    });
    await assertNoInternalJargon(page, "/admin/media");
    await capturePreview(page, "07-admin-media-library-desktop.png");

    // 08. Categories
    await page.goto("/admin/categories", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Category Management/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/categories");
    await capturePreview(page, "08-admin-categories-desktop.png");

    // 09 & 10. Inventory List + Adjust Stock Modal + Commit Adjustment
    await page.goto("/admin/inventory", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Inventory Management/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/inventory");
    await capturePreview(page, "09-admin-inventory-list-desktop.png");

    // Pick an in-stock SKU (never mutate the seeded DEMO-SEAS-OOS-01 out-of-stock fixture!)
    const targetAdjustBtn = page.locator('button[data-testid="adjust-stock-SASA-PP-STD-01"]');
    const adjustBtn = (await targetAdjustBtn.isVisible())
      ? targetAdjustBtn
      : page.locator('button[data-testid^="adjust-stock-"]').last();
    await expect(adjustBtn).toBeVisible();
    await adjustBtn.click();
    await expect(page.getByTestId("inventory-adjust-form")).toBeVisible();
    await page.getByLabel(/Quantity Change/i).fill("2");
    await page.getByLabel(/Audit Reason/i).fill("Verified Kareli shelf stock count");
    await capturePreview(page, "10-admin-inventory-adjust-desktop.png", { fullPage: false });

    await page.getByTestId("inventory-adjust-submit").click();
    await expect(page.getByText(/Adjusted .* by \+2 units/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Verified Kareli shelf stock count").first()).toBeVisible();

    // Rebalance (-2) so local seeded inventory totals remain clean across reruns
    await adjustBtn.click();
    await expect(page.getByTestId("inventory-adjust-form")).toBeVisible();
    await page.getByLabel(/Quantity Change/i).fill("-2");
    await page.getByLabel(/Audit Reason/i).fill("Rebalance synthetic test count");
    await page.getByTestId("inventory-adjust-submit").click();
    await expect(page.getByText(/Adjusted .* by -2 units/i)).toBeVisible({ timeout: 15_000 });

    // 11. Coupons
    await page.goto("/admin/coupons", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Coupon & Promotion Management/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/coupons");
    await capturePreview(page, "11-admin-coupons-desktop.png");

    // 12. Customers
    await page.goto("/admin/customers", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Customer Directory/i }),
    ).toBeVisible();
    const firstDetailsBtn = page.getByRole("button", { name: "Details" }).first();
    if (await firstDetailsBtn.isVisible()) {
      await firstDetailsBtn.click();
      await expect(page.getByText(/Saved Addresses/i)).toBeVisible({ timeout: 15_000 });
    }
    await assertNoInternalJargon(page, "/admin/customers");
    await capturePreview(page, "12-admin-customers-desktop.png");

    // 13. CMS Pages (open first page so Markdown + Safe Preview render)
    await page.goto("/admin/cms/pages", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /CMS & Policy Pages/i }),
    ).toBeVisible();
    const firstPageEdit = page.getByRole("button", { name: "Edit" }).first();
    if (await firstPageEdit.isVisible()) {
      await firstPageEdit.click();
    }
    await assertNoInternalJargon(page, "/admin/cms/pages");
    await capturePreview(page, "13-admin-cms-pages-desktop.png");

    // 14. Banners
    await page.goto("/admin/cms/banners", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Homepage & Promotional Banners/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/cms/banners");
    await capturePreview(page, "14-admin-banners-desktop.png");

    // 15. Blog
    await page.goto("/admin/cms/blog", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Wellness Blog Management/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/cms/blog");
    await capturePreview(page, "15-admin-blog-desktop.png");

    // 16. FAQs
    await page.goto("/admin/cms/faqs", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /FAQ Management/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/cms/faqs");
    await capturePreview(page, "16-admin-faqs-desktop.png");

    // 17. Testimonials
    await page.goto("/admin/cms/testimonials", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Testimonials Governance/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/cms/testimonials");
    await capturePreview(page, "17-admin-testimonials-desktop.png");

    // 18 & 19. Enquiries Inbox + Detail Update
    await page.goto("/admin/enquiries", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Business & Customer Enquiries Inbox/i }),
    ).toBeVisible();
    await assertNoInternalJargon(page, "/admin/enquiries");
    await capturePreview(page, "18-admin-enquiries-inbox-desktop.png");

    const detailPanel = page.getByTestId("enquiry-detail-panel");
    await expect(detailPanel).toBeVisible();
    await page.getByLabel(/Workflow Status/i).selectOption("IN_PROGRESS");
    await page
      .getByLabel(/Internal Administrative Notes/i)
      .fill("Reviewed dealership enquiry and scheduled introductory call.");
    await page.getByTestId("save-enquiry-btn").click();
    await expect(page.getByText(/Enquiry updated to IN_PROGRESS/i)).toBeVisible();
    await capturePreview(page, "19-admin-enquiry-detail-desktop.png");

    // 20. Store Settings — save business hours and verify live propagation on public /contact!
    await page.goto("/admin/settings", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Store Settings/i }),
    ).toBeVisible();
    const hoursValue = "Mon–Sat, 10:00 AM – 6:30 PM IST";
    await page.getByLabel(/Business Hours/i).fill(hoursValue);
    await page.getByTestId("save-settings-btn").click();
    await expect(page.getByText(/Store settings saved/i)).toBeVisible();
    await assertNoInternalJargon(page, "/admin/settings");
    await capturePreview(page, "20-admin-settings-desktop.png");

    // Verify storefront /contact reflects live saved Business Hours!
    await page.goto("/contact", { waitUntil: "load" });
    await expect(page.getByText(hoursValue).first()).toBeVisible();

    // 21. Audit Logs — verify recorded mutations appear read-only
    await page.goto("/admin/audit-logs", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Administrative Audit Logs/i }),
    ).toBeVisible();
    await expect(page.getByText("STORE_SETTINGS_UPDATED").first()).toBeVisible();
    await assertNoInternalJargon(page, "/admin/audit-logs");
    await capturePreview(page, "21-admin-audit-logs-desktop.png");

    // 22 & 23. Mobile 390px Navigation Drawer & Mobile Form
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin", { waitUntil: "load" });
    await assertNoHorizontalOverflow(page, "/admin mobile 390px");
    await page.getByTestId("admin-mobile-menu-btn").click();
    await expect(page.getByTestId("admin-mobile-drawer")).toBeVisible();
    await capturePreview(page, "22-admin-mobile-nav-390px.png", { fullPage: false });

    await page.goto("/admin/products/new", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Add New Product/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page, "/admin/products/new mobile 390px");
    await capturePreview(page, "23-admin-mobile-form-390px.png");

    // Sign out cleanly & verify /admin redirects back to /admin/login
    await page.getByTestId("admin-logout-btn").click();
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto("/admin", { waitUntil: "load" });
    await expect(page).toHaveURL(/\/admin\/login/);

    expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join("; ")}`).toEqual([]);
  });
});
