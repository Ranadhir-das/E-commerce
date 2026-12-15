import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  "docs/project/design-previews/gate-b",
);

const VIEWPORTS = [
  { name: "1440px-desktop", width: 1440, height: 900 },
  { name: "1024px-laptop", width: 1024, height: 768 },
  { name: "768px-tablet", width: 768, height: 1024 },
  { name: "390px-mobile", width: 390, height: 844 },
  { name: "360px-mobile", width: 360, height: 800 },
] as const;

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test("API foundation health, RBAC rejection, preserved /how-it-works, and true HTTP 404", async ({
  request,
}) => {
  const health = await request.get("/api/v1/health");
  expect(health.status()).toBe(200);
  const healthJson = await health.json();
  expect(healthJson.success).toBe(true);
  expect(healthJson.data.service).toBe("sasa-ayurveda-ecommerce");

  const me = await request.get("/api/v1/auth/me");
  expect(me.status()).toBe(401);

  const admin = await request.get("/api/v1/admin/status");
  expect(admin.status()).toBe(401);

  const howItWorks = await request.get("/how-it-works");
  expect(howItWorks.status()).toBe(200);

  const missing = await request.get("/non-existent-gate-b-route");
  expect(missing.status()).toBe(404);
});

for (const vp of VIEWPORTS) {
  test(`Homepage responsive layout, console purity & screenshots at ${vp.name}`, async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: vp.width, height: vp.height });
    const response = await page.goto("/", { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);

    // Semantic landmarks & compliance safeguards
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("main#main-content")).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();
    expect(await page.locator("h1").count()).toBe(1);
    expect(await page.locator('[lang="hi"]').count()).toBeGreaterThan(0);

    // Ensure forbidden unverified legacy claims / dark patterns are NOT present
    const bodyText = await page.locator("body").innerText();
    for (const forbidden of [
      "राम बाण इलाज",
      "बवासीर",
      "ववासीर",
      "27 people viewing",
      "octor-formulated",
    ]) {
      expect(bodyText).not.toContain(forbidden);
    }

    // Zero horizontal overflow
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    // Verify WhatsApp floating CTA does NOT overlap the sticky header or hero primary CTA
    const overlapCheck = await page.evaluate(() => {
      const fab = document.querySelector('[data-testid="whatsapp-fab"]');
      const header = document.querySelector("header");
      if (!fab || !header) return { ok: false, reason: "Missing fab or header" };
      const f = fab.getBoundingClientRect();
      const h = header.getBoundingClientRect();
      const overlapsHeader = !(f.right < h.left || f.left > h.right || f.bottom < h.top || f.top > h.bottom);
      return {
        ok: !overlapsHeader && f.right <= window.innerWidth + 1 && f.bottom <= window.innerHeight + 1,
        overlapsHeader,
        fabRect: { top: Math.round(f.top), left: Math.round(f.left), right: Math.round(f.right), bottom: Math.round(f.bottom) },
      };
    });
    expect(overlapCheck.ok, JSON.stringify(overlapCheck)).toBe(true);

    // Capture full-page screenshot at every required viewport
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `${vp.name}-full.png`),
      fullPage: true,
    });

    // Capture above-the-fold hero + header screenshot
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `${vp.name}-hero-header.png`),
      fullPage: false,
    });

    // Capture desktop/mobile section close-ups
    if (vp.width === 1440 || vp.width === 390) {
      await page.locator("#featured-product").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `${vp.name}-product-presentation.png`),
        fullPage: false,
      });

      await page.locator("footer").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `${vp.name}-footer.png`),
        fullPage: false,
      });
    }

    // Mobile & tablet navigation drawer + keyboard Escape check
    if (vp.width <= 1024) {
      await page.evaluate(() => window.scrollTo(0, 0));
      const menuBtn = page.getByRole("button", { name: "Open navigation menu" });
      await expect(menuBtn).toBeVisible();
      await menuBtn.click();

      const drawer = page.locator("#mobile-nav-drawer");
      await expect(drawer).toBeVisible();

      if (vp.width === 390 || vp.width === 360 || vp.width === 768) {
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `${vp.name}-mobile-nav-open.png`),
          fullPage: false,
        });
      }

      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
    }

    expect(consoleErrors, `Console errors at ${vp.name}`).toEqual([]);
    expect(pageErrors, `Page errors at ${vp.name}`).toEqual([]);
  });
}

test("Keyboard navigation, skip link, and native dialog accessibility", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });

  // First Tab lands on skip link
  await page.keyboard.press("Tab");
  const focusedHref = await page.evaluate(
    () => document.activeElement?.getAttribute("href") ?? "",
  );
  expect(focusedHref).toBe("#main-content");

  // Open product preview native <dialog> via keyboard Enter and close with Escape
  const previewBtn = page.getByRole("button", { name: "Inspect Gate C Preview" });
  await previewBtn.focus();
  await page.keyboard.press("Enter");
  const modal = page.locator("dialog[open]");
  await expect(modal).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();

  // Navigate to preserved /how-it-works page
  await page.goto("/how-it-works", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "How SASA Ayurveda Formulations Support Everyday Care",
  );
});
