import "server-only";
import type {
  Banner,
  BannerPlacement,
  BlogPost,
  CmsPage,
  Faq,
  Prisma,
  PrismaClient,
  Testimonial,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { isSafeMediaUrl } from "@/lib/media-url";
import { isSafeLinkHref } from "@/lib/safe-markdown";
import type {
  BannerDTO,
  BannerPlacementValue,
  BlogPostCardDTO,
  BlogPostDetailDTO,
  CmsPageDTO,
  FaqDTO,
  HomepageCmsDataDTO,
  PaginatedBlogPostsDTO,
  TestimonialDTO,
} from "@/types/content";

export const APPROVED_POLICY_SLUGS = new Set([
  "privacy-policy",
  "terms",
  "shipping-policy",
  "cancellation-policy",
  "refund-policy",
]);

function sanitizeOptionalImageUrl(url: string | null): string | null {
  if (!url) return null;
  return isSafeMediaUrl(url) ? url.trim() : null;
}

function sanitizeOptionalLinkUrl(url: string | null): string | null {
  if (!url) return null;
  return isSafeLinkHref(url) ? url.trim() : null;
}

function toCmsPageDTO(page: CmsPage): CmsPageDTO {
  return {
    id: page.id,
    slug: page.slug,
    title: page.title,
    titleHi: page.titleHi,
    subtitle: page.subtitle,
    subtitleHi: page.subtitleHi,
    bodyMarkdown: page.bodyMarkdown,
    bodyMarkdownHi: page.bodyMarkdownHi,
    isPolicy: page.isPolicy,
    isSyntheticDemo: page.isSyntheticDemo,
    publishedAt: page.publishedAt ? page.publishedAt.toISOString() : null,
    metaTitle: page.metaTitle,
    metaDescription: page.metaDescription,
    updatedAt: page.updatedAt.toISOString(),
  };
}

function toBlogPostCardDTO(post: BlogPost): BlogPostCardDTO {
  return {
    id: post.id,
    slug: post.slug,
    title: post.title,
    titleHi: post.titleHi,
    excerpt: post.excerpt,
    excerptHi: post.excerptHi,
    coverImageUrl: sanitizeOptionalImageUrl(post.coverImageUrl),
    authorName: post.authorName,
    categoryLabel: post.categoryLabel,
    isSyntheticDemo: post.isSyntheticDemo,
    publishedAt: post.publishedAt ? post.publishedAt.toISOString() : null,
  };
}

function toBlogPostDetailDTO(post: BlogPost): BlogPostDetailDTO {
  return {
    ...toBlogPostCardDTO(post),
    bodyMarkdown: post.bodyMarkdown,
    bodyMarkdownHi: post.bodyMarkdownHi,
    metaTitle: post.metaTitle,
    metaDescription: post.metaDescription,
    updatedAt: post.updatedAt.toISOString(),
  };
}

function toFaqDTO(faq: Faq): FaqDTO {
  return {
    id: faq.id,
    category: faq.category,
    productId: faq.productId,
    question: faq.question,
    questionHi: faq.questionHi,
    answer: faq.answer,
    answerHi: faq.answerHi,
    sortOrder: faq.sortOrder,
  };
}

function toTestimonialDTO(item: Testimonial): TestimonialDTO {
  return {
    id: item.id,
    customerName: item.customerName,
    city: item.city,
    rating: item.rating,
    quote: item.quote,
    quoteHi: item.quoteHi,
  };
}

function toBannerDTO(banner: Banner): BannerDTO {
  return {
    id: banner.id,
    placement: banner.placement,
    title: banner.title,
    titleHi: banner.titleHi,
    subtitle: banner.subtitle,
    subtitleHi: banner.subtitleHi,
    ctaLabel: banner.ctaLabel,
    ctaUrl: sanitizeOptionalLinkUrl(banner.ctaUrl),
    imageUrl: sanitizeOptionalImageUrl(banner.imageUrl),
    mobileImageUrl: sanitizeOptionalImageUrl(banner.mobileImageUrl),
    sortOrder: banner.sortOrder,
  };
}

export type PolicyPageResolution =
  | { state: "published"; page: CmsPageDTO }
  | { state: "pending_publication"; slug: string }
  | { state: "not_found" };

export class CmsService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  /**
   * Public CMS lookup: strictly returns PUBLISHED pages only.
   * Draft and archived pages are invisible on public endpoints/routes.
   */
  async getPublishedPageBySlug(slug: string): Promise<CmsPageDTO | null> {
    const page = await this.db.cmsPage.findFirst({
      where: {
        slug: slug.trim().toLowerCase(),
        status: "PUBLISHED",
      },
    });
    return page ? toCmsPageDTO(page) : null;
  }

  /**
   * Resolves a legal policy page safely: returns published policy text when approved
   * and published, or `pending_publication` without exposing draft legal text when
   * awaiting client sign-off.
   */
  async getPolicyPageResolution(slug: string): Promise<PolicyPageResolution> {
    const normalized = slug.trim().toLowerCase();
    if (!APPROVED_POLICY_SLUGS.has(normalized)) {
      return { state: "not_found" };
    }

    const published = await this.db.cmsPage.findFirst({
      where: {
        slug: normalized,
        status: "PUBLISHED",
        isPolicy: true,
      },
    });
    if (published) {
      return { state: "published", page: toCmsPageDTO(published) };
    }
    return { state: "pending_publication", slug: normalized };
  }

  async listPublishedBlogPosts(options: {
    page?: number;
    limit?: number;
    category?: string;
    q?: string;
  } = {}): Promise<PaginatedBlogPostsDTO> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(24, Math.max(1, options.limit ?? 9));
    const category = options.category?.trim() || undefined;
    const q = options.q?.trim() || undefined;

    const where: Prisma.BlogPostWhereInput = {
      status: "PUBLISHED",
      ...(category ? { categoryLabel: { equals: category, mode: "insensitive" } } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { excerpt: { contains: q, mode: "insensitive" } },
              { titleHi: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [total, posts, categoryRows] = await Promise.all([
      this.db.blogPost.count({ where }),
      this.db.blogPost.findMany({
        where,
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.blogPost.findMany({
        where: { status: "PUBLISHED", categoryLabel: { not: null } },
        select: { categoryLabel: true },
        distinct: ["categoryLabel"],
        orderBy: { categoryLabel: "asc" },
      }),
    ]);

    const categories = categoryRows
      .map((r) => r.categoryLabel)
      .filter((c): c is string => Boolean(c && c.trim().length > 0));

    return {
      items: posts.map(toBlogPostCardDTO),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      categories,
    };
  }

  async getPublishedBlogPostBySlug(
    slug: string,
  ): Promise<{ post: BlogPostDetailDTO; relatedPosts: BlogPostCardDTO[] } | null> {
    const normalized = slug.trim().toLowerCase();
    const post = await this.db.blogPost.findFirst({
      where: {
        slug: normalized,
        status: "PUBLISHED",
      },
    });
    if (!post) {
      return null;
    }

    const related = await this.db.blogPost.findMany({
      where: {
        status: "PUBLISHED",
        id: { not: post.id },
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 3,
    });

    return {
      post: toBlogPostDetailDTO(post),
      relatedPosts: related.map(toBlogPostCardDTO),
    };
  }

  async listPublishedFaqs(options: {
    category?: string;
    productId?: string;
  } = {}): Promise<FaqDTO[]> {
    const category = options.category?.trim() || undefined;
    const rows = await this.db.faq.findMany({
      where: {
        status: "PUBLISHED",
        ...(category ? { category: { equals: category, mode: "insensitive" } } : {}),
        ...(options.productId ? { productId: options.productId } : {}),
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return rows.map(toFaqDTO);
  }

  /**
   * Returns ONLY testimonials that are published AND explicitly marked with both
   * recorded customer consent and client approval. Never returns unverified quotes.
   */
  async listVerifiedTestimonials(): Promise<TestimonialDTO[]> {
    const rows = await this.db.testimonial.findMany({
      where: {
        status: "PUBLISHED",
        isVerifiedClientApproved: true,
        consentRecorded: true,
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return rows.map(toTestimonialDTO);
  }

  async listActiveBanners(
    placement?: BannerPlacementValue,
    now: Date = new Date(),
  ): Promise<BannerDTO[]> {
    const rows = await this.db.banner.findMany({
      where: {
        status: "PUBLISHED",
        ...(placement ? { placement: placement as BannerPlacement } : {}),
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return rows.map(toBannerDTO);
  }

  async getHomepageCmsData(now: Date = new Date()): Promise<HomepageCmsDataDTO> {
    const [banners, brandStoryPage, faqs, blogResult, testimonials] =
      await Promise.all([
        this.listActiveBanners(undefined, now),
        this.getPublishedPageBySlug("about"),
        this.listPublishedFaqs(),
        this.listPublishedBlogPosts({ page: 1, limit: 3 }),
        this.listVerifiedTestimonials(),
      ]);

    const heroBanner = banners.find((b) => b.placement === "HERO") ?? null;
    const promoBanner =
      banners.find((b) => b.placement === "PROMO_STRIP" || b.placement === "ANNOUNCEMENT_BAR") ??
      null;

    return {
      heroBanner,
      promoBanner,
      brandStoryPage,
      faqs: faqs.slice(0, 4),
      blogPosts: blogResult.items,
      testimonials,
    };
  }
}

export const defaultCmsService = new CmsService();
