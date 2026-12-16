import "server-only";
import {
  Prisma,
  type PrismaClient,
  type ReviewStatus,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { DomainError } from "@/server/services/domain-errors";
import type { AuthenticatedSession } from "@/types/auth";
import type { AdminReviewDTO, ProductReviewsSummaryDTO } from "@/types/commerce";

function sanitizeReviewPlainText(raw: string): string {
  // Strip control characters and null bytes; UI renders strictly as escaped text
  return raw.replaceAll(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

export class ReviewService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  /**
   * Public approved reviews + real aggregate rating for a product.
   * Only APPROVED reviews contribute to rating/count; returns null/0 when none exist.
   */
  async getPublicProductReviews(productId: string): Promise<ProductReviewsSummaryDTO> {
    const [agg, rows] = await Promise.all([
      this.db.review.aggregate({
        where: { productId, status: "APPROVED" },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      this.db.review.findMany({
        where: { productId, status: "APPROVED" },
        orderBy: { createdAt: "desc" },
        take: 30,
        include: {
          user: { select: { name: true } },
        },
      }),
    ]);

    const reviewCount = agg._count._all;
    const averageRating =
      reviewCount > 0 && agg._avg.rating !== null
        ? Math.round(agg._avg.rating * 10) / 10
        : null;

    return {
      averageRating,
      reviewCount,
      reviews: rows.map((row) => ({
        id: row.id,
        productId: row.productId,
        reviewerName: row.user.name,
        rating: row.rating,
        title: row.title,
        body: row.body,
        verifiedPurchase: true,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Submits a verified-purchase review strictly for an authenticated customer's
   * DELIVERED order containing the target product. Starts in `PENDING` moderation state.
   */
  async submitVerifiedReview(
    userId: string,
    productId: string,
    input: {
      orderId: string;
      rating: number;
      title?: string | null;
      body: string;
    },
  ): Promise<{ id: string; status: ReviewStatus }> {
    const order = await this.db.order.findFirst({
      where: {
        id: input.orderId,
        userId,
        fulfilmentStatus: "DELIVERED",
        items: { some: { productId } },
      },
      select: { id: true, orderNumber: true },
    });

    if (!order) {
      throw new DomainError(
        403,
        "VERIFIED_PURCHASE_REQUIRED",
        "Reviews are limited to customers with a delivered order containing this product.",
      );
    }

    const cleanTitle = input.title ? sanitizeReviewPlainText(input.title) : null;
    const cleanBody = sanitizeReviewPlainText(input.body);
    if (cleanBody.length < 10) {
      throw new DomainError(
        422,
        "VALIDATION_ERROR",
        "Review text must contain at least 10 characters.",
      );
    }

    try {
      const created = await this.db.$transaction(async (tx) => {
        const row = await tx.review.create({
          data: {
            productId,
            userId,
            orderId: order.id,
            rating: input.rating,
            title: cleanTitle && cleanTitle.length > 0 ? cleanTitle : null,
            body: cleanBody,
            status: "PENDING",
          },
          select: { id: true, status: true },
        });

        await recordAuditLog(tx, {
          actorUserId: userId,
          actorRole: "CUSTOMER",
          action: "REVIEW_SUBMITTED",
          entityType: "Review",
          entityId: row.id,
          metadata: {
            productId,
            orderId: order.id,
            orderNumber: order.orderNumber,
            rating: input.rating,
          },
        });

        return row;
      });

      return created;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        throw new DomainError(
          409,
          "REVIEW_ALREADY_SUBMITTED",
          "You have already submitted a review for this product from this order.",
        );
      }
      throw err;
    }
  }

  async listAdminReviews(query: {
    page: number;
    limit: number;
    status?: ReviewStatus;
    q?: string;
  }): Promise<{
    items: AdminReviewDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const where: Prisma.ReviewWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.q && query.q.trim().length > 0) {
      const search = query.q.trim();
      where.OR = [
        { body: { contains: search, mode: "insensitive" } },
        { title: { contains: search, mode: "insensitive" } },
        { product: { title: { contains: search, mode: "insensitive" } } },
        { user: { name: { contains: search, mode: "insensitive" } } },
        { order: { orderNumber: { contains: search, mode: "insensitive" } } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [total, rows] = await Promise.all([
      this.db.review.count({ where }),
      this.db.review.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
        include: {
          product: { select: { id: true, title: true, slug: true } },
          order: { select: { id: true, orderNumber: true } },
          user: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        productId: row.product.id,
        productTitle: row.product.title,
        productSlug: row.product.slug,
        orderId: row.order.id,
        orderNumber: row.order.orderNumber,
        userId: row.user.id,
        customerName: row.user.name,
        customerEmail: row.user.email,
        rating: row.rating,
        title: row.title,
        body: row.body,
        status: row.status,
        moderationReason: row.moderationReason,
        moderatedAt: row.moderatedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  /**
   * Admin moderation strictly changes `status` and moderation metadata without
   * altering the customer's authentic rating or review text.
   */
  async moderateReview(
    admin: AuthenticatedSession,
    reviewId: string,
    input: {
      status: "APPROVED" | "REJECTED" | "ARCHIVED";
      moderationReason?: string | null;
    },
    now: Date = new Date(),
  ): Promise<AdminReviewDTO> {
    const updated = await this.db.$transaction(async (tx) => {
      const existing = await tx.review.findUnique({ where: { id: reviewId } });
      if (!existing) {
        throw new DomainError(404, "REVIEW_NOT_FOUND", "Review not found.");
      }

      const row = await tx.review.update({
        where: { id: reviewId },
        data: {
          status: input.status,
          moderationReason: input.moderationReason ?? null,
          moderatedById: admin.user.id,
          moderatedAt: now,
        },
        include: {
          product: { select: { id: true, title: true, slug: true } },
          order: { select: { id: true, orderNumber: true } },
          user: { select: { id: true, name: true, email: true } },
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "REVIEW_MODERATED",
        entityType: "Review",
        entityId: row.id,
        metadata: {
          productId: row.productId,
          orderId: row.orderId,
          previousStatus: existing.status,
          newStatus: row.status,
        },
      });

      return row;
    });

    return {
      id: updated.id,
      productId: updated.product.id,
      productTitle: updated.product.title,
      productSlug: updated.product.slug,
      orderId: updated.order.id,
      orderNumber: updated.order.orderNumber,
      userId: updated.user.id,
      customerName: updated.user.name,
      customerEmail: updated.user.email,
      rating: updated.rating,
      title: updated.title,
      body: updated.body,
      status: updated.status,
      moderationReason: updated.moderationReason,
      moderatedAt: updated.moderatedAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    };
  }
}

export const defaultReviewService = new ReviewService();
