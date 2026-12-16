import "server-only";
import type { PrismaClient, StoreSetting, TaxMode } from "@/generated/prisma/client";
import { SITE_CONFIG } from "@/config/site";
import { getPrismaClient, isDatabaseConfigured } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { resolveSellerStateDisplayName } from "@/server/services/pricing-tax.service";
import type { AuthenticatedSession } from "@/types/auth";
import type { CommerceRulesDTO } from "@/types/commerce";
import type { adminCommerceSettingsSchema } from "@/server/validation/commerce";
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

export interface AdminStoreSettingsDTO extends PublicStoreSettingsDTO {
  sellerStateCode: string | null;
  sellerState: string;
  gstin: string | null;
  taxMode: TaxMode;
  defaultGstRateBps: number;
  invoicePrefix: string;
  flatShippingPaise: number;
  freeShippingThresholdPaise: number;
  codEnabled: boolean;
  codMinOrderPaise: number;
  codMaxOrderPaise: number | null;
  codFeePaise: number;
  serviceableStates: string[];
  serviceablePinPrefixes: string[];
  cancellationWindowHours: number;
  returnWindowDays: number;
  commerceRulesVerified: boolean;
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

function buildFallbackAdminStoreSettings(): AdminStoreSettingsDTO {
  return {
    ...buildFallbackStoreSettings(),
    sellerStateCode: "23",
    sellerState: "Madhya Pradesh",
    gstin: null,
    taxMode: "INCLUSIVE",
    defaultGstRateBps: 0,
    invoicePrefix: "SASA-INV",
    flatShippingPaise: 0,
    freeShippingThresholdPaise: 0,
    codEnabled: true,
    codMinOrderPaise: 0,
    codMaxOrderPaise: null,
    codFeePaise: 0,
    serviceableStates: [],
    serviceablePinPrefixes: [],
    cancellationWindowHours: 24,
    returnWindowDays: 7,
    commerceRulesVerified: false,
  };
}

function toPhoneHref(phone: string): string {
  const digits = phone.replace(/[^0-9+]/g, "");
  return `tel:${digits || "+919685662123"}`;
}

function toPublicStoreSettingsDTO(row: StoreSetting): PublicStoreSettingsDTO {
  const whatsappDigits =
    row.whatsappNumber.replace(/[^0-9]/g, "") || SITE_CONFIG.contact.whatsappNumber;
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

function toAdminStoreSettingsDTO(row: StoreSetting): AdminStoreSettingsDTO {
  return {
    ...toPublicStoreSettingsDTO(row),
    sellerStateCode: row.sellerStateCode,
    sellerState: resolveSellerStateDisplayName(row.sellerStateCode),
    gstin: row.gstin,
    taxMode: row.taxMode,
    defaultGstRateBps: row.defaultGstRateBps,
    invoicePrefix: row.invoicePrefix,
    flatShippingPaise: row.flatShippingPaise,
    freeShippingThresholdPaise: row.freeShippingThresholdPaise,
    codEnabled: row.codEnabled,
    codMinOrderPaise: row.codMinOrderPaise,
    codMaxOrderPaise: row.codMaxOrderPaise,
    codFeePaise: row.codFeePaise,
    serviceableStates: row.serviceableStates,
    serviceablePinPrefixes: row.serviceablePinPrefixes,
    cancellationWindowHours: row.cancellationWindowHours,
    returnWindowDays: row.returnWindowDays,
    commerceRulesVerified: row.commerceRulesVerified,
  };
}

export function rowToCommerceRulesDTO(row: StoreSetting | null): CommerceRulesDTO {
  if (!row) {
    const fallback = buildFallbackAdminStoreSettings();
    return {
      storeName: fallback.storeName,
      legalEntityName: fallback.legalEntityName,
      contactPhone: fallback.contactPhone,
      contactEmail: fallback.contactEmail,
      contactAddress: fallback.contactAddress,
      sellerStateCode: fallback.sellerStateCode,
      sellerState: fallback.sellerState,
      gstin: fallback.gstin,
      taxMode: fallback.taxMode,
      defaultGstRateBps: fallback.defaultGstRateBps,
      invoicePrefix: fallback.invoicePrefix,
      flatShippingPaise: fallback.flatShippingPaise,
      freeShippingThresholdPaise: fallback.freeShippingThresholdPaise,
      codEnabled: fallback.codEnabled,
      codMinOrderPaise: fallback.codMinOrderPaise,
      codMaxOrderPaise: fallback.codMaxOrderPaise,
      codFeePaise: fallback.codFeePaise,
      serviceableStates: fallback.serviceableStates,
      serviceablePinPrefixes: fallback.serviceablePinPrefixes,
      cancellationWindowHours: fallback.cancellationWindowHours,
      returnWindowDays: fallback.returnWindowDays,
      commerceRulesVerified: fallback.commerceRulesVerified,
      displayTimezone: fallback.displayTimezone,
    };
  }
  return {
    storeName: row.storeName,
    legalEntityName: row.legalEntityName,
    contactPhone: row.contactPhone,
    contactEmail: row.contactEmail,
    contactAddress: row.contactAddress,
    sellerStateCode: row.sellerStateCode,
    sellerState: resolveSellerStateDisplayName(row.sellerStateCode),
    gstin: row.gstin,
    taxMode: row.taxMode,
    defaultGstRateBps: row.defaultGstRateBps,
    invoicePrefix: row.invoicePrefix,
    flatShippingPaise: row.flatShippingPaise,
    freeShippingThresholdPaise: row.freeShippingThresholdPaise,
    codEnabled: row.codEnabled,
    codMinOrderPaise: row.codMinOrderPaise,
    codMaxOrderPaise: row.codMaxOrderPaise,
    codFeePaise: row.codFeePaise,
    serviceableStates: row.serviceableStates,
    serviceablePinPrefixes: row.serviceablePinPrefixes,
    cancellationWindowHours: row.cancellationWindowHours,
    returnWindowDays: row.returnWindowDays,
    commerceRulesVerified: row.commerceRulesVerified,
    displayTimezone: row.displayTimezone,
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

  async getAdminStoreSettings(): Promise<AdminStoreSettingsDTO> {
    const row = await this.db.storeSetting.findUnique({ where: { id: 1 } });
    if (!row) {
      return buildFallbackAdminStoreSettings();
    }
    return toAdminStoreSettingsDTO(row);
  }

  async getCommerceRules(): Promise<CommerceRulesDTO> {
    const row = await this.db.storeSetting.findUnique({ where: { id: 1 } });
    return rowToCommerceRulesDTO(row);
  }

  /**
   * Updates ONLY approved non-secret store contact & Gate F commerce rules.
   * Payment secrets, webhook secrets, SMTP passwords, and DB credentials are
   * strictly rejected by `adminCommerceSettingsSchema.strict()`.
   */
  async updateStoreSettings(
    admin: AuthenticatedSession,
    input: Partial<z.infer<typeof adminCommerceSettingsSchema>> &
      Pick<
        z.infer<typeof adminCommerceSettingsSchema>,
        | "storeName"
        | "legalEntityName"
        | "contactPhone"
        | "whatsappNumber"
        | "contactEmail"
        | "contactAddress"
        | "businessHours"
        | "instagramUrl"
        | "facebookUrl"
        | "displayTimezone"
        | "defaultLowStockThreshold"
      >,
  ): Promise<AdminStoreSettingsDTO> {
    const updated = await this.db.$transaction(async (tx) => {
      const existing = await tx.storeSetting.findUnique({ where: { id: 1 } });
      const commercePatch = {
        ...(input.sellerStateCode !== undefined
          ? { sellerStateCode: input.sellerStateCode }
          : {}),
        ...(input.gstin !== undefined ? { gstin: input.gstin } : {}),
        ...(input.taxMode !== undefined ? { taxMode: input.taxMode } : {}),
        ...(input.defaultGstRateBps !== undefined
          ? { defaultGstRateBps: input.defaultGstRateBps }
          : {}),
        ...(input.invoicePrefix !== undefined
          ? { invoicePrefix: input.invoicePrefix }
          : {}),
        ...(input.flatShippingPaise !== undefined
          ? { flatShippingPaise: input.flatShippingPaise }
          : {}),
        ...(input.freeShippingThresholdPaise !== undefined
          ? { freeShippingThresholdPaise: input.freeShippingThresholdPaise }
          : {}),
        ...(input.codEnabled !== undefined ? { codEnabled: input.codEnabled } : {}),
        ...(input.codMinOrderPaise !== undefined
          ? { codMinOrderPaise: input.codMinOrderPaise }
          : {}),
        ...(input.codMaxOrderPaise !== undefined
          ? { codMaxOrderPaise: input.codMaxOrderPaise }
          : {}),
        ...(input.codFeePaise !== undefined ? { codFeePaise: input.codFeePaise } : {}),
        ...(input.serviceableStates !== undefined
          ? { serviceableStates: input.serviceableStates }
          : {}),
        ...(input.serviceablePinPrefixes !== undefined
          ? { serviceablePinPrefixes: input.serviceablePinPrefixes }
          : {}),
        ...(input.cancellationWindowHours !== undefined
          ? { cancellationWindowHours: input.cancellationWindowHours }
          : {}),
        ...(input.returnWindowDays !== undefined
          ? { returnWindowDays: input.returnWindowDays }
          : {}),
        ...(input.commerceRulesVerified !== undefined
          ? { commerceRulesVerified: input.commerceRulesVerified }
          : {}),
      };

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
          ...commercePatch,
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
          ...commercePatch,
        },
      });

      const changedFields: string[] = [];
      if (existing) {
        const keys = Object.keys(row) as Array<keyof StoreSetting>;
        for (const key of keys) {
          if (key === "updatedAt" || key === "id") continue;
          if (JSON.stringify(existing[key]) !== JSON.stringify(row[key])) {
            changedFields.push(String(key));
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
          codEnabled: row.codEnabled,
          taxMode: row.taxMode,
          commerceRulesVerified: row.commerceRulesVerified,
        },
      });

      return row;
    });

    return toAdminStoreSettingsDTO(updated);
  }
}

export const defaultStoreSettingsService = new StoreSettingsService();
