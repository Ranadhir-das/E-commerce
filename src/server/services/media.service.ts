import "server-only";
import crypto from "node:crypto";
import sharp from "sharp";
import type { MediaAsset, PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import {
  defaultAdminUploadRateLimiter,
  type RateLimiter,
} from "@/server/auth/rate-limiter";
import { AuthError } from "@/server/auth/session-service";
import { recordAuditLog } from "@/server/services/audit.service";
import { DomainError } from "@/server/services/domain-errors";
import {
  assertValidStorageKey,
  defaultMediaStorageAdapter,
  type MediaStorageAdapter,
} from "@/server/storage/media-storage";
import type { AuthenticatedSession } from "@/types/auth";

export const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_MEDIA_INPUT_DIMENSION = 6000;
export const MAX_MEDIA_OUTPUT_DIMENSION = 1800;

export type DetectedImageFormat = "jpeg" | "png" | "webp";

/**
 * Inspects actual binary magic bytes — NEVER trusts browser-supplied MIME types
 * or original filenames. Rejects SVG, HTML, JS, EXE, PDF, ZIP, and polyglot headers.
 */
export function detectAllowedImageMagicBytes(
  buffer: Buffer,
): DetectedImageFormat | null {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // WebP: RIFF .... WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "webp";
  }

  return null;
}

function sanitizeDisplayFilename(rawName: string | null | undefined): string | null {
  if (!rawName) return null;
  const base = rawName.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[^a-zA-Z0-9._\s-]/g, "").trim().slice(0, 180);
  return cleaned.length > 0 ? cleaned : null;
}

export interface MediaAssetDTO {
  id: string;
  storageKey: string;
  publicUrl: string;
  originalFilename: string | null;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  altText: string | null;
  createdAt: string;
}

function toMediaAssetDTO(asset: MediaAsset): MediaAssetDTO {
  return {
    id: asset.id,
    storageKey: asset.storageKey,
    publicUrl: asset.publicUrl,
    originalFilename: asset.originalFilename,
    mimeType: asset.mimeType,
    byteSize: asset.byteSize,
    width: asset.width,
    height: asset.height,
    altText: asset.altText,
    createdAt: asset.createdAt.toISOString(),
  };
}

export class MediaService {
  private readonly prisma?: PrismaClient;
  private readonly storage: MediaStorageAdapter;
  private readonly rateLimiter: RateLimiter;

