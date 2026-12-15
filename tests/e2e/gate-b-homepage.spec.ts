import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "1440px-desktop", width: 1440, height: 900 },
  { name: "1024px-laptop", width: 1024, height: 768 },
  { name: "768px-tablet", width: 768, height: 1024 },
  { name: "390px-mobile", width: 390, height: 844 },
  { name: "360px-mobile", width: 360, height: 800 },
] as const;

test("Gate B Regression — API foundation health, RBAC rejection, preserved /how-it-works, and true HTTP 404", async ({
  request,
}) => {
  const health = await request.get("/api/v1/health");
  expect(health.status()).toBe(200);
  const healthJson = await health.json();
  expect(healthJson.success).toBe(true);
  expect(healthJson.data.service).toBe("sasa-ayurveda-ecommerce");
  expect(healthJson.data.database).toBe("connected");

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
  test(`Gate B Regression — Responsive layout, console purity, WhatsApp clearance & zero dev jargon at ${vp.name}`, async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: vp.width, height: vp.height });
    const response = await page.goto("/", { waitUntil: "load" });
    expect(response?.status()).toBe(200);

    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("main#main-content")).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();
    expect(await page.locator("h1").count()).toBe(1);
    expect(await page.locator('[lang="hi"]').count()).toBeGreaterThan(0);

    // Ensure forbidden legacy claims AND internal development jargon never appear on public pages
    const bodyText = await page.locator("body").innerText();
    for (const forbidden of [
      "राम बाण इलाज",
      "बवासीर",
      "ववासीर",
      "27 people viewing",
      "octor-formulated",
      "Gate A",
      "Gate B",
      "Gate C",
      "Gate D",
      "migration verification",
    ]) {
      expect(bodyText).not.toContain(forbidden);
    }

    // Zero horizontal overflow
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    // WhatsApp floating CTA does NOT overlap sticky header or viewport edges
    const overlapCheck = await page.evaluate(() => {
      const fab = document.querySelector('[data-testid="whatsapp-fab"]');
      const header = document.querySelector("header");
      if (!fab || !header) return { ok: false, reason: "Missing fab or header" };
      const f = fab.getBoundingClientRect();
      const h = header.getBoundingClientRect();
      const overlapsHeader = !(
        f.right < h.left ||
        f.left > h.right ||
        f.bottom < h.top ||
        f.top > h.bottom
      );
      return {
        ok:
          !overlapsHeader &&
          f.right <= window.innerWidth + 1 &&
          f.bottom <= window.innerHeight + 1,
        overlapsHeader,
      };
    });
    expect(overlapCheck.ok, JSON.stringify(overlapCheck)).toBe(true);

    // Mobile/tablet drawer open & Escape dismiss
    if (vp.width <= 1024) {
      await page.evaluate(() => window.scrollTo(0, 0));
      const menuBtn = page.getByRole("button", { name: "Open navigation menu" });
      await expect(menuBtn).toBeVisible();
      await menuBtn.click();

      const drawer = page.locator("#mobile-nav-drawer");
      await expect(drawer).toBeVisible();

      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
    }

    expect(consoleErrors, `Console errors at ${vp.name}`).toEqual([]);
    expect(pageErrors, `Page errors at ${vp.name}`).toEqual([]);
  });
}

test("Gate B Regression — Keyboard navigation, skip link, native dialog & /how-it-works", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/", { waitUntil: "load" });

  // First Tab lands on skip link
  await page.keyboard.press("Tab");
  const focusedHref = await page.evaluate(
    () => document.activeElement?.getAttribute("href") ?? "",
  );
  expect(focusedHref).toBe("#main-content");

  // Open Cart native <dialog> drawer via keyboard Enter and dismiss via Escape
  const cartBtn = page.getByTestId("header-cart-button");
  await cartBtn.focus();
  await page.keyboard.press("Enter");
  const modal = page.locator("#storefront-cart-drawer[open]");
  await expect(modal).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();

  // Navigate to preserved /how-it-works page (no dev jargon)
  await page.goto("/how-it-works", { waitUntil: "load" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "How SASA Ayurveda Formulations Support Everyday Care",
  );
  const text = await page.locator("body").innerText();
  expect(text).not.toContain("Gate A");
  expect(text).not.toContain("Gate D");
});
