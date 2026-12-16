import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { rupeesToPaise } from "@/lib/money";
import { recordAuditLog } from "@/server/services/audit.service";
import { DomainError } from "@/server/services/domain-errors";
import { SKU_REGEX, SLUG_REGEX } from "@/server/validation/admin";
import type { AuthenticatedSession } from "@/types/auth";

export const MAX_CSV_IMPORT_ROWS = 200;
export const MAX_CSV_IMPORT_BYTES = 1 * 1024 * 1024; // 1 MB

export interface CsvRowError {
  rowNumber: number;
  field: string;
  message: string;
}

export interface ParsedCsvProductRow {
  rowNumber: number;
  productSlug: string;
  productTitle: string;
  titleHi: string | null;
  categorySlug: string;
  shortDescription: string | null;
  description: string;
  ingredients: string | null;
  directionsForUse: string | null;
  precautions: string | null;
  licenceInfo: string | null;
  manufacturerDetails: string | null;
  disclaimer: string | null;
  sku: string;
  packLabel: string;
  isCombo: boolean;
  mrpPaise: number;
  pricePaise: number;
  openingStock: number;
  weightGrams: number | null;
}

export interface CsvImportResultDTO {
  dryRun: boolean;
  valid: boolean;
  totalRows: number;
  validRowCount: number;
  createdProducts: number;
  createdVariants: number;
  errors: CsvRowError[];
  preview: Array<{
    rowNumber: number;
    productSlug: string;
    productTitle: string;
    categorySlug: string;
    sku: string;
    packLabel: string;
    mrpPaise: number;
    pricePaise: number;
    openingStock: number;
  }>;
}

/**
 * Pure RFC-4180 CSV parser supporting quoted fields, embedded commas, escaped quotes (`""`),
 * and LF/CRLF newlines without external dependencies.
 */
export function parseCsvRecords(rawCsv: string): string[][] {
  const cleaned = rawCsv.replace(/^\uFEFF/, ""); // strip UTF-8 BOM if present
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i]!;
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

const REQUIRED_HEADERS = [
  "product_slug",
  "product_title",
  "category_slug",
  "description",
  "sku",
  "pack_label",
  "mrp_rupees",
  "selling_price_rupees",
  "opening_stock",
] as const;

function parseRupeeCell(raw: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    return null;
  }
  const num = Number.parseFloat(raw);
  if (!Number.isFinite(num) || num < 1 || num > 1_000_000) {
    return null;
  }
  return rupeesToPaise(num);
}

