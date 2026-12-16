import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { getServerEnv, type ServerEnv } from "@/config/env";
import { DomainError } from "@/server/services/domain-errors";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  category:
    | "password_reset"
    | "welcome"
    | "enquiry_confirmation"
    | "order_confirmation"
    | "payment_confirmed"
    | "payment_failed"
    | "order_shipped"
    | "order_delivered"
    | "order_cancelled"
    | "refund_updated";
  /**
   * Optional structured metadata for local tests (NEVER logged to console).
   * Sensitive links remain inside the captured sink file or in-memory test array only.
   */
  meta?: Record<string, string>;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  driver: "sink" | "memory" | "smtp";
  messageId: string;
}

export interface EmailTransport {
  readonly driver: "sink" | "memory" | "smtp";
  send(message: EmailMessage): Promise<EmailDeliveryResult>;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function isPlaceholderValue(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return (
    normalized.length === 0 ||
    normalized.includes("change_me") ||
    normalized === "smtp.example.com" ||
    normalized.endsWith("@example.com")
  );
}

/**
 * In-memory transport for Vitest unit & database integration tests.
 * Never makes outbound network calls or touches real customer inboxes.
 */
export class InMemoryEmailTransport implements EmailTransport {
  public readonly driver = "memory" as const;
  public readonly outbox: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<EmailDeliveryResult> {
    const messageId = `mem_${crypto.randomUUID()}`;
    this.outbox.push(message);
    return { delivered: true, driver: this.driver, messageId };
  }

  clear(): void {
    this.outbox.length = 0;
  }
}

/**
 * Isolated local development file sink transport.
 * Writes JSON envelopes under `.local/mail-sink/` (excluded from Git via `.gitignore`).
 * NEVER prints plaintext reset tokens to stdout/stderr and refuses to execute in production.
 */
export class LocalSinkEmailTransport implements EmailTransport {
  public readonly driver = "sink" as const;
  private readonly sinkDir: string;
  private readonly nodeEnv: string;

  constructor(options?: { sinkDir?: string; nodeEnv?: string }) {
    this.sinkDir = options?.sinkDir ?? "./.local/mail-sink";
    this.nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? "development";
  }

