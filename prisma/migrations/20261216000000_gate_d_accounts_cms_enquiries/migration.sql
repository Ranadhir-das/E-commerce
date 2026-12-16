-- SASA Ayurveda — Gate D Controlled Additive Migration
-- Adds: addresses, cms_pages, blog_posts, faqs, testimonials, banners, enquiries
-- Preserves all existing Gate B and Gate C tables and data untouched.

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "BannerPlacement" AS ENUM ('ANNOUNCEMENT_BAR', 'HERO', 'PROMO_STRIP', 'OFFER_CARD');

-- CreateEnum
CREATE TYPE "EnquiryType" AS ENUM ('GENERAL', 'DEALERSHIP', 'NETWORK_MARKETING', 'CAREER');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'RESPONDED', 'CLOSED');

-- CreateTable
CREATE TABLE "addresses" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "label" VARCHAR(40),
    "recipient_name" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "line1" VARCHAR(255) NOT NULL,
    "line2" VARCHAR(255),
    "landmark" VARCHAR(150),
    "city" VARCHAR(100) NOT NULL,
    "state" VARCHAR(100) NOT NULL,
    "postal_code" VARCHAR(12) NOT NULL,
    "country" VARCHAR(2) NOT NULL DEFAULT 'IN',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cms_pages" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "title_hi" VARCHAR(220),
    "subtitle" VARCHAR(320),
    "subtitle_hi" VARCHAR(340),
    "body_markdown" TEXT NOT NULL,
    "body_markdown_hi" TEXT,
    "is_policy" BOOLEAN NOT NULL DEFAULT false,
    "is_synthetic_demo" BOOLEAN NOT NULL DEFAULT false,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "meta_title" VARCHAR(160),
    "meta_description" VARCHAR(320),
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "cms_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blog_posts" (
    "id" UUID NOT NULL,
    "title" VARCHAR(220) NOT NULL,
    "title_hi" VARCHAR(240),
    "slug" VARCHAR(220) NOT NULL,
    "excerpt" TEXT,
    "excerpt_hi" TEXT,
    "body_markdown" TEXT NOT NULL,
    "body_markdown_hi" TEXT,
    "cover_image_url" TEXT,
    "author_name" VARCHAR(120),
    "category_label" VARCHAR(80),
    "is_synthetic_demo" BOOLEAN NOT NULL DEFAULT false,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "meta_title" VARCHAR(160),
    "meta_description" VARCHAR(320),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faqs" (
    "id" UUID NOT NULL,
    "category" VARCHAR(80) NOT NULL DEFAULT 'General',
    "product_id" UUID,
    "question" TEXT NOT NULL,
    "question_hi" TEXT,
    "answer" TEXT NOT NULL,
    "answer_hi" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "is_synthetic_demo" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "faqs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "testimonials" (
    "id" UUID NOT NULL,
    "customer_name" VARCHAR(120) NOT NULL,
    "city" VARCHAR(100),
    "rating" INTEGER NOT NULL DEFAULT 5,
    "quote" TEXT NOT NULL,
    "quote_hi" TEXT,
    "consent_recorded" BOOLEAN NOT NULL DEFAULT false,
    "is_verified_client_approved" BOOLEAN NOT NULL DEFAULT false,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "testimonials_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "testimonials_rating_check" CHECK ("rating" >= 1 AND "rating" <= 5)
);

-- CreateTable
CREATE TABLE "banners" (
    "id" UUID NOT NULL,
    "placement" "BannerPlacement" NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "title_hi" VARCHAR(220),
    "subtitle" VARCHAR(320),
    "subtitle_hi" VARCHAR(340),
    "cta_label" VARCHAR(80),
    "cta_url" VARCHAR(255),
    "image_url" TEXT,
    "mobile_image_url" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "is_synthetic_demo" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "banners_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "banners_schedule_check" CHECK ("starts_at" IS NULL OR "ends_at" IS NULL OR "ends_at" > "starts_at")
);

-- CreateTable
CREATE TABLE "enquiries" (
    "id" UUID NOT NULL,
    "enquiry_type" "EnquiryType" NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "company_or_experience" VARCHAR(200),
    "subject" VARCHAR(200),
    "message" TEXT NOT NULL,
    "consent_accepted" BOOLEAN NOT NULL DEFAULT true,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'NEW',
    "admin_notes" TEXT,
    "ip_hash" CHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "addresses_user_id_is_default_idx" ON "addresses"("user_id", "is_default");

-- CreateIndex
CREATE INDEX "addresses_user_id_created_at_idx" ON "addresses"("user_id", "created_at" DESC);

-- Guarantee strictly at most ONE default shipping address per customer even under concurrent requests
CREATE UNIQUE INDEX "addresses_one_default_per_user_idx" ON "addresses"("user_id") WHERE ("is_default" = true);

-- CreateIndex
CREATE UNIQUE INDEX "cms_pages_slug_key" ON "cms_pages"("slug");

-- CreateIndex
CREATE INDEX "cms_pages_status_is_policy_idx" ON "cms_pages"("status", "is_policy");

-- CreateIndex
CREATE INDEX "cms_pages_slug_status_idx" ON "cms_pages"("slug", "status");

-- CreateIndex
CREATE UNIQUE INDEX "blog_posts_slug_key" ON "blog_posts"("slug");

-- CreateIndex
CREATE INDEX "blog_posts_status_published_at_idx" ON "blog_posts"("status", "published_at" DESC);

-- CreateIndex
CREATE INDEX "faqs_status_category_sort_order_idx" ON "faqs"("status", "category", "sort_order");

-- CreateIndex
CREATE INDEX "faqs_product_id_status_idx" ON "faqs"("product_id", "status");

-- CreateIndex
CREATE INDEX "testimonials_status_is_verified_client_approved_sort_order_idx" ON "testimonials"("status", "is_verified_client_approved", "sort_order");

-- CreateIndex
CREATE INDEX "banners_placement_status_sort_order_idx" ON "banners"("placement", "status", "sort_order");

-- CreateIndex
CREATE INDEX "enquiries_enquiry_type_status_created_at_idx" ON "enquiries"("enquiry_type", "status", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cms_pages" ADD CONSTRAINT "cms_pages_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faqs" ADD CONSTRAINT "faqs_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