  constructor(options?: {
    prisma?: PrismaClient;
    storage?: MediaStorageAdapter;
    rateLimiter?: RateLimiter;
  }) {
    this.prisma = options?.prisma;
    this.storage = options?.storage ?? defaultMediaStorageAdapter;
    this.rateLimiter = options?.rateLimiter ?? defaultAdminUploadRateLimiter;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async uploadImage(
    admin: AuthenticatedSession,
    input: {
      buffer: Buffer;
      originalFilename?: string | null;
      altText?: string | null;
    },
    now: Date = new Date(),
  ): Promise<MediaAssetDTO> {
    const rate = this.rateLimiter.consume(
      `admin-upload:${admin.user.id}`,
      now.getTime(),
    );
    if (!rate.allowed) {
      throw new AuthError(
        429,
        "RATE_LIMITED",
        "Upload rate limit reached. Please wait a moment and try again.",
        rate.retryAfterSeconds,
      );
    }

    if (!input.buffer || input.buffer.length === 0) {
      throw new DomainError(400, "EMPTY_FILE", "Uploaded file is empty.");
    }

    if (input.buffer.length > MAX_MEDIA_UPLOAD_BYTES) {
      throw new DomainError(
        413,
        "FILE_TOO_LARGE",
        "Image exceeds the maximum allowed size of 5 MB.",
      );
    }

    const detected = detectAllowedImageMagicBytes(input.buffer);
    if (!detected) {
      throw new DomainError(
        422,
        "UNSUPPORTED_MEDIA_TYPE",
        "Only valid JPEG, PNG, or WebP images are permitted. SVG and executable files are rejected.",
      );
    }

    // Decode via Sharp with strict pixel bomb ceiling, inspect dimensions, strip metadata,
    // auto-orient, cap max edge, and re-encode into clean WebP.
    let outputBuffer: Buffer;
    let outputWidth: number;
    let outputHeight: number;
    try {
      const pipeline = sharp(input.buffer, {
        failOn: "error",
        limitInputPixels: MAX_MEDIA_INPUT_DIMENSION * MAX_MEDIA_INPUT_DIMENSION,
      });

      const meta = await pipeline.metadata();
      if (
        !meta.width ||
        !meta.height ||
        meta.width <= 0 ||
        meta.height <= 0 ||
        meta.width > MAX_MEDIA_INPUT_DIMENSION ||
        meta.height > MAX_MEDIA_INPUT_DIMENSION
      ) {
        throw new DomainError(
          422,
          "INVALID_IMAGE_DIMENSIONS",
          `Image dimensions must be between 1×1 and ${MAX_MEDIA_INPUT_DIMENSION}×${MAX_MEDIA_INPUT_DIMENSION} pixels.`,
        );
      }

      const rendered = await pipeline
        .rotate() // respects EXIF orientation before stripping EXIF metadata
        .resize({
          width: MAX_MEDIA_OUTPUT_DIMENSION,
          height: MAX_MEDIA_OUTPUT_DIMENSION,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 84 })
        .toBuffer({ resolveWithObject: true });

      outputBuffer = rendered.data;
      outputWidth = rendered.info.width;
      outputHeight = rendered.info.height;
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }
      throw new DomainError(
        422,
        "CORRUPT_IMAGE",
        "The uploaded file could not be decoded as a valid JPEG, PNG, or WebP image.",
      );
    }

    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    const storageKey = assertValidStorageKey(
      `${year}/${month}/${crypto.randomUUID()}.webp`,
    );
    const publicUrl = `/api/v1/media/${storageKey}`;
    const safeDisplayFilename = sanitizeDisplayFilename(input.originalFilename);
    const safeAlt = input.altText?.trim().slice(0, 255) || null;

    await this.storage.put(storageKey, outputBuffer);

    try {
      const created = await this.db.$transaction(async (tx) => {
        const asset = await tx.mediaAsset.create({
          data: {
            storageKey,
            publicUrl,
            originalFilename: safeDisplayFilename,
            mimeType: "image/webp",
            byteSize: outputBuffer.length,
            width: outputWidth,
            height: outputHeight,
            altText: safeAlt,
            uploadedById: admin.user.id,
          },
        });

        await recordAuditLog(tx, {
          actorUserId: admin.user.id,
          actorRole: admin.user.role,
          action: "MEDIA_UPLOADED",
          entityType: "MediaAsset",
          entityId: asset.id,
          metadata: {
            storageKey: asset.storageKey,
            mimeType: asset.mimeType,
            byteSize: asset.byteSize,
            width: asset.width,
            height: asset.height,
          },
        });

        return asset;
      });

      return toMediaAssetDTO(created);
    } catch (error) {
      await this.storage.delete(storageKey).catch(() => undefined);
      throw error;
    }
  }

  async listAssets(options: { page?: number; limit?: number; q?: string } = {}): Promise<{
    items: MediaAssetDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(60, Math.max(1, options.limit ?? 24));
    const q = options.q?.trim() || undefined;

    const where = q
      ? {
          OR: [
            { originalFilename: { contains: q, mode: "insensitive" as const } },
            { altText: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {};

    const [total, rows] = await Promise.all([
      this.db.mediaAsset.count({ where }),
      this.db.mediaAsset.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: rows.map(toMediaAssetDTO),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async readAssetBuffer(storageKey: string): Promise<Buffer | null> {
    const safeKey = assertValidStorageKey(storageKey);
    return this.storage.get(safeKey);
  }

  async deleteAsset(
    admin: AuthenticatedSession,
    assetId: string,
  ): Promise<{ deletedId: string }> {
    const existing = await this.db.mediaAsset.findUnique({
      where: { id: assetId },
    });
    if (!existing) {
      throw new DomainError(404, "MEDIA_NOT_FOUND", "Media asset was not found.");
    }

    // Protect live storefront/CMS records from broken image links
    const [prodImgRefs, catRefs, bannerRefs, blogRefs] = await Promise.all([
      this.db.productImage.count({ where: { url: existing.publicUrl } }),
      this.db.category.count({ where: { imageUrl: existing.publicUrl } }),
      this.db.banner.count({
        where: {
          OR: [
            { imageUrl: existing.publicUrl },
            { mobileImageUrl: existing.publicUrl },
          ],
        },
      }),
      this.db.blogPost.count({ where: { coverImageUrl: existing.publicUrl } }),
    ]);

    const totalRefs = prodImgRefs + catRefs + bannerRefs + blogRefs;
    if (totalRefs > 0) {
      throw new DomainError(
        409,
        "MEDIA_IN_USE",
        `This image is currently attached to ${totalRefs} active catalogue or content item${totalRefs === 1 ? "" : "s"}. Detach it before deleting.`,
      );
    }

    await this.db.$transaction(async (tx) => {
      await tx.mediaAsset.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "MEDIA_DELETED",
        entityType: "MediaAsset",
        entityId: existing.id,
        metadata: { storageKey: existing.storageKey },
      });
    });

    await this.storage.delete(existing.storageKey);
    return { deletedId: existing.id };
  }
}

export const defaultMediaService = new MediaService();