export class CsvProductImportService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async importCsv(
    admin: AuthenticatedSession,
    rawCsv: string,
    options: { dryRun: boolean },
  ): Promise<CsvImportResultDTO> {
    if (Buffer.byteLength(rawCsv, "utf8") > MAX_CSV_IMPORT_BYTES) {
      throw new DomainError(
        413,
        "CSV_TOO_LARGE",
        "CSV payload exceeds maximum allowed size of 1 MB.",
      );
    }

    const records = parseCsvRecords(rawCsv);
    if (records.length < 2) {
      throw new DomainError(
        422,
        "CSV_EMPTY",
        "CSV must include a header row and at least one product data row.",
      );
    }

    const headerRow = (records[0] ?? []).map((h) => h.trim().toLowerCase());
    const dataRows = records.slice(1);

    if (dataRows.length > MAX_CSV_IMPORT_ROWS) {
      throw new DomainError(
        422,
        "CSV_ROW_LIMIT_EXCEEDED",
        `CSV import supports up to ${MAX_CSV_IMPORT_ROWS} rows per batch.`,
      );
    }

    const errors: CsvRowError[] = [];
    const colIndex = new Map<string, number>(headerRow.map((h, i) => [h, i]));

    for (const req of REQUIRED_HEADERS) {
      if (!colIndex.has(req)) {
        errors.push({
          rowNumber: 1,
          field: req,
          message: `Missing required CSV column "${req}".`,
        });
      }
    }

    if (errors.length > 0) {
      return {
        dryRun: options.dryRun,
        valid: false,
        totalRows: dataRows.length,
        validRowCount: 0,
        createdProducts: 0,
        createdVariants: 0,
        errors,
        preview: [],
      };
    }

    const cell = (row: string[], col: string): string => {
      const idx = colIndex.get(col);
      return idx === undefined ? "" : (row[idx] ?? "").trim();
    };

    // Load categories & existing SKUs for cross-validation
    const [categories, existingVariants] = await Promise.all([
      this.db.category.findMany({ select: { id: true, slug: true } }),
      this.db.productVariant.findMany({ select: { sku: true } }),
    ]);

    const categoryBySlug = new Map(categories.map((c) => [c.slug.toLowerCase(), c.id]));
    const existingSkuSet = new Set(existingVariants.map((v) => v.sku.toUpperCase()));
    const seenCsvSkus = new Set<string>();
    const parsedRows: ParsedCsvProductRow[] = [];

    for (let i = 0; i < dataRows.length; i += 1) {
      const rowNumber = i + 2; // 1-based line including header
      const row = dataRows[i]!;
      const rowErrorsStart = errors.length;

      const productSlug = cell(row, "product_slug").toLowerCase();
      const productTitle = cell(row, "product_title");
      const categorySlug = cell(row, "category_slug").toLowerCase();
      const description = cell(row, "description");
      const sku = cell(row, "sku").toUpperCase();
      const packLabel = cell(row, "pack_label");
      const mrpPaise = parseRupeeCell(cell(row, "mrp_rupees"));
      const pricePaise = parseRupeeCell(cell(row, "selling_price_rupees"));
      const stockRaw = cell(row, "opening_stock");
      const openingStock = /^\d+$/.test(stockRaw) ? Number.parseInt(stockRaw, 10) : -1;

      if (!SLUG_REGEX.test(productSlug)) {
        errors.push({
          rowNumber,
          field: "product_slug",
          message: `Invalid slug "${productSlug}". Use lowercase letters, numbers, and hyphens.`,
        });
      }
      if (productTitle.length < 2 || productTitle.length > 200) {
        errors.push({
          rowNumber,
          field: "product_title",
          message: "Product title must be between 2 and 200 characters.",
        });
      }
      if (!categoryBySlug.has(categorySlug)) {
        errors.push({
          rowNumber,
          field: "category_slug",
          message: `Unknown category slug "${categorySlug}". Create the category first.`,
        });
      }
      if (description.length < 10) {
        errors.push({
          rowNumber,
          field: "description",
          message: "Description must be at least 10 characters.",
        });
      }
      if (!SKU_REGEX.test(sku)) {
        errors.push({
          rowNumber,
          field: "sku",
          message: `Invalid SKU "${sku}". Use uppercase letters, numbers, hyphens, or underscores.`,
        });
      } else if (seenCsvSkus.has(sku)) {
        errors.push({
          rowNumber,
          field: "sku",
          message: `Duplicate SKU "${sku}" within the CSV file.`,
        });
      } else if (existingSkuSet.has(sku)) {
        errors.push({
          rowNumber,
          field: "sku",
          message: `SKU "${sku}" already exists in the catalogue.`,
        });
      }

      if (packLabel.length < 2 || packLabel.length > 120) {
        errors.push({
          rowNumber,
          field: "pack_label",
          message: "Pack label must be between 2 and 120 characters.",
        });
      }
      if (mrpPaise === null) {
        errors.push({
          rowNumber,
          field: "mrp_rupees",
          message: "MRP must be a valid positive rupee amount (up to 2 decimal places).",
        });
      }
      if (pricePaise === null) {
        errors.push({
          rowNumber,
          field: "selling_price_rupees",
          message: "Selling price must be a valid positive rupee amount.",
        });
      }
      if (mrpPaise !== null && pricePaise !== null && pricePaise > mrpPaise) {
        errors.push({
          rowNumber,
          field: "selling_price_rupees",
          message: "Selling price cannot exceed MRP.",
        });
      }
      if (openingStock < 0 || openingStock > 1_000_000) {
        errors.push({
          rowNumber,
          field: "opening_stock",
          message: "Opening stock must be a whole number >= 0.",
        });
      }

      const weightRaw = cell(row, "weight_grams");
      let weightGrams: number | null = null;
      if (weightRaw) {
        if (!/^\d+$/.test(weightRaw)) {
          errors.push({
            rowNumber,
            field: "weight_grams",
            message: "weight_grams must be a positive integer.",
          });
        } else {
          weightGrams = Number.parseInt(weightRaw, 10);
        }
      }

      seenCsvSkus.add(sku);

      if (errors.length === rowErrorsStart && mrpPaise !== null && pricePaise !== null) {
        const isComboRaw = cell(row, "is_combo").toLowerCase();
        parsedRows.push({
          rowNumber,
          productSlug,
          productTitle,
          titleHi: cell(row, "title_hi") || null,
          categorySlug,
          shortDescription: cell(row, "short_description") || null,
          description,
          ingredients: cell(row, "ingredients") || null,
          directionsForUse: cell(row, "directions_for_use") || null,
          precautions: cell(row, "precautions") || null,
          licenceInfo: cell(row, "licence_info") || null,
          manufacturerDetails: cell(row, "manufacturer_details") || null,
          disclaimer: cell(row, "disclaimer") || null,
          sku,
          packLabel,
          isCombo: isComboRaw === "true" || isComboRaw === "1" || isComboRaw === "yes",
          mrpPaise,
          pricePaise,
          openingStock,
          weightGrams,
        });
      }
    }

    const preview = parsedRows.slice(0, 25).map((r) => ({
      rowNumber: r.rowNumber,
      productSlug: r.productSlug,
      productTitle: r.productTitle,
      categorySlug: r.categorySlug,
      sku: r.sku,
      packLabel: r.packLabel,
      mrpPaise: r.mrpPaise,
      pricePaise: r.pricePaise,
      openingStock: r.openingStock,
    }));

    if (options.dryRun || errors.length > 0) {
      return {
        dryRun: options.dryRun,
        valid: errors.length === 0,
        totalRows: dataRows.length,
        validRowCount: parsedRows.length,
        createdProducts: 0,
        createdVariants: 0,
        errors,
        preview,
      };
    }

    // All rows validated: commit transactionally as DRAFT products awaiting image/compliance review
    const counts = await this.db.$transaction(async (tx) => {
      const productIdBySlug = new Map<string, string>();
      let createdProducts = 0;
      let createdVariants = 0;

      for (const r of parsedRows) {
        let productId = productIdBySlug.get(r.productSlug);
        if (!productId) {
          const existingProduct = await tx.product.findUnique({
            where: { slug: r.productSlug },
            select: { id: true },
          });
          if (existingProduct) {
            productId = existingProduct.id;
          } else {
            const created = await tx.product.create({
              data: {
                categoryId: categoryBySlug.get(r.categorySlug)!,
                slug: r.productSlug,
                title: r.productTitle,
                titleHi: r.titleHi,
                shortDescription: r.shortDescription,
                description: r.description,
                ingredients: r.ingredients,
                directionsForUse: r.directionsForUse,
                precautions: r.precautions,
                licenceInfo: r.licenceInfo,
                manufacturerDetails: r.manufacturerDetails,
                disclaimer: r.disclaimer,
                status: "DRAFT",
                isSyntheticDemo: false,
              },
              select: { id: true },
            });
            productId = created.id;
            createdProducts += 1;
          }
          productIdBySlug.set(r.productSlug, productId);
        }

        const variant = await tx.productVariant.create({
          data: {
            productId,
            sku: r.sku,
            packLabel: r.packLabel,
            isCombo: r.isCombo,
            mrpPaise: r.mrpPaise,
            pricePaise: r.pricePaise,
            stockOnHand: r.openingStock,
            stockReserved: 0,
            weightGrams: r.weightGrams,
            isActive: true,
          },
          select: { id: true },
        });
        createdVariants += 1;

        if (r.openingStock > 0) {
          await tx.inventoryMovement.create({
            data: {
              variantId: variant.id,
              actorUserId: admin.user.id,
              movementType: "CSV_IMPORT",
              quantityDelta: r.openingStock,
              stockBefore: 0,
              stockAfter: r.openingStock,
              reason: "Opening stock imported via admin CSV product import",
            },
          });
        }
      }

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "PRODUCTS_CSV_IMPORTED",
        entityType: "Product",
        entityId: null,
        metadata: {
          totalRows: parsedRows.length,
          createdProducts,
          createdVariants,
        },
      });

      return { createdProducts, createdVariants };
    });

    return {
      dryRun: false,
      valid: true,
      totalRows: dataRows.length,
      validRowCount: parsedRows.length,
      createdProducts: counts.createdProducts,
      createdVariants: counts.createdVariants,
      errors: [],
      preview,
    };
  }
}

export const defaultCsvProductImportService = new CsvProductImportService();
