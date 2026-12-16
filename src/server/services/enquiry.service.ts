import "server-only";
import crypto from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import {
  defaultEnquiryRateLimiter,
  type RateLimiter,
} from "@/server/auth/rate-limiter";
import { AuthError } from "@/server/auth/session-service";
import { hashIpAddress } from "@/server/auth/tokens";
import {
  defaultEmailService,
  type EmailService,
} from "@/server/services/email.service";
import type { EnquiryCreateInput } from "@/server/validation/content";
import type {
  EnquirySubmissionResultDTO,
  EnquiryTypeValue,
} from "@/types/content";

const ENQUIRY_TYPE_LABELS: Record<EnquiryTypeValue, string> = {
  GENERAL: "General Contact Enquiry",
  DEALERSHIP: "Dealership & Distribution Enquiry",
  NETWORK_MARKETING: "Network Marketing Partnership Enquiry",
  CAREER: "Careers Enquiry",
};

export class EnquiryService {
  private readonly prisma?: PrismaClient;
  private readonly emailService: EmailService;
  private readonly rateLimiter: RateLimiter;

  constructor(options?: {
    prisma?: PrismaClient;
    emailService?: EmailService;
    rateLimiter?: RateLimiter;
  }) {
    this.prisma = options?.prisma;
    this.emailService = options?.emailService ?? defaultEmailService;
    this.rateLimiter = options?.rateLimiter ?? defaultEnquiryRateLimiter;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async submitEnquiry(
    input: EnquiryCreateInput,
    metadata: { ipAddress?: string | null } = {},
    now: Date = new Date(),
  ): Promise<EnquirySubmissionResultDTO> {
    const ipHash = hashIpAddress(metadata.ipAddress ?? "direct");
    const rateCheck = this.rateLimiter.consume(
      `enquiry:ip:${ipHash}`,
      now.getTime(),
    );
    if (!rateCheck.allowed) {
      throw new AuthError(
        429,
        "RATE_LIMITED",
        "Too many enquiry submissions from this connection. Please try again later.",
        rateCheck.retryAfterSeconds,
      );
    }

    // Honeypot anti-spam trap: silently drop bot submissions without storing junk or sending email
    if (input.website && input.website.trim().length > 0) {
      return {
        referenceId: `ENQ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
        enquiryType: input.enquiryType,
        submittedAt: now.toISOString(),
        message: "Thank you. Your enquiry has been received by SASA Ayurveda.",
      };
    }

    const created = await this.db.enquiry.create({
      data: {
        enquiryType: input.enquiryType,
        fullName: input.fullName,
        email: input.email.trim().toLowerCase(),
        phone: input.phone,
        city: input.city ?? null,
        state: input.state ?? null,
        companyOrExperience: input.companyOrExperience ?? null,
        subject: input.subject ?? null,
        message: input.message,
        consentAccepted: input.consentAccepted,
        status: "NEW",
        ipHash,
      },
      select: {
        id: true,
        enquiryType: true,
        createdAt: true,
      },
    });

    const referenceId = `SASA-${created.id.slice(0, 8).toUpperCase()}`;

    // Best-effort confirmation email using local sink/configured SMTP
    try {
      await this.emailService.sendEnquiryConfirmationEmail({
        to: input.email.trim().toLowerCase(),
        recipientName: input.fullName,
        enquiryTypeLabel: ENQUIRY_TYPE_LABELS[input.enquiryType],
        referenceId,
      });
    } catch {
      // Non-fatal: enquiry is already durably recorded in PostgreSQL
    }

    return {
      referenceId,
      enquiryType: created.enquiryType,
      submittedAt: created.createdAt.toISOString(),
      message:
        "Thank you for contacting SASA Ayurveda. Our team has received your enquiry and will get back to you soon.",
    };
  }
}

export const defaultEnquiryService = new EnquiryService();
