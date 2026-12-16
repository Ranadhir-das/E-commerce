import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const PREVIEW_DIR = path.resolve(
  process.cwd(),
  "docs/project/design-previews/gate-d",
);

const FORBIDDEN_INTERNAL_JARGON = [
  "Gate A",
  "Gate B",
  "Gate C",
  "Gate D",
  "DEV-BLOCKER",
  "migration verification",
  "technical acceptance",
  "catalogue readiness",
];

function ensurePreviewDir() {
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });
}

async function capturePreview(page: Page, filename: string) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(100);
  await page.screenshot({
    path: path.join(PREVIEW_DIR, filename),
    fullPage: true,
    caret: "initial",
  });
}

async function assertNoHorizontalOverflow(page: Page, contextLabel: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow, `Horizontal overflow on ${contextLabel}`).toBeLessThanOrEqual(1);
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

test.describe("Gate D — Customer Accounts, CMS, Blog, Policies, Enquiries & Previews", () => {
  test.beforeAll(() => {
    ensurePreviewDir();
  });

  test("1. Captures public CMS, business enquiry, policy, blog, FAQ, and updated homepage desktop previews & verifies interactions", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    // Homepage with CMS integration
    await page.goto("/", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("#wellness-journal")).toBeVisible();
    await expect(page.locator("#homepage-faq")).toBeVisible();
    await assertNoHorizontalOverflow(page, "/ desktop");
    await assertNoInternalJargon(page, "/");
    await capturePreview(page, "gate-d-homepage-cms-desktop.png");

    // About page (CMS-backed)
    await page.goto("/about", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /About SASA Ayurveda/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, "/about");
    await assertNoInternalJargon(page, "/about");
    await capturePreview(page, "gate-d-about-desktop.png");

    // Preserved /how-it-works page (CMS-backed)
    await page.goto("/how-it-works", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page, "/how-it-works");

    // FAQ page + accessible native <details> disclosure
    await page.goto("/faq", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /Frequently Asked Questions/i })).toBeVisible();
    const firstSummary = page.locator(".sasa-accordion summary").first();
    await firstSummary.click();
    await expect(page.locator(".sasa-accordion details").first()).toHaveAttribute("open", "");
    await assertNoHorizontalOverflow(page, "/faq");
    await assertNoInternalJargon(page, "/faq");
    await capturePreview(page, "gate-d-faq-desktop.png");

    // Blog index & article detail + draft 404 check
    await page.goto("/blog", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /Wellness Journal/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, "/blog");
    await assertNoInternalJargon(page, "/blog");
    await capturePreview(page, "gate-d-blog-list-desktop.png");

    await page.goto("/blog/sample-morning-ayurvedic-habits", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Five Calm Morning Habits/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page, "/blog/detail");
    await assertNoInternalJargon(page, "/blog/detail");
    await capturePreview(page, "gate-d-blog-detail-desktop.png");

    // Draft blog post must return true 404
    const draftRes = await page.request.get("/blog/sample-draft-wellness-article");
    expect(draftRes.status()).toBe(404);

    // Public enquiries endpoint must NOT allow GET
    const enqGetRes = await page.request.get("/api/v1/enquiries");
    expect(enqGetRes.status()).toBe(405);

    // Dealership, Network Marketing, Careers & Policy pages
    await page.goto("/dealership", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /Dealership/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, "/dealership");
    await capturePreview(page, "gate-d-dealership-desktop.png");

    await page.goto("/network-marketing", { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { level: 1, name: /Network Marketing/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page, "/network-marketing");
    await capturePreview(page, "gate-d-network-marketing-desktop.png");

    await page.goto("/careers", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /Careers/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, "/careers");
    await capturePreview(page, "gate-d-careers-desktop.png");

    // All 5 policy routes load cleanly without invented legal terms
    for (const policyPath of [
      "/privacy-policy",
      "/terms",
      "/shipping-policy",
      "/cancellation-policy",
      "/refund-policy",
    ]) {
      await page.goto(policyPath, { waitUntil: "load" });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await assertNoHorizontalOverflow(page, policyPath);
      await assertNoInternalJargon(page, policyPath);
      if (policyPath === "/privacy-policy") {
        await capturePreview(page, "gate-d-policy-desktop.png");
      }
    }

    // Contact page screenshot + live General Enquiry submission
    await page.goto("/contact", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /Contact SASA Ayurveda/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, "/contact");
    await capturePreview(page, "gate-d-contact-desktop.png");

    await page.locator('input[name="fullName"]').fill("Priya Deshmukh");
    await page.locator('input[name="email"]').fill("priya.e2e@example.net");
    await page.locator('input[name="phone"]').fill("9876543210");
    await page.locator('input[name="subject"]').fill("Pack size inquiry");
    await page
      .locator('textarea[name="message"]')
      .fill("Hello, I would like to confirm pack sizes available for SASA Ayurveda formulations.");
    await page.locator('input[name="consentAccepted"]').check();
    await page.getByRole("button", { name: /Send Enquiry/i }).click();

    await expect(page.getByTestId("enquiry-confirmation")).toBeVisible();
    await expect(page.getByTestId("enquiry-reference-id")).toContainText("SASA-");

    expect(consoleErrors, "Unexpected console errors").toEqual([]);
    expect(pageErrors, "Unexpected page errors").toEqual([]);
  });

  test("2. Verifies registration with cart merge, account profile, addresses CRUD, password change, logout, open-redirect guard, and auth previews", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Unauthenticated /account redirects cleanly to /login
    await page.goto("/account", { waitUntil: "load" });
    await expect(page).toHaveURL(/\/login\?next=(%2F|\/)account/);

    // Capture clean auth pages (no secrets / no tokens)
    await assertNoHorizontalOverflow(page, "/login");
    await capturePreview(page, "gate-d-login-desktop.png");

    await page.goto("/forgot-password", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /Reset Password/i })).toBeVisible();
    await capturePreview(page, "gate-d-forgot-password-desktop.png");

    // Submit forgot-password for non-existent email and confirm uniform response
    await page.locator('input[name="email"]').fill("uniform.check@example.net");
    await page.getByRole("button", { name: /Send Reset Instructions/i }).click();
    await expect(page.getByTestId("forgot-password-submitted")).toBeVisible();

    // Reset password page (safe empty-token state for clean screenshot without exposing any token)
    await page.goto("/reset-password", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /Choose a New Password/i })).toBeVisible();
    await capturePreview(page, "gate-d-reset-password-desktop.png");

    // 2. Add product to anonymous cart first to verify automatic cart merge upon registration!
    await page.goto("/products/sasa-pil-preventer", { waitUntil: "load" });
    await page.getByTestId("pdp-add-to-cart").click();
    await expect(page.getByTestId("header-cart-count")).toHaveText("1");

    // 3. Register new synthetic customer
    await page.goto("/register", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: /Create Account/i })).toBeVisible();
    await capturePreview(page, "gate-d-register-desktop.png");

    const uniqueEmail = `e2e.customer.${Date.now()}@example.net`;
    await page.locator('input[name="name"]').fill("Aarav Patel");
    await page.locator('input[name="email"]').fill(uniqueEmail);
    await page.locator('input[name="mobile"]').fill("9876501234");
    await page.locator('input[name="password"]').fill("HerbalPass123");
    await page.locator('input[name="confirmPassword"]').fill("HerbalPass123");
    await page.locator('input[name="acceptPolicies"]').check();
    await page.getByRole("button", { name: /Create Account/i }).click();

    // Lands on /account with anonymous cart merged cleanly (count still 1!)
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole("heading", { level: 1, name: /Namaste, Aarav Patel/i })).toBeVisible();
    await expect(page.getByTestId("header-cart-count")).toHaveText("1");

    // Capture desktop /account preview (synthetic customer only)
    await capturePreview(page, "gate-d-account-desktop.png");

    // Update profile name
    await page.locator('input[name="name"]').fill("Aarav K. Patel");
    await page.getByRole("button", { name: /Save Profile Changes/i }).click();
    await expect(page.getByText(/Your personal details have been updated/i)).toBeVisible();

    // 4. Manage Addresses on /account/addresses
    await page.goto("/account/addresses", { waitUntil: "load" });
    await page.locator('input[name="label"]').fill("Home");
    await page.locator('input[name="recipientName"]').fill("Aarav K. Patel");
    await page.locator('input[name="phone"]').fill("9876501234");
    await page.locator('input[name="line1"]').fill("22 Gandhi Chowk, Main Road");
    await page.locator('input[name="city"]').fill("Kareli");
    await page.locator('select[name="state"]').selectOption("Madhya Pradesh");
    await page.locator('input[name="postalCode"]').fill("487221");
    await page.getByRole("button", { name: /Save Address/i }).click();
    await expect(page.getByTestId("address-card-487221")).toBeVisible();

    // Add second address & capture /account/addresses desktop preview
    await page.getByRole("button", { name: /Add New Address/i }).click();
    await page.locator('input[name="label"]').fill("Office");
    await page.locator('input[name="recipientName"]').fill("Aarav K. Patel");
    await page.locator('input[name="phone"]').fill("9876501234");
    await page.locator('input[name="line1"]').fill("108 Civil Lines");
    await page.locator('input[name="city"]').fill("Jabalpur");
    await page.locator('select[name="state"]').selectOption("Madhya Pradesh");
    await page.locator('input[name="postalCode"]').fill("482001");
    await page.getByRole("button", { name: /Save Address/i }).click();
    await expect(page.getByTestId("address-card-482001")).toBeVisible();

    await capturePreview(page, "gate-d-addresses-desktop.png");

    // Set second address as default, then delete first address
    await page
      .getByTestId("address-card-482001")
      .getByRole("button", { name: /Set as Default/i })
      .click();
    await expect(page.getByText(/Default delivery address updated/i)).toBeVisible();

    await page
      .getByTestId("address-card-487221")
      .getByRole("button", { name: /Delete/i })
      .click();
    await expect(page.getByTestId("address-card-487221")).toHaveCount(0);

    // 5. Capture mobile /account preview (390x844) while authenticated
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/account", { waitUntil: "load" });
    await assertNoHorizontalOverflow(page, "/account mobile 390");
    await capturePreview(page, "gate-d-account-mobile.png");

    // 6. Change password, sign out, and verify open-redirect protection on /login?next=https://evil.example
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('input[name="currentPassword"]').fill("HerbalPass123");
    await page.locator('input[name="newPassword"]').fill("NewHerbalPass456");
    await page.locator('input[name="confirmPassword"]').fill("NewHerbalPass456");
    await page.getByRole("button", { name: /Update Password/i }).click();
    await expect(page.getByText(/Password updated/i)).toBeVisible();

    await page.getByRole("button", { name: /Sign Out/i }).click();
    await expect(page).toHaveURL(/\/$/);

    // Open-redirect attempt MUST be neutralized back to /account
    await page.goto("/login?next=https://evil.example/phish", { waitUntil: "load" });
    await page.locator('input[name="email"]').fill(uniqueEmail);
    await page.locator('input[name="password"]').fill("NewHerbalPass456");
    await page.getByRole("button", { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/http:\/\/127\.0\.0\.1:3000\/account$/);

    expect(consoleErrors, "Unexpected console errors").toEqual([]);
    expect(pageErrors, "Unexpected page errors").toEqual([]);
  });

  test("3. Verifies 360px and 390px mobile responsiveness across Gate D routes and captures mobile previews", async ({
    page,
  }) => {
    // 360px compact mobile overflow audit
    await page.setViewportSize({ width: 360, height: 800 });
    for (const route of ["/", "/login", "/register", "/contact", "/faq", "/blog"]) {
      await page.goto(route, { waitUntil: "load" });
      await assertNoHorizontalOverflow(page, `${route} 360px`);
    }

    // 390x844 mobile screenshots
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/", { waitUntil: "load" });
    await assertNoHorizontalOverflow(page, "/ 390px");
    await capturePreview(page, "gate-d-homepage-cms-mobile.png");

    await page.goto("/contact", { waitUntil: "load" });
    await assertNoHorizontalOverflow(page, "/contact 390px");
    await capturePreview(page, "gate-d-contact-mobile.png");

    await page.goto("/blog", { waitUntil: "load" });
    await assertNoHorizontalOverflow(page, "/blog 390px");
    await capturePreview(page, "gate-d-blog-mobile.png");
  });
});
