import "server-only";
import crypto from "node:crypto";
import { getServerEnv, type ServerEnv } from "@/config/env";
import { DomainError } from "@/server/services/domain-errors";

export type PaymentProviderMode = "razorpay_test" | "razorpay_live" | "local_sandbox_mock";

export interface ProviderCreateOrderInput {
  amountPaise: number;
  currency: "INR";
  receipt: string;
  notes?: Record<string, string>;
}

export interface ProviderCreateOrderResult {
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  status: string;
}

export interface ProviderPaymentDetails {
  providerPaymentId: string;
  providerOrderId: string | null;
  amountPaise: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "failed" | "refunded";
}

export interface PaymentProviderAdapter {
  readonly mode: PaymentProviderMode;
  getPublicKeyId(): string;
  createOrder(input: ProviderCreateOrderInput): Promise<ProviderCreateOrderResult>;
  fetchPayment(providerPaymentId: string): Promise<ProviderPaymentDetails>;
  verifyCheckoutSignature(input: {
    providerOrderId: string;
    providerPaymentId: string;
    signature: string;
  }): boolean;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
}

export function isPlaceholderPaymentSecret(value: string | undefined | null): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (trimmed.length === 0) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower.includes("change_me") ||
    lower.includes("placeholder") ||
    lower === "rzp_test_xxx" ||
    lower === "test_secret"
  );
}

