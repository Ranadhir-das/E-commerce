import "server-only";
import type {
  Banner,
  BlogPost,
  CmsPage,
  ContentStatus,
  Faq,
  Prisma,
  PrismaClient,
  Testimonial,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { DomainError } from "@/server/services/domain-errors";
import {
  RESERVED_SYSTEM_SLUGS,
  type adminBannerSchema,
  type adminBlogPostSchema,
  type adminCmsPageSchema,
  type adminFaqSchema,
  type adminTestimonialSchema,
} from "@/server/validation/admin";
import type { AuthenticatedSession } from "@/types/auth";
import type { z } from "zod";

export const LOCKED_SYSTEM_CMS_SLUGS = new Set([
  "about",
  "how-it-works",
  "dealership",
  "network-marketing",
  "careers",
  "privacy-policy",
  "terms",
  "shipping-policy",
  "cancellation-policy",
  "refund-policy",
]);

export interface AdminCmsPageDTO {
  id: string;
  slug: string;
  title: string;
  titleHi: string | null;
  subtitle: string | null;
  subtitleHi: string | null;
  bodyMarkdown: string;
  bodyMarkdownHi: string | null;
  isPolicy: boolean;
  isSystemSlugLocked: boolean;
  isSyntheticDemo: boolean;
  status: ContentStatus;
  publishedAt: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBannerDTO {
  id: string;
  placement: "ANNOUNCEMENT_BAR" | "HERO" | "PROMO_STRIP" | "OFFER_CARD";
  title: string;
  titleHi: string | null;
  subtitle: string | null;
  subtitleHi: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  altText: string | null;
  status: ContentStatus;
  sortOrder: number;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBlogPostDTO {
  id: string;
  title: string;
  titleHi: string | null;
  slug: string;
  excerpt: string | null;
  excerptHi: string | null;
  bodyMarkdown: string;
  bodyMarkdownHi: string | null;
  coverImageUrl: string | null;
  authorName: string | null;
  categoryLabel: string | null;
  isSyntheticDemo: boolean;
  status: ContentStatus;
  publishedAt: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminFaqDTO {
  id: string;
  category: string;
  productId: string | null;
  question: string;
  questionHi: string | null;
  answer: string;
  answerHi: string | null;
  status: ContentStatus;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTestimonialDTO {
  id: string;
  customerName: string;
  city: string | null;
  rating: number;
  quote: string;
  quoteHi: string | null;
  consentRecorded: boolean;
  isVerifiedClientApproved: boolean;
  status: ContentStatus;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

function toCmsPageDTO(p: CmsPage): AdminCmsPageDTO {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    titleHi: p.titleHi,
    subtitle: p.subtitle,
    subtitleHi: p.subtitleHi,
    bodyMarkdown: p.bodyMarkdown,
    bodyMarkdownHi: p.bodyMarkdownHi,
    isPolicy: p.isPolicy,
    isSystemSlugLocked: LOCKED_SYSTEM_CMS_SLUGS.has(p.slug),
    isSyntheticDemo: p.isSyntheticDemo,
    status: p.status,
    publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
    metaTitle: p.metaTitle,
    metaDescription: p.metaDescription,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

function toBannerDTO(b: Banner): AdminBannerDTO {
  return {
    id: b.id,
    placement: b.placement,
    title: b.title,
    titleHi: b.titleHi,
    subtitle: b.subtitle,
    subtitleHi: b.subtitleHi,
    ctaLabel: b.ctaLabel,
    ctaUrl: b.ctaUrl,
    imageUrl: b.imageUrl,
    mobileImageUrl: b.mobileImageUrl,
    altText: b.altText,
    status: b.status,
    sortOrder: b.sortOrder,
    startsAt: b.startsAt ? b.startsAt.toISOString() : null,
    endsAt: b.endsAt ? b.endsAt.toISOString() : null,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

function toBlogPostDTO(p: BlogPost): AdminBlogPostDTO {
  return {
    id: p.id,
    title: p.title,
    titleHi: p.titleHi,
    slug: p.slug,
    excerpt: p.excerpt,
    excerptHi: p.excerptHi,
    bodyMarkdown: p.bodyMarkdown,
    bodyMarkdownHi: p.bodyMarkdownHi,
    coverImageUrl: p.coverImageUrl,
    authorName: p.authorName,
    categoryLabel: p.categoryLabel,
    isSyntheticDemo: p.isSyntheticDemo,
    status: p.status,
    publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
    metaTitle: p.metaTitle,
    metaDescription: p.metaDescription,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

function toFaqDTO(f: Faq): AdminFaqDTO {
  return {
    id: f.id,
    category: f.category,
    productId: f.productId,
    question: f.question,
    questionHi: f.questionHi,
    answer: f.answer,
    answerHi: f.answerHi,
    status: f.status,
    sortOrder: f.sortOrder,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  };
}

function toTestimonialDTO(t: Testimonial): AdminTestimonialDTO {
  return {
    id: t.id,
    customerName: t.customerName,
    city: t.city,
    rating: t.rating,
    quote: t.quote,
    quoteHi: t.quoteHi,
    consentRecorded: t.consentRecorded,
    isVerifiedClientApproved: t.isVerifiedClientApproved,
    status: t.status,
    sortOrder: t.sortOrder,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export class AdminContentService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  // =========================================================================
  // CMS PAGES
  // =========================================================================

  async listPages(options: { status?: ContentStatus; q?: string } = {}): Promise<AdminCmsPageDTO[]> {
    const q = options.q?.trim();
    const rows = await this.db.cmsPage.findMany({
      where: {
        ...(options.status ? { status: options.status } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { slug: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ isPolicy: "asc" }, { slug: "asc" }],
    });
    return rows.map(toCmsPageDTO);
  }

  async getPageById(id: string): Promise<AdminCmsPageDTO> {
    const page = await this.db.cmsPage.findUnique({ where: { id } });
    if (!page) {
      throw new DomainError(404, "CMS_PAGE_NOT_FOUND", "CMS page not found.");
    }
    return toCmsPageDTO(page);
  }

  async createPage(
    admin: AuthenticatedSession,
    input: z.infer<typeof adminCmsPageSchema>,
  ): Promise<AdminCmsPageDTO> {
    const slug = input.slug.trim().toLowerCase();
    if (RESERVED_SYSTEM_SLUGS.has(slug)) {
      throw new DomainError(
        422,
        "RESERVED_SLUG",
        `Slug "${slug}" is reserved for core platform routes and cannot be used for a CMS page.`,
      );
    }

    const existing = await this.db.cmsPage.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existing) {
      throw new DomainError(409, "DUPLICATE_SLUG", `A CMS page with slug "${slug}" already exists.`);
    }

    const created = await this.db.$transaction(async (tx) => {
      const page = await tx.cmsPage.create({
        data: {
          slug,
          title: input.title,
          titleHi: input.titleHi,
          subtitle: input.subtitle,
          subtitleHi: input.subtitleHi,
          bodyMarkdown: input.bodyMarkdown,
          bodyMarkdownHi: input.bodyMarkdownHi,
          isPolicy: input.isPolicy,
          status: input.status,
          publishedAt: input.status === "PUBLISHED" ? new Date() : null,
          metaTitle: input.metaTitle,
          metaDescription: input.metaDescription,
          updatedById: admin.user.id,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "CMS_PAGE_CREATED",
        entityType: "CmsPage",
        entityId: page.id,
        metadata: { slug: page.slug, status: page.status, isPolicy: page.isPolicy },
      });

      return page;
    });

    return toCmsPageDTO(created);
  }

  async updatePage(
    admin: AuthenticatedSession,
    id: string,
    input: z.infer<typeof adminCmsPageSchema>,
  ): Promise<AdminCmsPageDTO> {
    const existing = await this.db.cmsPage.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "CMS_PAGE_NOT_FOUND", "CMS page not found.");
    }

    const nextSlug = input.slug.trim().toLowerCase();
    if (LOCKED_SYSTEM_CMS_SLUGS.has(existing.slug) && nextSlug !== existing.slug) {
      throw new DomainError(
        409,
        "LOCKED_SYSTEM_SLUG",
        `The URL slug "${existing.slug}" is tied to a public route and cannot be renamed.`,
      );
    }
    if (RESERVED_SYSTEM_SLUGS.has(nextSlug)) {
      throw new DomainError(
        422,
        "RESERVED_SLUG",
        `Slug "${nextSlug}" is reserved for core platform routes.`,
      );
    }

    if (nextSlug !== existing.slug) {
      const conflict = await this.db.cmsPage.findUnique({
        where: { slug: nextSlug },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new DomainError(409, "DUPLICATE_SLUG", `A CMS page with slug "${nextSlug}" already exists.`);
      }
    }

    const publishedAt =
      input.status === "PUBLISHED" ? existing.publishedAt ?? new Date() : existing.publishedAt;

    const updated = await this.db.$transaction(async (tx) => {
      const page = await tx.cmsPage.update({
        where: { id },
        data: {
          slug: nextSlug,
          title: input.title,
          titleHi: input.titleHi,
          subtitle: input.subtitle,
          subtitleHi: input.subtitleHi,
          bodyMarkdown: input.bodyMarkdown,
          bodyMarkdownHi: input.bodyMarkdownHi,
          isPolicy: input.isPolicy,
          status: input.status,
          publishedAt,
          metaTitle: input.metaTitle,
          metaDescription: input.metaDescription,
          updatedById: admin.user.id,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action:
          existing.status !== "PUBLISHED" && input.status === "PUBLISHED"
            ? "CMS_PAGE_PUBLISHED"
            : "CMS_PAGE_UPDATED",
        entityType: "CmsPage",
        entityId: page.id,
        metadata: {
          slug: page.slug,
          previousStatus: existing.status,
          status: page.status,
        },
      });

      return page;
    });

    return toCmsPageDTO(updated);
  }

  // =========================================================================
  // HOMEPAGE BANNERS
  // =========================================================================

  async listBanners(): Promise<AdminBannerDTO[]> {
    const rows = await this.db.banner.findMany({
      orderBy: [{ placement: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return rows.map(toBannerDTO);
  }

  async createBanner(
    admin: AuthenticatedSession,
    input: z.infer<typeof adminBannerSchema>,
  ): Promise<AdminBannerDTO> {
    const created = await this.db.$transaction(async (tx) => {
      const banner = await tx.banner.create({
        data: {
          placement: input.placement,
          title: input.title,
          titleHi: input.titleHi,
          subtitle: input.subtitle,
          subtitleHi: input.subtitleHi,
          ctaLabel: input.ctaLabel,
          ctaUrl: input.ctaUrl,
          imageUrl: input.imageUrl,
          mobileImageUrl: input.mobileImageUrl,
          altText: input.altText,
          status: input.status,
          sortOrder: input.sortOrder,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "BANNER_CREATED",
        entityType: "Banner",
        entityId: banner.id,
        metadata: { placement: banner.placement, status: banner.status, title: banner.title },
      });

      return banner;
    });

    return toBannerDTO(created);
  }

  async updateBanner(
    admin: AuthenticatedSession,
    id: string,
    input: z.infer<typeof adminBannerSchema>,
  ): Promise<AdminBannerDTO> {
    const existing = await this.db.banner.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "BANNER_NOT_FOUND", "Banner not found.");
    }

    const updated = await this.db.$transaction(async (tx) => {
      const banner = await tx.banner.update({
        where: { id },
        data: {
          placement: input.placement,
          title: input.title,
          titleHi: input.titleHi,
          subtitle: input.subtitle,
          subtitleHi: input.subtitleHi,
          ctaLabel: input.ctaLabel,
          ctaUrl: input.ctaUrl,
          imageUrl: input.imageUrl,
          mobileImageUrl: input.mobileImageUrl,
          altText: input.altText,
          status: input.status,
          sortOrder: input.sortOrder,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "BANNER_UPDATED",
        entityType: "Banner",
        entityId: banner.id,
        metadata: {
          placement: banner.placement,
          previousStatus: existing.status,
          status: banner.status,
        },
      });

      return banner;
    });

    return toBannerDTO(updated);
  }

  async deleteBanner(admin: AuthenticatedSession, id: string): Promise<void> {
    const existing = await this.db.banner.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "BANNER_NOT_FOUND", "Banner not found.");
    }

    await this.db.$transaction(async (tx) => {
      await tx.banner.delete({ where: { id } });
      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "BANNER_DELETED",
        entityType: "Banner",
        entityId: id,
        metadata: { placement: existing.placement, title: existing.title },
      });
    });
  }

  // =========================================================================
  // BLOG POSTS
  // =========================================================================

  async listBlogPosts(options: {
    page?: number;
    limit?: number;
    q?: string;
    status?: ContentStatus;
  } = {}): Promise<{
    items: AdminBlogPostDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 20));
    const q = options.q?.trim();

    const where: Prisma.BlogPostWhereInput = {
      ...(options.status ? { status: options.status } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { slug: { contains: q, mode: "insensitive" } },
              { categoryLabel: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.db.blogPost.count({ where }),
      this.db.blogPost.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: rows.map(toBlogPostDTO),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getBlogPostById(id: string): Promise<AdminBlogPostDTO> {
    const post = await this.db.blogPost.findUnique({ where: { id } });
    if (!post) {
      throw new DomainError(404, "BLOG_POST_NOT_FOUND", "Blog article not found.");
    }
    return toBlogPostDTO(post);
  }

  async createBlogPost(
    admin: AuthenticatedSession,
    input: z.infer<typeof adminBlogPostSchema>,
  ): Promise<AdminBlogPostDTO> {
    const slug = input.slug.trim().toLowerCase();
    const existing = await this.db.blogPost.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existing) {
      throw new DomainError(409, "DUPLICATE_SLUG", `A blog article with slug "${slug}" already exists.`);
    }

    const created = await this.db.$transaction(async (tx) => {
      const post = await tx.blogPost.create({
        data: {
          title: input.title,
          titleHi: input.titleHi,
          slug,
          excerpt: input.excerpt,
          excerptHi: input.excerptHi,
          bodyMarkdown: input.bodyMarkdown,
          bodyMarkdownHi: input.bodyMarkdownHi,
          coverImageUrl: input.coverImageUrl,
          authorName: input.authorName,
          categoryLabel: input.categoryLabel,
          status: input.status,
          publishedAt:
            input.publishedAt ?? (input.status === "PUBLISHED" ? new Date() : null),
          metaTitle: input.metaTitle,
          metaDescription: input.metaDescription,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "BLOG_POST_CREATED",
        entityType: "BlogPost",
        entityId: post.id,
        metadata: { slug: post.slug, status: post.status },
      });

      return post;
    });

    return toBlogPostDTO(created);
  }

  async updateBlogPost(
    admin: AuthenticatedSession,
    id: string,
    input: z.infer<typeof adminBlogPostSchema>,
  ): Promise<AdminBlogPostDTO> {
    const existing = await this.db.blogPost.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "BLOG_POST_NOT_FOUND", "Blog article not found.");
    }

    const slug = input.slug.trim().toLowerCase();
    if (slug !== existing.slug) {
      const conflict = await this.db.blogPost.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new DomainError(409, "DUPLICATE_SLUG", `A blog article with slug "${slug}" already exists.`);
      }
    }

    const publishedAt =
      input.publishedAt ??
      (input.status === "PUBLISHED" ? existing.publishedAt ?? new Date() : existing.publishedAt);

    const updated = await this.db.$transaction(async (tx) => {
      const post = await tx.blogPost.update({
        where: { id },
        data: {
          title: input.title,
          titleHi: input.titleHi,
          slug,
          excerpt: input.excerpt,
          excerptHi: input.excerptHi,
          bodyMarkdown: input.bodyMarkdown,
          bodyMarkdownHi: input.bodyMarkdownHi,
          coverImageUrl: input.coverImageUrl,
          authorName: input.authorName,
          categoryLabel: input.categoryLabel,
          status: input.status,
          publishedAt,
          metaTitle: input.metaTitle,
          metaDescription: input.metaDescription,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "BLOG_POST_UPDATED",
        entityType: "BlogPost",
        entityId: post.id,
        metadata: {
          slug: post.slug,
          previousStatus: existing.status,
          status: post.status,
        },
      });

      return post;
    });

    return toBlogPostDTO(updated);
  }

  async archiveBlogPost(admin: AuthenticatedSession, id: string): Promise<AdminBlogPostDTO> {
    const existing = await this.db.blogPost.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "BLOG_POST_NOT_FOUND", "Blog article not found.");
    }

    const archived = await this.db.$transaction(async (tx) => {
      const post = await tx.blogPost.update({
        where: { id },
        data: { status: "ARCHIVED" },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "BLOG_POST_ARCHIVED",
        entityType: "BlogPost",
        entityId: post.id,
        metadata: { slug: post.slug },
      });

      return post;
    });

    return toBlogPostDTO(archived);
  }

  // =========================================================================
  // FAQS
  // =========================================================================

  async listFaqs(options: {
    q?: string;
    status?: ContentStatus;
    category?: string;
  } = {}): Promise<AdminFaqDTO[]> {
    const q = options.q?.trim();
    const category = options.category?.trim();
    const rows = await this.db.faq.findMany({
      where: {
        ...(options.status ? { status: options.status } : {}),
        ...(category ? { category: { equals: category, mode: "insensitive" } } : {}),
        ...(q
          ? {
              OR: [
                { question: { contains: q, mode: "insensitive" } },
                { answer: { contains: q, mode: "insensitive" } },
                { category: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return rows.map(toFaqDTO);
  }

  async createFaq(
    admin: AuthenticatedSession,
    input: z.infer<typeof adminFaqSchema>,
  ): Promise<AdminFaqDTO> {
    const created = await this.db.$transaction(async (tx) => {
      const faq = await tx.faq.create({
        data: {
          category: input.category,
          productId: input.productId,
          question: input.question,
          questionHi: input.questionHi,
          answer: input.answer,
          answerHi: input.answerHi,
          status: input.status,
          sortOrder: input.sortOrder,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "FAQ_CREATED",
        entityType: "Faq",
        entityId: faq.id,
        metadata: { category: faq.category, status: faq.status },
      });

      return faq;
    });

    return toFaqDTO(created);
  }

  async updateFaq(
    admin: AuthenticatedSession,
    id: string,
    input: z.infer<typeof adminFaqSchema>,
  ): Promise<AdminFaqDTO> {
    const existing = await this.db.faq.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "FAQ_NOT_FOUND", "FAQ entry not found.");
    }

    const updated = await this.db.$transaction(async (tx) => {
      const faq = await tx.faq.update({
        where: { id },
        data: {
          category: input.category,
          productId: input.productId,
          question: input.question,
          questionHi: input.questionHi,
          answer: input.answer,
          answerHi: input.answerHi,
          status: input.status,
          sortOrder: input.sortOrder,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "FAQ_UPDATED",
        entityType: "Faq",
        entityId: faq.id,
        metadata: {
          category: faq.category,
          previousStatus: existing.status,
          status: faq.status,
        },
      });

      return faq;
    });

    return toFaqDTO(updated);
  }

  async deleteFaq(admin: AuthenticatedSession, id: string): Promise<void> {
    const existing = await this.db.faq.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "FAQ_NOT_FOUND", "FAQ entry not found.");
    }

    await this.db.$transaction(async (tx) => {
      await tx.faq.delete({ where: { id } });
      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "FAQ_DELETED",
        entityType: "Faq",
        entityId: id,
        metadata: { category: existing.category },
      });
    });
  }

  // =========================================================================
  // TESTIMONIALS (Consent + Client Verification strictly enforced!)
  // =========================================================================

  async listTestimonials(): Promise<AdminTestimonialDTO[]> {
    const rows = await this.db.testimonial.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return rows.map(toTestimonialDTO);
  }

  async createTestimonial(
    admin: AuthenticatedSession,
    input: z.infer<typeof adminTestimonialSchema>,
  ): Promise<AdminTestimonialDTO> {
    if (
      input.status === "PUBLISHED" &&
      (!input.consentRecorded || !input.isVerifiedClientApproved)
    ) {
      throw new DomainError(
        422,
        "TESTIMONIAL_VERIFICATION_REQUIRED",
        "Testimonials cannot be published without both recorded customer consent and client verification.",
      );
    }

    const created = await this.db.$transaction(async (tx) => {
      const testimonial = await tx.testimonial.create({
        data: {
          customerName: input.customerName,
          city: input.city,
          rating: input.rating,
          quote: input.quote,
          quoteHi: input.quoteHi,
          consentRecorded: input.consentRecorded,
          isVerifiedClientApproved: input.isVerifiedClientApproved,
          status: input.status,
          sortOrder: input.sortOrder,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "TESTIMONIAL_CREATED",
        entityType: "Testimonial",
        entityId: testimonial.id,
        metadata: {
          customerName: testimonial.customerName,
          status: testimonial.status,
          consentRecorded: testimonial.consentRecorded,
          isVerifiedClientApproved: testimonial.isVerifiedClientApproved,
        },
      });

      return testimonial;
    });

    return toTestimonialDTO(created);
  }

  async updateTestimonial(
    admin: AuthenticatedSession,
    id: string,
    input: z.infer<typeof adminTestimonialSchema>,
  ): Promise<AdminTestimonialDTO> {
    const existing = await this.db.testimonial.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "TESTIMONIAL_NOT_FOUND", "Testimonial not found.");
    }

    if (
      input.status === "PUBLISHED" &&
      (!input.consentRecorded || !input.isVerifiedClientApproved)
    ) {
      throw new DomainError(
        422,
        "TESTIMONIAL_VERIFICATION_REQUIRED",
        "Testimonials cannot be published without both recorded customer consent and client verification.",
      );
    }

    const updated = await this.db.$transaction(async (tx) => {
      const testimonial = await tx.testimonial.update({
        where: { id },
        data: {
          customerName: input.customerName,
          city: input.city,
          rating: input.rating,
          quote: input.quote,
          quoteHi: input.quoteHi,
          consentRecorded: input.consentRecorded,
          isVerifiedClientApproved: input.isVerifiedClientApproved,
          status: input.status,
          sortOrder: input.sortOrder,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "TESTIMONIAL_UPDATED",
        entityType: "Testimonial",
        entityId: testimonial.id,
        metadata: {
          customerName: testimonial.customerName,
          previousStatus: existing.status,
          status: testimonial.status,
          consentRecorded: testimonial.consentRecorded,
          isVerifiedClientApproved: testimonial.isVerifiedClientApproved,
        },
      });

      return testimonial;
    });

    return toTestimonialDTO(updated);
  }

  async deleteTestimonial(admin: AuthenticatedSession, id: string): Promise<void> {
    const existing = await this.db.testimonial.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "TESTIMONIAL_NOT_FOUND", "Testimonial not found.");
    }

    await this.db.$transaction(async (tx) => {
      await tx.testimonial.delete({ where: { id } });
      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "TESTIMONIAL_DELETED",
        entityType: "Testimonial",
        entityId: id,
        metadata: { customerName: existing.customerName },
      });
    });
  }
}

export const defaultAdminContentService = new AdminContentService();
