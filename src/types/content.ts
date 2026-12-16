export type ContentStatusValue = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type BannerPlacementValue =
  | "ANNOUNCEMENT_BAR"
  | "HERO"
  | "PROMO_STRIP"
  | "OFFER_CARD";
export type EnquiryTypeValue =
  | "GENERAL"
  | "DEALERSHIP"
  | "NETWORK_MARKETING"
  | "CAREER";

export interface CmsPageDTO {
  id: string;
  slug: string;
  title: string;
  titleHi: string | null;
  subtitle: string | null;
  subtitleHi: string | null;
  bodyMarkdown: string;
  bodyMarkdownHi: string | null;
  isPolicy: boolean;
  isSyntheticDemo: boolean;
  publishedAt: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  updatedAt: string;
}

export interface BlogPostCardDTO {
  id: string;
  slug: string;
  title: string;
  titleHi: string | null;
  excerpt: string | null;
  excerptHi: string | null;
  coverImageUrl: string | null;
  authorName: string | null;
  categoryLabel: string | null;
  isSyntheticDemo: boolean;
  publishedAt: string | null;
}

export interface BlogPostDetailDTO extends BlogPostCardDTO {
  bodyMarkdown: string;
  bodyMarkdownHi: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  updatedAt: string;
}

export interface PaginatedBlogPostsDTO {
  items: BlogPostCardDTO[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  categories: string[];
}

export interface FaqDTO {
  id: string;
  category: string;
  productId: string | null;
  question: string;
  questionHi: string | null;
  answer: string;
  answerHi: string | null;
  sortOrder: number;
}

export interface TestimonialDTO {
  id: string;
  customerName: string;
  city: string | null;
  rating: number;
  quote: string;
  quoteHi: string | null;
}

export interface BannerDTO {
  id: string;
  placement: BannerPlacementValue;
  title: string;
  titleHi: string | null;
  subtitle: string | null;
  subtitleHi: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  sortOrder: number;
}

export interface HomepageCmsDataDTO {
  heroBanner: BannerDTO | null;
  promoBanner: BannerDTO | null;
  brandStoryPage: CmsPageDTO | null;
  faqs: FaqDTO[];
  blogPosts: BlogPostCardDTO[];
  testimonials: TestimonialDTO[];
}

export interface EnquirySubmissionResultDTO {
  referenceId: string;
  enquiryType: EnquiryTypeValue;
  submittedAt: string;
  message: string;
}