function timingSafeHexEquals(expectedHex: string, actualHex: string): boolean {
  const normExpected = expectedHex.trim().toLowerCase();
  const normActual = actualHex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(normExpected) || !/^[0-9a-f]+$/.test(normActual)) {
    return false;
  }
  if (normExpected.length !== normActual.length) {
    return false;
  }
  const a = Buffer.from(normExpected, "hex");
  const b = Buffer.from(normActual, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Computes Razorpay Checkout HMAC-SHA256 signature:
 * HMAC_SHA256(key_secret, `${providerOrderId}|${providerPaymentId}`)
 */
export function computeRazorpayCheckoutSignature(input: {
  providerOrderId: string;
  providerPaymentId: string;
  keySecret: string;
}): string {
  return crypto
    .createHmac("sha256", input.keySecret)
    .update(`${input.providerOrderId}|${input.providerPaymentId}`, "utf8")
    .digest("hex");
}

export function verifyRazorpayCheckoutSignature(input: {
  providerOrderId: string;
  providerPaymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  if (!input.providerOrderId || !input.providerPaymentId || !input.signature || !input.keySecret) {
    return false;
  }
  const expected = computeRazorpayCheckoutSignature({
    providerOrderId: input.providerOrderId,
    providerPaymentId: input.providerPaymentId,
    keySecret: input.keySecret,
  });
  return timingSafeHexEquals(expected, input.signature);
}

/**
 * Computes Razorpay Webhook HMAC-SHA256 signature over the EXACT raw UTF-8 body.
 */
export function computeRazorpayWebhookSignature(
  rawBody: string,
  webhookSecret: string,
): string {
  return crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody, "utf8")
    .digest("hex");
}

export function verifyRazorpayWebhookSignature(input: {
  rawBody: string;
  signature: string | null | undefined;
  webhookSecret: string;
}): boolean {
  if (!input.rawBody || !input.signature || !input.webhookSecret) {
    return false;
  }
  const expected = computeRazorpayWebhookSignature(
    input.rawBody,
    input.webhookSecret,
  );
  return timingSafeHexEquals(expected, input.signature);
}

/**
 * Official Razorpay REST v1 HTTPS provider adapter using Node 24 native `fetch`.
 * Enforces test-mode safety: refuses `rzp_live_*` keys unless explicitly running
 * in `NODE_ENV=production` with `RAZORPAY_MODE=live`.
 */
export class RazorpayHttpProviderAdapter implements PaymentProviderAdapter {
  public readonly mode: PaymentProviderMode;
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;
  private readonly apiBaseUrl: string;

  constructor(config: {
    keyId: string;
    keySecret: string;
    webhookSecret: string;
    razorpayMode: "test" | "live";
    nodeEnv: "development" | "test" | "production";
    apiBaseUrl?: string;
  }) {
    if (
      config.keyId.startsWith("rzp_live_") &&
      (config.nodeEnv !== "production" || config.razorpayMode !== "live")
    ) {
      throw new DomainError(
        503,
        "LIVE_PAYMENT_KEY_FORBIDDEN",
        "Live Razorpay keys cannot be used in local development or testing environments.",
      );
    }
    this.keyId = config.keyId;
    this.keySecret = config.keySecret;
    this.webhookSecret = config.webhookSecret;
    this.mode = config.razorpayMode === "live" ? "razorpay_live" : "razorpay_test";
    this.apiBaseUrl = (config.apiBaseUrl ?? "https://api.razorpay.com/v1").replace(/\/$/, "");
  }

  getPublicKeyId(): string {
    return this.keyId;
  }

  private get authHeader(): string {
    return `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`, "utf8").toString("base64")}`;
  }

  async createOrder(
    input: ProviderCreateOrderInput,
  ): Promise<ProviderCreateOrderResult> {
    const response = await fetch(`${this.apiBaseUrl}/orders`, {
      method: "POST",
      headers: {
        Authorization: this.authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: input.currency,
        receipt: input.receipt.slice(0, 40),
        notes: input.notes ?? {},
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!response.ok) {
      throw new DomainError(
        502,
        "PAYMENT_PROVIDER_ERROR",
        "Unable to initialize payment order with Razorpay. Please try again shortly.",
      );
    }

    const data = (await response.json()) as {
      id: string;
      amount: number;
      currency: string;
      status: string;
    };

    return {
      providerOrderId: data.id,
      amountPaise: Number(data.amount),
      currency: String(data.currency || "INR"),
      status: String(data.status || "created"),
    };
  }

  async fetchPayment(providerPaymentId: string): Promise<ProviderPaymentDetails> {
    const response = await fetch(
      `${this.apiBaseUrl}/payments/${encodeURIComponent(providerPaymentId)}`,
      {
        method: "GET",
        headers: { Authorization: this.authHeader },
        signal: AbortSignal.timeout(12_000),
      },
    );

    if (!response.ok) {
      throw new DomainError(
        502,
        "PAYMENT_PROVIDER_ERROR",
        "Unable to verify payment status with Razorpay.",
      );
    }

    const data = (await response.json()) as {
      id: string;
      order_id?: string | null;
      amount: number;
      currency: string;
      status: string;
    };

    const allowedStatuses = new Set([
      "created",
      "authorized",
      "captured",
      "failed",
      "refunded",
    ]);
    const normalizedStatus = allowedStatuses.has(data.status)
      ? (data.status as ProviderPaymentDetails["status"])
      : "created";

    return {
      providerPaymentId: data.id,
      providerOrderId: data.order_id ?? null,
      amountPaise: Number(data.amount),
      currency: String(data.currency || "INR"),
      status: normalizedStatus,
    };
  }

  verifyCheckoutSignature(input: {
    providerOrderId: string;
    providerPaymentId: string;
    signature: string;
  }): boolean {
    return verifyRazorpayCheckoutSignature({
      providerOrderId: input.providerOrderId,
      providerPaymentId: input.providerPaymentId,
      signature: input.signature,
      keySecret: this.keySecret,
    });
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    if (isPlaceholderPaymentSecret(this.webhookSecret)) {
      return false;
    }
    return verifyRazorpayWebhookSignature({
      rawBody,
      signature,
      webhookSecret: this.webhookSecret,
    });
  }
}

/**
 * Local-only non-production sandbox payment provider used ONLY when real Razorpay
 * Test Mode credentials (DEP-12) have not yet been supplied in `.env`.
 *
 * STRICT SAFEGUARDS:
 * - Refuses to initialize or execute when `NODE_ENV === "production"`.
 * - Exercises the EXACT same HMAC-SHA256 signature verification, webhook validation,
 *   stock reservation/commit, and invoice code paths as Razorpay Test Mode.
 * - Explicitly reports `mode: "local_sandbox_mock"` so neither UI nor reports ever
 *   misrepresent sandbox testing as live Razorpay API verification.
 */
export const LOCAL_SANDBOX_KEY_ID = "rzp_test_local_sandbox_mock";
const DEFAULT_LOCAL_SANDBOX_KEY_SECRET = "sasa_local_nonprod_sandbox_key_secret_v1";
const DEFAULT_LOCAL_SANDBOX_WEBHOOK_SECRET =
  "sasa_local_nonprod_sandbox_webhook_secret_v1";

export class LocalSandboxMockPaymentProvider implements PaymentProviderAdapter {
  public readonly mode = "local_sandbox_mock" as const;
  private readonly keySecret: string;
  private readonly webhookSecret: string;
  private readonly orders = new Map<
    string,
    { amountPaise: number; currency: string; receipt: string }
  >();
  private readonly payments = new Map<string, ProviderPaymentDetails>();

  constructor(options?: {
    nodeEnv?: string;
    keySecret?: string;
    webhookSecret?: string;
  }) {
    const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? "development";
    if (nodeEnv === "production") {
      throw new DomainError(
        503,
        "SANDBOX_PAYMENT_FORBIDDEN_IN_PRODUCTION",
        "Local sandbox payment provider is strictly disabled in production.",
      );
    }
    this.keySecret = options?.keySecret ?? DEFAULT_LOCAL_SANDBOX_KEY_SECRET;
    this.webhookSecret =
      options?.webhookSecret ?? DEFAULT_LOCAL_SANDBOX_WEBHOOK_SECRET;
  }

  getPublicKeyId(): string {
    return LOCAL_SANDBOX_KEY_ID;
  }

  async createOrder(
    input: ProviderCreateOrderInput,
  ): Promise<ProviderCreateOrderResult> {
    const providerOrderId = `order_mock_${crypto.randomBytes(8).toString("hex")}`;
    this.orders.set(providerOrderId, {
      amountPaise: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt,
    });
    return {
      providerOrderId,
      amountPaise: input.amountPaise,
      currency: input.currency,
      status: "created",
    };
  }

  /**
   * Generates a valid signed local sandbox payment payload for local QA / Playwright E2E
   * without exposing any real production credentials.
   */
  buildLocalSandboxCaptureFixture(input: {
    providerOrderId: string;
    amountPaise: number;
    status?: "captured" | "authorized" | "failed";
  }): {
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  } {
    const suffix = input.status === "authorized" ? "auth" : input.status === "failed" ? "fail" : "cap";
    const providerPaymentId = `pay_mock_${suffix}_${crypto.randomBytes(6).toString("hex")}`;
    this.payments.set(providerPaymentId, {
      providerPaymentId,
      providerOrderId: input.providerOrderId,
      amountPaise: input.amountPaise,
      currency: "INR",
      status: input.status ?? "captured",
    });
    const providerSignature = computeRazorpayCheckoutSignature({
      providerOrderId: input.providerOrderId,
      providerPaymentId,
      keySecret: this.keySecret,
    });
    return {
      providerOrderId: input.providerOrderId,
      providerPaymentId,
      providerSignature,
    };
  }

  signSandboxWebhook(rawBody: string): string {
    return computeRazorpayWebhookSignature(rawBody, this.webhookSecret);
  }

  async fetchPayment(providerPaymentId: string): Promise<ProviderPaymentDetails> {
    const known = this.payments.get(providerPaymentId);
    if (known) return known;

    // Derive deterministic status from local mock payment ID prefix across hot reloads/processes
    const status: ProviderPaymentDetails["status"] = providerPaymentId.startsWith(
      "pay_mock_auth_",
    )
      ? "authorized"
      : providerPaymentId.startsWith("pay_mock_fail_")
        ? "failed"
        : "captured";

    return {
      providerPaymentId,
      providerOrderId: null,
      amountPaise: -1, // Sentinel: service compares against persisted Payment row amount when stateless
      currency: "INR",
      status,
    };
  }

  verifyCheckoutSignature(input: {
    providerOrderId: string;
    providerPaymentId: string;
    signature: string;
  }): boolean {
    return verifyRazorpayCheckoutSignature({
      providerOrderId: input.providerOrderId,
      providerPaymentId: input.providerPaymentId,
      signature: input.signature,
      keySecret: this.keySecret,
    });
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    return verifyRazorpayWebhookSignature({
      rawBody,
      signature,
      webhookSecret: this.webhookSecret,
    });
  }
}

let cachedSandboxProvider: LocalSandboxMockPaymentProvider | null = null;

export function resolvePaymentProviderFromEnv(
  env: ServerEnv = getServerEnv(),
): PaymentProviderAdapter {
  const hasRealKeyId = !isPlaceholderPaymentSecret(env.RAZORPAY_KEY_ID);
  const hasRealSecret = !isPlaceholderPaymentSecret(env.RAZORPAY_KEY_SECRET);

  if (hasRealKeyId && hasRealSecret) {
    return new RazorpayHttpProviderAdapter({
      keyId: env.RAZORPAY_KEY_ID,
      keySecret: env.RAZORPAY_KEY_SECRET,
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
      razorpayMode: env.RAZORPAY_MODE,
      nodeEnv: env.NODE_ENV,
    });
  }

  if (env.NODE_ENV === "production") {
    throw new DomainError(
      503,
      "PAYMENT_GATEWAY_NOT_CONFIGURED",
      "Online payment gateway credentials are not configured for production.",
    );
  }

  if (!cachedSandboxProvider) {
    cachedSandboxProvider = new LocalSandboxMockPaymentProvider({
      nodeEnv: env.NODE_ENV,
    });
  }
  return cachedSandboxProvider;
}
