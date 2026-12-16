import { describe, expect, it } from "vitest";
import { EnvConfigError, parseServerEnv } from "@/config/env";
import { isSafeLinkHref, parseSafeMarkdown } from "@/lib/safe-markdown";
import { sanitizeSafeRedirectPath } from "@/lib/safe-redirect";
import { resolveClientIp } from "@/server/services/client-ip";
import {
  LocalSinkEmailTransport,
  NodemailerSmtpTransport,
} from "@/server/services/email.service";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  registerCustomerRequestSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from "@/server/validation/auth";
import { addressCreateSchema } from "@/server/validation/address";
import { enquiryCreateSchema } from "@/server/validation/content";
import * as enquiriesRoute from "@/app/api/v1/enquiries/route";

describe("Gate D Security, Safe Markdown, Redirect, Proxy IP, Email & Validation Unit Tests", () => {
  it("neutralizes XSS payloads, raw HTML, scripts, iframes, svgs, and unsafe link protocols in Markdown", () => {
    expect(isSafeLinkHref("/shop")).toBe(true);
    expect(isSafeLinkHref("https://sasaayurveda.com/about")).toBe(true);
    expect(isSafeLinkHref("mailto:sasaayurved@gmail.com")).toBe(true);
    expect(isSafeLinkHref("tel:+919685662123")).toBe(true);

    expect(isSafeLinkHref("javascript:alert(1)")).toBe(false);
    expect(isSafeLinkHref("JAVASCRIPT:alert(1)")).toBe(false);
    expect(isSafeLinkHref("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeLinkHref("vbscript:msgbox(1)")).toBe(false);
    expect(isSafeLinkHref("//evil.example/phish")).toBe(false);
    expect(isSafeLinkHref("/\\evil.example")).toBe(false);

    const maliciousMarkdown = [
      "## Safe Heading",
      "<script>alert('xss')</script>",
      "<iframe src='https://evil.example'></iframe>",
      "<svg onload='alert(1)'></svg>",
      "Click [Malicious Link](javascript:alert(1)) or [Safe Shop](/shop).",
    ].join("\n\n");

    const blocks = parseSafeMarkdown(maliciousMarkdown);
    const serialized = JSON.stringify(blocks);

    expect(serialized).not.toContain("<script");
    expect(serialized).not.toContain("<iframe");
    expect(serialized).not.toContain("<svg");
    expect(serialized).not.toContain("javascript:");

    // Safe link stays a link; malicious link downgrades to plain text
    const paraBlock = blocks.find((b) => b.type === "paragraph");
    expect(paraBlock?.type).toBe("paragraph");
    if (paraBlock?.type === "paragraph") {
      const links = paraBlock.tokens.filter((t) => t.type === "link");
      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({ type: "link", href: "/shop", label: "Safe Shop" });
    }
  });

  it("blocks open redirects while permitting safe single-slash internal paths", () => {
    expect(sanitizeSafeRedirectPath("/account")).toBe("/account");
    expect(sanitizeSafeRedirectPath("/account/addresses")).toBe("/account/addresses");
    expect(sanitizeSafeRedirectPath("/products/sasa-pil-preventer?ref=home")).toBe(
      "/products/sasa-pil-preventer?ref=home",
    );

    expect(sanitizeSafeRedirectPath("https://evil.example/login")).toBe("/account");
    expect(sanitizeSafeRedirectPath("http://evil.example")).toBe("/account");
    expect(sanitizeSafeRedirectPath("//evil.example/path")).toBe("/account");
    expect(sanitizeSafeRedirectPath("/\\evil.example")).toBe("/account");
    expect(sanitizeSafeRedirectPath("javascript:alert(1)")).toBe("/account");
    expect(sanitizeSafeRedirectPath("/login?next=/account")).toBe("/account");
    expect(sanitizeSafeRedirectPath("/register")).toBe("/account");
    expect(sanitizeSafeRedirectPath(null, "/shop")).toBe("/shop");
  });

  it("ignores spoofed proxy headers unless TRUST_PROXY_HEADERS is explicitly enabled", () => {
    const spoofedRequest = {
      headers: new Headers({
        "x-forwarded-for": "203.0.113.99, 10.0.0.1",
        "x-real-ip": "198.51.100.77",
      }),
    };

    expect(resolveClientIp(spoofedRequest, { TRUST_PROXY_HEADERS: false })).toBe(
      "direct",
    );
    expect(resolveClientIp(spoofedRequest, { TRUST_PROXY_HEADERS: true })).toBe(
      "203.0.113.99",
    );
  });

  it("refuses local file email sink in production and fails safely when SMTP is unconfigured", async () => {
    expect(() =>
      parseServerEnv({
        NODE_ENV: "production",
        APP_URL: "https://sasaayurveda.com",
        ALLOW_INSECURE_LOCAL_HTTP_COOKIE: "false",
        SMTP_DRIVER: "sink",
      }),
    ).toThrow(EnvConfigError);

    const prodEnvDefault = parseServerEnv({
      NODE_ENV: "production",
      APP_URL: "https://sasaayurveda.com",
      ALLOW_INSECURE_LOCAL_HTTP_COOKIE: "false",
    });
    expect(prodEnvDefault.SMTP_DRIVER).toBe("smtp");

    const sinkTransport = new LocalSinkEmailTransport({ nodeEnv: "production" });
    await expect(
      sinkTransport.send({
        to: "test@example.com",
        subject: "Test",
        text: "Body",
        html: "<p>Body</p>",
        category: "welcome",
      }),
    ).rejects.toThrow(/production/i);

    const unconfiguredSmtp = new NodemailerSmtpTransport({
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: 587,
      SMTP_SECURE: false,
      SMTP_USER: "orders@example.com",
      SMTP_PASS: "CHANGE_ME_SMTP_PASSWORD",
      SMTP_FROM_NAME: "SASA Ayurveda",
      SMTP_FROM_EMAIL: "orders@example.com",
    });
    expect(unconfiguredSmtp.isConfigured()).toBe(false);
    await expect(
      unconfiguredSmtp.send({
        to: "customer@example.net",
        subject: "Test",
        text: "Body",
        html: "<p>Body</p>",
        category: "password_reset",
      }),
    ).rejects.toThrow(/not configured/i);
  });

  it("enforces strict validation on registration, profile, password change, addresses, and enquiries", () => {
    // Registration rejects role escalation & mismatched password & missing policy consent
    expect(
      registerCustomerRequestSchema.safeParse({
        name: "Aarav Sharma",
        email: "aarav@example.net",
        mobile: "9876543210",
        password: "Password123",
        confirmPassword: "Password123",
        acceptPolicies: true,
        role: "ADMIN",
      }).success,
    ).toBe(false);

    expect(
      registerCustomerRequestSchema.safeParse({
        name: "Aarav Sharma",
        email: "aarav@example.net",
        mobile: "9876543210",
        password: "Password123",
        confirmPassword: "Different123",
        acceptPolicies: true,
      }).success,
    ).toBe(false);

    const validReg = registerCustomerRequestSchema.safeParse({
      name: "Aarav Sharma",
      email: "aarav@example.net",
      mobile: "9876543210",
      password: "Password123",
      confirmPassword: "Password123",
      acceptPolicies: true,
    });
    expect(validReg.success).toBe(true);
    if (validReg.success) {
      expect(validReg.data.mobile).toBe("+919876543210");
    }

    // Profile schema strictly rejects email, role, or status mutation
    expect(
      updateProfileSchema.safeParse({
        name: "Aarav",
        mobile: "+919876543210",
        email: "new@example.net",
      }).success,
    ).toBe(false);
    expect(
      updateProfileSchema.safeParse({
        name: "Aarav",
        mobile: "+919876543210",
        role: "ADMIN",
      }).success,
    ).toBe(false);

    // Forgot & reset password schemas
    expect(forgotPasswordSchema.safeParse({ email: "valid@example.net" }).success).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        token: "short",
        newPassword: "NewPassword123",
        confirmPassword: "NewPassword123",
      }).success,
    ).toBe(false);

    // Change password rejects identical current & new password
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "Password123",
        newPassword: "Password123",
        confirmPassword: "Password123",
      }).success,
    ).toBe(false);

    // Address PIN code & state validation
    expect(
      addressCreateSchema.safeParse({
        recipientName: "Aarav Sharma",
        phone: "9876543210",
        line1: "14 Station Road",
        city: "Kareli",
        state: "Madhya Pradesh",
        postalCode: "487221",
        country: "IN",
      }).success,
    ).toBe(true);

    expect(
      addressCreateSchema.safeParse({
        recipientName: "Aarav Sharma",
        phone: "9876543210",
        line1: "14 Station Road",
        city: "Kareli",
        state: "Madhya Pradesh",
        postalCode: "087221", // Leading zero invalid in India
        country: "IN",
      }).success,
    ).toBe(false);

    expect(
      addressCreateSchema.safeParse({
        recipientName: "Aarav Sharma",
        phone: "9876543210",
        line1: "14 Station Road",
        city: "Kareli",
        state: "Invalid State",
        postalCode: "487221",
        country: "IN",
      }).success,
    ).toBe(false);

    // Enquiries validation & write-only API route check
    expect(
      enquiryCreateSchema.safeParse({
        enquiryType: "DEALERSHIP",
        fullName: "Meera Verma",
        email: "meera@example.net",
        phone: "9876543210",
        city: "Jabalpur",
        state: "Madhya Pradesh",
        message: "Interested in regional retail dealership for Narsinghpur district.",
        consentAccepted: true,
      }).success,
    ).toBe(true);

    expect(
      enquiryCreateSchema.safeParse({
        enquiryType: "MLM_COMMISSION",
        fullName: "Meera Verma",
        email: "meera@example.net",
        phone: "9876543210",
        message: "Unsupported enquiry type test.",
        consentAccepted: true,
      }).success,
    ).toBe(false);

    // Confirm public enquiries endpoint exposes POST ONLY (never GET)
    expect(typeof enquiriesRoute.POST).toBe("function");
    expect("GET" in enquiriesRoute).toBe(false);
  });
});
