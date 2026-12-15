import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  "docs/project/design-previews/gate-c",
);

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test("Gate C — Database-driven Homepage, Shop, Category, Filters, Pagination & Screenshots", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => pageErrors.push(e.message));

  // 1. Homepage (Desktop 1440px)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/", { waitUntil: "load" });
  await expect(page.getByTestId("product-card").first()).toBeVisible();
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "01-homepage-desktop.png"),
    fullPage: true,
    caret: "initial",
  });

  // 2. Shop page (Desktop 1440px) + Pagination + Sorting + Search
  await page.goto("/shop", { waitUntil: "load" });
  await expect(page.getByTestId("catalogue-count")).toContainText("Showing 1–9 of 12");
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "02-shop-desktop.png"),
    fullPage: true,
    caret: "initial",
  });

  // Pagination page 2
  await page.goto("/shop?page=2", { waitUntil: "load" });
  await expect(page.getByTestId("catalogue-count")).toContainText("Showing 10–12 of 12");

  // Search matching & empty state
  await page.goto("/shop?q=Triphala", { waitUntil: "load" });
  await expect(page.getByTestId("product-card")).toHaveCount(1);

  await page.goto("/shop?q=NonExistentHerbXYZ", { waitUntil: "load" });
  await expect(page.getByText("No matching formulations found")).toBeVisible();

  // 3. Category page (Desktop 1440px)
  await page.goto("/categories/digestive-care", { waitUntil: "load" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Digestive Care");
  await expect(page.getByTestId("product-card")).toHaveCount(3);
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "03-category-desktop.png"),
    fullPage: true,
    caret: "initial",
  });

  // 4. Unpublished & unknown product slugs return true HTTP 404
  const draftRes = await page.request.get("/products/sample-unpublished-draft-item");
  expect(draftRes.status()).toBe(404);
  const archRes = await page.request.get("/products/sample-archived-legacy-item");
  expect(archRes.status()).toBe(404);
  const badCatRes = await page.request.get("/categories/unknown-category-xyz");
  expect(badCatRes.status()).toBe(404);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("Gate C — Product Detail, Variant Switching, Out-of-Stock, Cart Persistence & Coupons", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  let expectIntentional400 = false;
  page.on("console", (m) => {
    if (m.type() === "error") {
      const text = m.text();
      if (expectIntentional400 && text.includes("status of 400")) {
        return;
      }
      consoleErrors.push(text);
    }
  });

  await page.setViewportSize({ width: 1440, height: 900 });

  // 1. Empty cart screenshot first
  await page.goto("/cart", { waitUntil: "load" });
  await expect(page.getByTestId("empty-cart-state")).toBeVisible();
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "07-empty-cart-desktop.png"),
    fullPage: false,
    caret: "initial",
  });

  // 2. Out-of-stock product detail page
  await page.goto("/products/sample-seasonal-reserve-blend", { waitUntil: "load" });
  await expect(page.getByTestId("pdp-stock-status")).toContainText("Out of Stock");
  await expect(page.getByTestId("pdp-add-to-cart")).toBeDisabled();
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "08-out-of-stock-product-desktop.png"),
    fullPage: true,
    caret: "initial",
  });

  // 3. Multi-variant PDP + variant switching + Add to Bag
  await page.goto("/products/sample-ashwagandha-root-capsules", {
    waitUntil: "load",
  });
  await expect(page.getByTestId("pdp-selling-price")).toContainText("₹549");
  await expect(page.getByTestId("pdp-sku")).toContainText("DEMO-ASHW-60C");
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "04-product-detail-desktop.png"),
    fullPage: true,
    caret: "initial",
  });

  // Switch to out-of-stock 120-caps variant -> button disables cleanly
  await page.getByTestId("variant-option-DEMO-ASHW-120C").click();
  await expect(page.getByTestId("pdp-selling-price")).toContainText("₹999");
  await expect(page.getByTestId("pdp-stock-status")).toContainText("Out of Stock");
  await expect(page.getByTestId("pdp-add-to-cart")).toBeDisabled();

  // Switch to Twin Routine Combo -> price & combo state update -> capture variant selection screenshot
  await page.getByTestId("variant-option-DEMO-ASHW-DUO").click();
  await expect(page.getByTestId("pdp-selling-price")).toContainText("₹989");
  await expect(page.getByTestId("pdp-sku")).toContainText("DEMO-ASHW-DUO");
  await expect(page.getByTestId("pdp-add-to-cart")).toBeEnabled();
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "05-product-variant-selected-desktop.png"),
    fullPage: false,
    caret: "initial",
  });

  // Add Twin Routine Combo to bag
  await page.getByTestId("pdp-add-to-cart").click();
  await expect(page.locator("#storefront-cart-drawer[open]")).toBeVisible();
  await expect(page.getByTestId("header-cart-count")).toContainText("1");

  // Reload page to verify persistent anonymous cart survives browser reload!
  await page.reload({ waitUntil: "load" });
  await expect(page.getByTestId("header-cart-count")).toContainText("1");

  // Visit /cart -> test invalid coupon error then valid WELCOME10 coupon
  await page.goto("/cart", { waitUntil: "load" });
  await expect(page.getByTestId("cart-populated")).toBeVisible();

  expectIntentional400 = true;
  await page.fill("#cart-coupon-input", "EXPIRED20");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText(/has expired/i)).toBeVisible();
  expectIntentional400 = false;

  await page.fill("#cart-coupon-input", "WELCOME10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByTestId("cart-coupon-discount")).toContainText("₹98.90");
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "06-shopping-cart-desktop.png"),
    fullPage: true,
    caret: "initial",
  });

  // 4. Wishlist unauthenticated sign-in gate screenshot
  await page.goto("/wishlist", { waitUntil: "load" });
  await expect(page.getByTestId("wishlist-auth-required")).toBeVisible();
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "09-wishlist-desktop.png"),
    fullPage: false,
    caret: "initial",
  });

  expect(consoleErrors).toEqual([]);
});

test("Gate C — Mobile 390px Layouts, Navigation Drawer & Mobile Filter Drawer Screenshots", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });

  await page.setViewportSize({ width: 390, height: 844 });

  // Mobile Homepage
  await page.goto("/", { waitUntil: "load" });
  const homeOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  );
  expect(homeOverflow).toBe(true);
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "10-homepage-mobile-390px.png"),
    fullPage: true,
    caret: "initial",
  });

  // Mobile Navigation Drawer
  await page.getByRole("button", { name: "Open navigation menu" }).click();
  await expect(page.locator("#mobile-nav-drawer[open]")).toBeVisible();
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "11-mobile-nav-390px.png"),
    fullPage: false,
    caret: "initial",
  });
  await page.keyboard.press("Escape");

  // Mobile Shop + Mobile Filter Drawer
  await page.goto("/shop", { waitUntil: "load" });
  const shopOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  );
  expect(shopOverflow).toBe(true);
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "12-shop-mobile-390px.png"),
    fullPage: true,
    caret: "initial",
  });

  await page.getByTestId("mobile-filters-trigger").click();
  await expect(page.locator("#mobile-catalogue-filters[open]")).toBeVisible();
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "13-mobile-filters-390px.png"),
    fullPage: false,
    caret: "initial",
  });
  await page.keyboard.press("Escape");

  // Mobile Product Detail
  await page.goto("/products/sasa-pil-preventer", { waitUntil: "load" });
  const pdpOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  );
  expect(pdpOverflow).toBe(true);
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "14-product-detail-mobile-390px.png"),
    fullPage: true,
    caret: "initial",
  });

  expect(consoleErrors).toEqual([]);
});