  async send(message: EmailMessage): Promise<EmailDeliveryResult> {
    if (this.nodeEnv === "production") {
      throw new DomainError(
        503,
        "EMAIL_TRANSPORT_MISCONFIGURED",
        "Local file email sink cannot run in production.",
      );
    }

    const resolvedDir = path.resolve(
      /*turbopackIgnore: true*/ process.cwd(),
      this.sinkDir,
    );
    await fs.mkdir(resolvedDir, { recursive: true });

    const messageId = `sink_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
    const filename = `${messageId}_${message.category}.json`;
    const filePath = path.join(resolvedDir, filename);

    const payload = {
      messageId,
      capturedAt: new Date().toISOString(),
      category: message.category,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    };

    await fs.writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });

    return { delivered: true, driver: this.driver, messageId };
  }
}

/**
 * Production SMTP transport powered by Nodemailer.
 * Fails safely if valid client-approved SMTP credentials have not yet been provisioned.
 */
export class NodemailerSmtpTransport implements EmailTransport {
  public readonly driver = "smtp" as const;
  private readonly env: Pick<
    ServerEnv,
    | "SMTP_HOST"
    | "SMTP_PORT"
    | "SMTP_SECURE"
    | "SMTP_USER"
    | "SMTP_PASS"
    | "SMTP_FROM_NAME"
    | "SMTP_FROM_EMAIL"
  >;

  constructor(
    env: Pick<
      ServerEnv,
      | "SMTP_HOST"
      | "SMTP_PORT"
      | "SMTP_SECURE"
      | "SMTP_USER"
      | "SMTP_PASS"
      | "SMTP_FROM_NAME"
      | "SMTP_FROM_EMAIL"
    >,
  ) {
    this.env = env;
  }

  isConfigured(): boolean {
    return (
      !isPlaceholderValue(this.env.SMTP_HOST) &&
      !isPlaceholderValue(this.env.SMTP_USER) &&
      !isPlaceholderValue(this.env.SMTP_PASS) &&
      !isPlaceholderValue(this.env.SMTP_FROM_EMAIL)
    );
  }

  async send(message: EmailMessage): Promise<EmailDeliveryResult> {
    if (!this.isConfigured()) {
      throw new DomainError(
        503,
        "EMAIL_NOT_CONFIGURED",
        "Transactional email delivery is not configured in this environment.",
      );
    }

    const transporter = nodemailer.createTransport({
      host: this.env.SMTP_HOST,
      port: this.env.SMTP_PORT,
      secure: this.env.SMTP_SECURE,
      auth: {
        user: this.env.SMTP_USER,
        pass: this.env.SMTP_PASS,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });

    const fromHeader = `${this.env.SMTP_FROM_NAME.replaceAll(/[\r\n"]/g, "")} <${this.env.SMTP_FROM_EMAIL}>`;
    const info = await transporter.sendMail({
      from: fromHeader,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });

    return {
      delivered: true,
      driver: this.driver,
      messageId: info.messageId || `smtp_${crypto.randomUUID()}`,
    };
  }
}

export function createEmailTransportFromEnv(
  env: ServerEnv = getServerEnv(),
): EmailTransport {
  if (env.NODE_ENV === "test") {
    return new InMemoryEmailTransport();
  }
  if (env.SMTP_DRIVER === "smtp") {
    return new NodemailerSmtpTransport(env);
  }
  return new LocalSinkEmailTransport({
    sinkDir: env.EMAIL_SINK_DIR,
    nodeEnv: env.NODE_ENV,
  });
}

function renderBrandedEmailShell(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px;background-color:#FAF7EF;color:#202820;font-family:Georgia,serif;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2D9C5;border-radius:12px;overflow:hidden;">
    <div style="background:#12372A;padding:20px 24px;color:#FAF7EF;">
      <p style="margin:0;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#C6A15B;">SASA Ayurveda</p>
      <h1 style="margin:6px 0 0;font-size:20px;font-weight:600;color:#FAF7EF;">${escapeHtml(title)}</h1>
    </div>
    <div style="padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#202820;">
      ${bodyHtml}
    </div>
    <div style="padding:16px 24px;background:#F4EFDF;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#525951;">
      SASA Ayurveda · Kareli, District Narsinghpur, Madhya Pradesh, India
    </div>
  </div>
</body>
</html>`;
}

export class EmailService {
  private readonly transport?: EmailTransport;

  constructor(transport?: EmailTransport) {
    this.transport = transport;
  }

  private getTransport(): EmailTransport {
    return this.transport ?? createEmailTransportFromEnv();
  }

  async sendPasswordResetEmail(input: {
    to: string;
    recipientName: string;
    resetUrl: string;
    expiresInMinutes: number;
  }): Promise<EmailDeliveryResult> {
    const safeName = input.recipientName.trim() || "Customer";
    const subject = "Reset your SASA Ayurveda account password";
    const text = [
      `Namaste ${safeName},`,
      "",
      "We received a request to reset your SASA Ayurveda account password.",
      `Use the link below within ${input.expiresInMinutes} minutes to set a new password:`,
      input.resetUrl,
      "",
      "This link can only be used once. If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.",
      "",
      "— SASA Ayurveda Customer Care",
    ].join("\n");

    const html = renderBrandedEmailShell(
      "Password Reset Request",
      `<p>Namaste ${escapeHtml(safeName)},</p>
      <p>We received a request to reset the password for your SASA Ayurveda account.</p>
      <p style="margin:22px 0;">
        <a href="${escapeHtml(input.resetUrl)}" style="display:inline-block;padding:12px 22px;background:#12372A;color:#FAF7EF;text-decoration:none;border-radius:6px;font-weight:600;">Reset Password</a>
      </p>
      <p>This single-use link expires in <strong>${input.expiresInMinutes} minutes</strong>.</p>
      <p style="font-size:12px;color:#525951;">If the button does not work, copy and paste this link into your browser:<br />${escapeHtml(input.resetUrl)}</p>
      <p style="font-size:12px;color:#525951;">If you did not request this reset, no changes have been made to your account.</p>`,
    );

    return this.getTransport().send({
      to: input.to,
      subject,
      text,
      html,
      category: "password_reset",
    });
  }

  async sendWelcomeEmail(input: {
    to: string;
    recipientName: string;
    accountUrl: string;
  }): Promise<EmailDeliveryResult> {
    const safeName = input.recipientName.trim() || "Customer";
    const subject = "Welcome to SASA Ayurveda";
    const text = [
      `Namaste ${safeName},`,
      "",
      "Thank you for creating your SASA Ayurveda account.",
      `You can manage your profile, saved delivery addresses, and wishlist anytime at: ${input.accountUrl}`,
      "",
      "— SASA Ayurveda",
    ].join("\n");

    const html = renderBrandedEmailShell(
      "Welcome to SASA Ayurveda",
      `<p>Namaste ${escapeHtml(safeName)},</p>
      <p>Thank you for registering with SASA Ayurveda. Your account is now active.</p>
      <p style="margin:20px 0;">
        <a href="${escapeHtml(input.accountUrl)}" style="display:inline-block;padding:12px 22px;background:#12372A;color:#FAF7EF;text-decoration:none;border-radius:6px;font-weight:600;">Visit Your Account</a>
      </p>
      <p>You can save delivery addresses, keep your wishlist synced, and prepare your cart seamlessly across visits.</p>`,
    );

    return this.getTransport().send({
      to: input.to,
      subject,
      text,
      html,
      category: "welcome",
    });
  }

  async sendEnquiryConfirmationEmail(input: {
    to: string;
    recipientName: string;
    enquiryTypeLabel: string;
    referenceId: string;
  }): Promise<EmailDeliveryResult> {
    const safeName = input.recipientName.trim() || "Guest";
    const subject = `We received your ${input.enquiryTypeLabel} — SASA Ayurveda`;
    const text = [
      `Namaste ${safeName},`,
      "",
      `Thank you for contacting SASA Ayurveda regarding: ${input.enquiryTypeLabel}.`,
      `Your reference ID is: ${input.referenceId}`,
      "",
      "Our team has recorded your message and will respond using the contact details you provided.",
      "",
      "— SASA Ayurveda",
    ].join("\n");

    const html = renderBrandedEmailShell(
      "Enquiry Received",
      `<p>Namaste ${escapeHtml(safeName)},</p>
      <p>Thank you for reaching out to SASA Ayurveda regarding <strong>${escapeHtml(input.enquiryTypeLabel)}</strong>.</p>
      <p>Reference ID: <strong>${escapeHtml(input.referenceId)}</strong></p>
      <p>Our team will review your enquiry and follow up with you soon.</p>`,
    );

    return this.getTransport().send({
      to: input.to,
      subject,
      text,
      html,
      category: "enquiry_confirmation",
    });
  }

  async sendTransactionalOrderEmail(input: {
    to: string;
    subject: string;
    heading: string;
    textLines: string[];
    bodyHtml: string;
    category:
      | "order_confirmation"
      | "payment_confirmed"
      | "payment_failed"
      | "order_shipped"
      | "order_delivered"
      | "order_cancelled"
      | "refund_updated";
  }): Promise<EmailDeliveryResult> {
    const html = renderBrandedEmailShell(input.heading, input.bodyHtml);
    return this.getTransport().send({
      to: input.to,
      subject: input.subject,
      text: input.textLines.join("\n"),
      html,
      category: input.category,
    });
  }
}

export const defaultEmailService = new EmailService();
