import "server-only";
import type { PrismaClient, StoreSetting } from "@/generated/prisma/client";
import { SITE_CONFIG } from "@/config/site";
import { getPrismaClient, isDatabaseConfigured } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import type { AuthenticatedSession } from "@/types/auth";
import type { adminStoreSettingsSchema } from "@/server/validation/admin";
import type { z } from "zod";

export interface PublicStoreSettingsDTO {
  storeName: string;
  legalEntityName: string;
  contactPhone: string;
  phoneHref: string;
  whatsappNumber: string;
  whatsappBaseUrl: string;
  contactEmail: string;
  contactAddress: string;
  businessHours: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  displayTimezone: string;
  defaultLowStockThreshold: number;
  updatedAt: string | null;
}

function buildFallbackStoreSettings(): PublicStoreSettingsDTO {
  return {
    storeName: SITE_CONFIG.brandName,
    legalEntityName: SITE_CONFIG.legalEntityNote,
    contactPhone: SITE_CONFIG.contact.phoneDisplay,
    phoneHref: SITE_CONFIG.contact.phoneHref,
    whatsappNumber: SITE_CONFIG.contact.whatsappNumber,
    whatsappBaseUrl: SITE_CONFIG.contact.whatsappBaseUrl,
    contactEmail: SITE_CONFIG.contact.email,
    contactAddress: SITE_CONFIG.contact.address,
    businessHours: null,
    instagramUrl: SITE_CONFIG.social.instagram,
    facebookUrl: SITE_CONFIG.social.facebook,
    displayTimezone: "Asia/Kolkata",
    defaultLowStockThreshold: 5,
    updatedAt: null,
  };
}

function toPhoneHref(phone: string): string {
  const digits = phone.replace(/[^0-9+]/g, "");
  return `tel:${digits || "+919685662123"}`;
}

function toPublicStoreSettingsDTO(row: StoreSetting): PublicStoreSettingsDTO {
  const whatsappDigits = row.whatsappNumber.replace(/[^0-9]/g, "") || SITE_CONFIG.contact.whatsappNumber;
  return {
    storeName: row.storeName,
    legalEntityName: row.legalEntityName,
    contactPhone: row.contactPhone,
    phoneHref: toPhoneHref(row.contactPhone),
    whatsappNumber: whatsappDigits,
    whatsappBaseUrl: `https://wa.me/${whatsappDigits}`,
    contactEmail: row.contactEmail,
    contactAddress: row.contactAddress,
    businessHours: row.businessHours,
    instagramUrl: row.instagramUrl ?? SITE_CONFIG.social.instagram,
    facebookUrl: row.facebookUrl ?? SITE_CONFIG.social.facebook,
    displayTimezone: row.displayTimezone,
    defaultLowStockThreshold: row.defaultLowStockThreshold,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class StoreSettingsService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  /**
   * Public-safe non-secret store contact and operational settings.
   * Gracefully falls back to SITE_CONFIG defaults if database is not reachable during builds.
   */
  async getPublicStoreSettings(): Promise<PublicStoreSettingsDTO> {
    if (!this.prisma && !isDatabaseConfigured()) {
      return buildFallbackStoreSettings();
    }
    try {
      const row = await this.db.storeSetting.findUnique({ where: { id: 1 } });
      if (!row) {
        return buildFallbackStoreSettings();
      }
      return toPublicStoreSettingsDTO(row);
    } catch {
      return buildFallbackStoreSettings();
    }
  }

  async getAdminStoreSettings(): Promise<PublicStoreSettingsDTO> {
    const row = await this.db.storeSetting.findUnique({ where: { id: 1 } });
    if (!row) {
      return buildFallbackStoreSettings();
    }
    return toPublicStoreSettingsDTO(row);
  }

  /**
   * Updates ONLY the Gate E approved non-secret store settings subset.
   * Secrets (SMTP passwords, Razorpay keys) and unapproved GST/shipping/COD rules are
   * strictly prohibited here.
   */
  async updateStoreSettings(
    admin: AuthenticatedSession,
    input: z.infer<typeof adminStoreSettingsSchema>,
  ): Promise<PublicStoreSettingsDTO> {
    const updated = await this.db.$transaction(async (tx) => {
      const existing = await tx.storeSetting.findUnique({ where: { id: 1 } });
      const row = await tx.storeSetting.upsert({
        where: { id: 1 },
        create: {
          id: 1,
          storeName: input.storeName,
          legalEntityName: input.legalEntityName,
          contactPhone: input.contactPhone,
          whatsappNumber: input.whatsappNumber,
          contactEmail: input.contactEmail,
          contactAddress: input.contactAddress,
          businessHours: input.businessHours,
          instagramUrl: input.instagramUrl,
          facebookUrl: input.facebookUrl,
          displayTimezone: input.displayTimezone,
          defaultLowStockThreshold: input.defaultLowStockThreshold,
        },
        update: {
          storeName: input.storeName,
          legalEntityName: input.legalEntityName,
          contactPhone: input.contactPhone,
          whatsappNumber: input.whatsappNumber,
          contactEmail: input.contactEmail,
          contactAddress: input.contactAddress,
          businessHours: input.businessHours,
          instagramUrl: input.instagramUrl,
          facebookUrl: input.facebookUrl,
          displayTimezone: input.displayTimezone,
          defaultLowStockThreshold: input.defaultLowStockThreshold,
        },
      });

      const changedFields: string[] = [];
      if (existing) {
        const pairs: Array<[string, unknown, unknown]> = [
          ["storeName", existing.storeName, row.storeName],
          ["legalEntityName", existing.legalEntityName, row.legalEntityName],
          ["contactPhone", existing.contactPhone, row.contactPhone],
          ["whatsappNumber", existing.whatsappNumber, row.whatsappNumber],
          ["contactEmail", existing.contactEmail, row.contactEmail],
          ["contactAddress", existing.contactAddress, row.contactAddress],
          ["businessHours", existing.businessHours, row.businessHours],
          ["instagramUrl", existing.instagramUrl, row.instagramUrl],
          ["facebookUrl", existing.facebookUrl, row.facebookUrl],
          ["displayTimezone", existing.displayTimezone, row.displayTimezone],
          [
            "defaultLowStockThreshold",
            existing.defaultLowStockThreshold,
            row.defaultLowStockThreshold,
          ],
        ];
        for (const [field, before, after] of pairs) {
          if (before !== after) {
            changedFields.push(field);
          }
        }
      }

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "STORE_SETTINGS_UPDATED",
        entityType: "StoreSetting",
        entityId: "1",
        metadata: {
          changedFields,
          defaultLowStockThreshold: row.defaultLowStockThreshold,
          displayTimezone: row.displayTimezone,
        },
      });

      return row;
    });

    return toPublicStoreSettingsDTO(updated);
  }
}

export const defaultStoreSettingsService = new StoreSettingsService();
