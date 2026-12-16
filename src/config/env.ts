import "server-only";
import { z } from "zod";

const booleanStringSchema = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0", ""])])
  .transform((val) => val === true || val === "true" || val === "1");

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://127.0.0.1:3000"),
  STORE_TIMEZONE: z.string().min(1).default("Asia/Kolkata"),
  DATABASE_URL: z.string().min(1).optional(),
  DIRECT_DATABASE_URL: z.string().min(1).optional(),
  TEST_DATABASE_URL: z.string().min(1).optional(),
  TEST_DIRECT_DATABASE_URL: z.string().min(1).optional(),
  SESSION_COOKIE_NAME: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{3,64}$/, "Invalid session cookie name")
    .default("sasa_session"),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(14),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  ALLOW_INSECURE_LOCAL_HTTP_COOKIE: booleanStringSchema.default(false),
  TRUST_PROXY_HEADERS: booleanStringSchema.default(false),
  INTERNAL_JOB_SECRET: z.string().min(32).optional(),
  MEDIA_STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  MEDIA_LOCAL_DIR: z.string().min(1).default("./uploads"),
  RAZORPAY_MODE: z.enum(["test", "live"]).default("test"),
  RAZORPAY_KEY_ID: z.string().optional().default(""),
  RAZORPAY_KEY_SECRET: z.string().optional().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(""),
  SMTP_DRIVER: z.enum(["sink", "smtp"]).optional(),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: booleanStringSchema.default(false),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM_NAME: z.string().optional().default("SASA Ayurveda"),
  SMTP_FROM_EMAIL: z.string().optional().default(""),
  EMAIL_SINK_DIR: z.string().min(1).default("./.local/mail-sink"),
  NEXT_PUBLIC_ANALYTICS_ENABLED: booleanStringSchema.default(false),
  NEXT_PUBLIC_GA4_ID: z.string().optional().default(""),
  NEXT_PUBLIC_GOOGLE_ADS_ID: z.string().optional().default(""),
  NEXT_PUBLIC_META_PIXEL_ID: z.string().optional().default(""),
});

export type ServerEnv = Omit<z.infer<typeof serverEnvSchema>, "SMTP_DRIVER"> & {
  SMTP_DRIVER: "sink" | "smtp";
};

export class EnvConfigError extends Error {
  public readonly issues: string[];

  constructor(message: string, issues: string[] = []) {
    super(message);
    this.name = "EnvConfigError";
    this.issues = issues;
  }
}

export function parseServerEnv(
  raw: Record<string, string | undefined> = process.env,
): ServerEnv {
  const result = serverEnvSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map(
      (issue) => `${issue.path.join(".") || "env"}: ${issue.message}`,
    );
    throw new EnvConfigError("Invalid server environment configuration.", issues);
  }

  const rawParsed = result.data;
  const resolvedSmtpDriver: "sink" | "smtp" =
    rawParsed.SMTP_DRIVER ?? (rawParsed.NODE_ENV === "production" ? "smtp" : "sink");
  const parsed: ServerEnv = {
    ...rawParsed,
    SMTP_DRIVER: resolvedSmtpDriver,
  };

  // Enforce production cookie & transport security invariants:
  // Never allow insecure local HTTP cookie overrides, local mail sink, or non-HTTPS APP_URL in production.
  if (parsed.NODE_ENV === "production") {
    if (parsed.ALLOW_INSECURE_LOCAL_HTTP_COOKIE) {
      throw new EnvConfigError(
        "ALLOW_INSECURE_LOCAL_HTTP_COOKIE must NEVER be enabled in production.",
        ["ALLOW_INSECURE_LOCAL_HTTP_COOKIE: forbidden in production"],
      );
    }
    if (!parsed.APP_URL.startsWith("https://")) {
      throw new EnvConfigError(
        "Production APP_URL must use HTTPS.",
        ["APP_URL: must begin with https:// in production"],
      );
    }
    if (rawParsed.SMTP_DRIVER === "sink") {
      throw new EnvConfigError(
        "SMTP_DRIVER='sink' is forbidden in production; configure SMTP_DRIVER='smtp'.",
        ["SMTP_DRIVER: local file sink cannot be used in production"],
      );
    }
  } else if (parsed.ALLOW_INSECURE_LOCAL_HTTP_COOKIE) {
    const url = new URL(parsed.APP_URL);
    const isLocalHost =
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "::1";
    if (!isLocalHost) {
      throw new EnvConfigError(
        "ALLOW_INSECURE_LOCAL_HTTP_COOKIE is permitted only for localhost/127.0.0.1 APP_URL.",
        ["APP_URL: non-localhost host cannot use insecure local HTTP cookies"],
      );
    }
  }

  // Never activate live Razorpay payments outside production
  if (parsed.NODE_ENV !== "production" && parsed.RAZORPAY_MODE === "live") {
    throw new EnvConfigError(
      "RAZORPAY_MODE='live' is strictly forbidden outside NODE_ENV=production.",
      ["RAZORPAY_MODE: must remain 'test' in development and test environments"],
    );
  }

  // Never activate production analytics in test or development unless explicitly intended
  if (parsed.NODE_ENV === "test" && parsed.NEXT_PUBLIC_ANALYTICS_ENABLED) {
    throw new EnvConfigError(
      "Analytics must remain disabled in NODE_ENV=test.",
      ["NEXT_PUBLIC_ANALYTICS_ENABLED: must be false in test environment"],
    );
  }

  return parsed;
}

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (!cachedEnv) {
    cachedEnv = parseServerEnv(process.env);
  }
  return cachedEnv;
}

export function resetServerEnvCacheForTests(): void {
  cachedEnv = null;
}

/**
 * Guard invoked before any automated integration test executes schema/data cleanup.
 * Prevents tests from ever touching development, staging, production, or unrelated DBs.
 */
export function assertDedicatedTestDatabaseUrl(
  databaseUrl: string | undefined,
): URL {
  if (!databaseUrl) {
    throw new EnvConfigError(
      "TEST_DATABASE_URL is not configured; refusing to run database integration tests.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new EnvConfigError("TEST_DATABASE_URL is not a valid URL.");
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new EnvConfigError("TEST_DATABASE_URL must use the postgresql:// protocol.");
  }

  const allowedHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  if (!allowedHosts.has(parsed.hostname)) {
    throw new EnvConfigError(
      `TEST_DATABASE_URL host '${parsed.hostname}' is not local; refusing destructive test cleanup.`,
    );
  }

  const dbName = parsed.pathname.replace(/^\//, "");
  if (dbName !== "sasa_ayurveda_test") {
    throw new EnvConfigError(
      `TEST_DATABASE_URL targets '${dbName}' instead of dedicated 'sasa_ayurveda_test'; refusing test execution.`,
    );
  }

  if (parsed.password.includes("CHANGE_ME")) {
    throw new EnvConfigError(
      "TEST_DATABASE_URL still uses placeholder password; provide real local test role credentials.",
    );
  }

  return parsed;
}
