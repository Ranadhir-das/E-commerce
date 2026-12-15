import { describe, expect, it } from "vitest";
import {
  assertDedicatedTestDatabaseUrl,
  EnvConfigError,
  parseServerEnv,
} from "@/config/env";
import { buildSessionCookieOptions } from "@/server/auth/cookies";
import { verifyTrustedOrigin } from "@/server/auth/csrf";
import {
  calculateDiscountPercent,
  formatInrFromPaise,
  rupeesToPaise,
} from "@/lib/money";
import { POST as loginPost } from "@/app/api/v1/auth/login/route";
import { GET as meGet } from "@/app/api/v1/auth/me/route";
import { GET as adminStatusGet } from "@/app/api/v1/admin/status/route";

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Environment, Cookie Security, CSRF, Money, API Guards & WCAG Contrast", () => {
  it("enforces strict production security invariants in env parsing", () => {
    expect(() =>
      parseServerEnv({
        NODE_ENV: "production",
        APP_URL: "https://sasaayurveda.com",
        ALLOW_INSECURE_LOCAL_HTTP_COOKIE: "true",
      }),
    ).toThrow(EnvConfigError);

    expect(() =>
      parseServerEnv({
        NODE_ENV: "production",
        APP_URL: "http://sasaayurveda.com",
        ALLOW_INSECURE_LOCAL_HTTP_COOKIE: "false",
      }),
    ).toThrow(EnvConfigError);

    expect(() =>
      parseServerEnv({
        NODE_ENV: "test",
        APP_URL: "http://127.0.0.1:3000",
        NEXT_PUBLIC_ANALYTICS_ENABLED: "true",
      }),
    ).toThrow(EnvConfigError);

    const prodEnv = parseServerEnv({
      NODE_ENV: "production",
      APP_URL: "https://sasaayurveda.com",
      ALLOW_INSECURE_LOCAL_HTTP_COOKIE: "false",
    });
    const prodCookie = buildSessionCookieOptions(
      new Date(Date.now() + 86_400_000),
      prodEnv,
    );
    expect(prodCookie.httpOnly).toBe(true);
    expect(prodCookie.sameSite).toBe("lax");
    expect(prodCookie.secure).toBe(true);
  });

  it("refuses destructive test DB operations unless TEST_DATABASE_URL strictly targets local sasa_ayurveda_test", () => {
    expect(() => assertDedicatedTestDatabaseUrl(undefined)).toThrow(EnvConfigError);
    expect(() =>
      assertDedicatedTestDatabaseUrl(
        "postgresql://sasa:secret@127.0.0.1:5432/sasa_ayurveda_dev",
      ),
    ).toThrow(EnvConfigError);
    expect(() =>
      assertDedicatedTestDatabaseUrl(
        "postgresql://sasa:secret@prod-db.example.com:5432/sasa_ayurveda_test",
      ),
    ).toThrow(EnvConfigError);
    expect(() =>
      assertDedicatedTestDatabaseUrl(
        "postgresql://sasa:CHANGE_ME_LOCAL@127.0.0.1:5432/sasa_ayurveda_test",
      ),
    ).toThrow(EnvConfigError);

    const ok = assertDedicatedTestDatabaseUrl(
      "postgresql://sasa_app_test:realLocalPass99@127.0.0.1:5432/sasa_ayurveda_test",
    );
    expect(ok.pathname).toBe("/sasa_ayurveda_test");
  });

  it("enforces CSRF trusted-origin validation on mutating requests", () => {
    const appUrl = "http://127.0.0.1:3000";

    expect(
      verifyTrustedOrigin({ method: "GET", headers: new Headers() }, appUrl).allowed,
    ).toBe(true);

    expect(
      verifyTrustedOrigin(
        { method: "POST", headers: new Headers({ origin: "http://127.0.0.1:3000" }) },
        appUrl,
      ).allowed,
    ).toBe(true);

    expect(
      verifyTrustedOrigin(
        { method: "POST", headers: new Headers({ origin: "https://evil.example" }) },
        appUrl,
      ),
    ).toEqual({ allowed: false, reason: "ORIGIN_MISMATCH" });

    expect(
      verifyTrustedOrigin({ method: "POST", headers: new Headers() }, appUrl),
    ).toEqual({ allowed: false, reason: "MISSING_ORIGIN_AND_REFERER" });
  });

  it("rejects unauthorized and malformed API calls cleanly without leaking secrets or stack traces", async () => {
    const csrfRes = await loginPost(
      new Request("http://127.0.0.1:3000/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://attacker.invalid" },
        body: JSON.stringify({ email: "a@b.com", password: "Password123" }),
      }),
    );
    expect(csrfRes.status).toBe(403);
    const csrfJson = (await csrfRes.json()) as { success: boolean; error: { code: string } };
    expect(csrfJson.success).toBe(false);
    expect(csrfJson.error.code).toBe("CSRF_ORIGIN_REJECTED");

    const invalidRes = await loginPost(
      new Request("http://127.0.0.1:3000/api/v1/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://127.0.0.1:3000",
        },
        body: JSON.stringify({ email: "not-an-email", password: "" }),
      }),
    );
    expect(invalidRes.status).toBe(422);
    const invalidJson = (await invalidRes.json()) as {
      success: boolean;
      error: { code: string; fieldErrors?: Record<string, string[]> };
    };
    expect(invalidJson.error.code).toBe("VALIDATION_ERROR");
    expect(invalidJson.error.fieldErrors?.email).toBeDefined();

    const meRes = await meGet(new Request("http://127.0.0.1:3000/api/v1/auth/me"));
    expect(meRes.status).toBe(401);

    const adminRes = await adminStatusGet(
      new Request("http://127.0.0.1:3000/api/v1/admin/status"),
    );
    expect(adminRes.status).toBe(401);
  });

  it("handles integer paise monetary formatting and discount calculations accurately", () => {
    expect(rupeesToPaise(799)).toBe(79900);
    expect(formatInrFromPaise(79900)).toBe("₹799");
    expect(formatInrFromPaise(199950)).toBe("₹1,999.50");
    expect(calculateDiscountPercent(199900, 79900)).toBe(60);
    expect(calculateDiscountPercent(79900, 79900)).toBe(0);
  });

  it("verifies WCAG 2.1 AA (>= 4.5:1) contrast on all implemented foreground/background pairs", () => {
    const pairs: Array<{ label: string; fg: string; bg: string; min: number }> = [
      { label: "Charcoal on Warm Ivory", fg: "#292D28", bg: "#FBF9F4", min: 4.5 },
      { label: "Charcoal on Natural Cream", fg: "#292D28", bg: "#F4EFDF", min: 4.5 },
      { label: "Charcoal on White", fg: "#292D28", bg: "#FFFFFF", min: 4.5 },
      { label: "Muted Slate on Warm Ivory", fg: "#525951", bg: "#FBF9F4", min: 4.5 },
      { label: "Muted Slate on Natural Cream", fg: "#525951", bg: "#F4EFDF", min: 4.5 },
      { label: "Warm Ivory on Forest Green", fg: "#FBF9F4", bg: "#204A35", min: 4.5 },
      { label: "Warm Ivory on Deep Forest Footer", fg: "#FBF9F4", bg: "#173827", min: 4.5 },
      { label: "Footer Muted Sage on Deep Forest", fg: "#D2DCD6", bg: "#173827", min: 4.5 },
      { label: "Gold Accent Label on Deep Forest", fg: "#E6CB8E", bg: "#173827", min: 4.5 },
      { label: "Dark Gold Text on Warm Ivory", fg: "#73571E", bg: "#FBF9F4", min: 4.5 },
      { label: "Dark Gold Text on Natural Cream", fg: "#73571E", bg: "#F4EFDF", min: 4.5 },
      { label: "Herbal Text on Warm Ivory", fg: "#485A30", bg: "#FBF9F4", min: 4.5 },
      { label: "Herbal Text on Natural Cream", fg: "#485A30", bg: "#F4EFDF", min: 4.5 },
      { label: "Danger Text on Danger BG", fg: "#8F1919", bg: "#FDF0F0", min: 4.5 },
      { label: "Success Text on Success BG", fg: "#1D643D", bg: "#EDF7F1", min: 4.5 },
      { label: "Warning Text on Warning BG", fg: "#7A4107", bg: "#FDF5E7", min: 4.5 },
    ];

    for (const pair of pairs) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(
        ratio,
        `${pair.label} (${pair.fg} on ${pair.bg}) ratio=${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(pair.min);
    }
  });
});
