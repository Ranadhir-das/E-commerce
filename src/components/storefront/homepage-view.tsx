import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Leaf,
  MessageCircle,
  Quote,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { PageContainer } from "@/components/ui/container";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ProductCard } from "@/components/ui/product-card";
import { buildWhatsAppUrl, SITE_CONFIG } from "@/config/site";
import type { CategoryTreeNode, ProductCardSummaryDTO } from "@/types/storefront";
import type { HomepageCmsDataDTO } from "@/types/content";

export interface HomepageViewProps {
  categories: CategoryTreeNode[];
  featuredProducts: ProductCardSummaryDTO[];
  comboOffers: ProductCardSummaryDTO[];
  totalPublishedProducts: number;
  cms?: HomepageCmsDataDTO;
}

export function HomepageView({
  categories,
  featuredProducts,
  comboOffers,
  totalPublishedProducts,
  cms,
}: HomepageViewProps) {
  const heroProduct = featuredProducts[0] ?? null;
  const heroBanner = cms?.heroBanner ?? null;
  const blogPosts = cms?.blogPosts ?? [];
  const faqs = cms?.faqs ?? [];
  const testimonials = cms?.testimonials ?? [];

  const heroTitle =
    heroBanner?.title ??
    "Rooted in Classical Ayurveda, Crafted for Everyday Balance";
  const heroTitleHi = heroBanner?.titleHi ?? SITE_CONFIG.brandTaglineHi;
  const heroSubtitle =
    heroBanner?.subtitle ??
    "Explore authentic botanical formulations, single-pack essentials, and curated routine combos designed around transparent ingredients and mindful daily care.";
  const heroCtaLabel = heroBanner?.ctaLabel ?? "Shop All Formulations";
  const heroCtaHref = heroBanner?.ctaUrl ?? "/shop";

  return (
    <div>
      {/* 1. Botanical Luxury Hero Band — CMS Hero Banner + Featured Product */}
      <section className="relative overflow-hidden border-b border-[#C6A15B]/40 bg-[#12372A] text-[#FAF7EF]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full border border-[#C6A15B]/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full border border-[#6B8E67]/15"
        />

        <PageContainer className="relative py-12 sm:py-16 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Editorial Copy */}
            <div className="space-y-5 lg:col-span-7">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#E8D09B]">
                <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                <span>SASA Ayurveda · Kareli, Madhya Pradesh</span>
              </p>

              <h1 className="font-serif text-3xl font-semibold leading-[1.12] tracking-[-0.02em] text-[#FAF7EF] sm:text-5xl lg:text-[3.35rem]">
                {heroTitle}
              </h1>

              {heroTitleHi && (
                <p lang="hi" className="text-base font-medium text-[#E8D09B] sm:text-lg">
                  {heroTitleHi}
                </p>
              )}

              <p className="max-w-xl text-sm leading-relaxed text-[#D6E1DB] sm:text-base">
                {heroSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <ButtonLink
                  href={heroCtaHref}
                  variant="gold"
                  size="lg"
                  className="bg-[#FAF7EF] text-[#12372A] border-[#E8D09B] hover:bg-[#F2ECE0]"
                >
                  {heroCtaLabel}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </ButtonLink>
                <ButtonLink
                  href="/how-it-works"
                  variant="ghost"
                  size="lg"
                  className="border border-[#3D6A57] text-[#FAF7EF] hover:bg-[#1D4E3C] hover:text-white"
                >
                  How It Works
                </ButtonLink>
              </div>

              {/* Clean Store Highlights */}
              <dl className="grid grid-cols-3 gap-4 border-t border-[#265442] pt-6 text-xs sm:max-w-lg sm:text-sm">
                <div>
                  <dt className="text-[#D6E1DB]">Catalogue</dt>
                  <dd className="mt-0.5 font-serif text-lg font-semibold text-[#FAF7EF]">
                    {totalPublishedProducts} Items
                  </dd>
                </div>
                <div>
                  <dt className="text-[#D6E1DB]">Categories</dt>
                  <dd className="mt-0.5 font-serif text-lg font-semibold text-[#FAF7EF]">
                    {categories.length} Wellness Lines
                  </dd>
                </div>
                <div>
                  <dt className="text-[#D6E1DB]">Support</dt>
                  <dd className="mt-0.5 font-serif text-lg font-semibold text-[#E8D09B]">
                    Direct WhatsApp
                  </dd>
                </div>
              </dl>
            </div>

            {/* Featured Vessel Visual Showcase */}
            <div className="lg:col-span-5">
              <div className="mx-auto max-w-md overflow-hidden rounded-[12px] border border-[#C6A15B]/45 bg-[#0D291F] shadow-[0_24px_48px_rgba(0,0,0,0.3)]">
                <div className="aspect-[4/4] bg-[#F2ECE0]">
                  <Image
                    src={
                      heroBanner?.imageUrl ??
                      heroProduct?.primaryImage?.url ??
                      "/images/catalogue/amber-apothecary-bottle.svg"
                    }
                    alt={
                      heroProduct?.primaryImage?.altText ??
                      "SASA Ayurveda featured botanical formulation"
                    }
                    width={800}
                    height={800}
                    unoptimized={(
                      heroBanner?.imageUrl ??
                      heroProduct?.primaryImage?.url ??
                      "/images/catalogue/amber-apothecary-bottle.svg"
                    ).endsWith(".svg")}
                    priority
                    sizes="(max-width: 1024px) 100vw, 448px"
                    className="h-full w-full object-cover"
                  />
                </div>
                {heroProduct && (
                  <div className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E8D09B]">
                        Featured Formulation
                      </p>
                      <p className="truncate font-serif text-base font-semibold text-[#FAF7EF]">
                        {heroProduct.title}
                      </p>
                    </div>
                    <Link
                      href={`/products/${heroProduct.slug}`}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-[6px] border border-[#C6A15B] px-3.5 text-xs font-semibold text-[#E8D09B] hover:bg-[#1D4E3C]"
                    >
                      Explore
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* 2. Shop by Wellness Category (Live Database Hierarchy) */}
      <section id="categories" className="border-b border-[#E4DCC8] bg-[#FAF7EF] py-12 sm:py-16">
        <PageContainer>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
                Curated Collections
              </p>
              <h2 className="mt-1.5 font-serif text-2xl font-semibold text-[#202820] sm:text-3xl">
                Shop by Wellness Category
              </h2>
            </div>
            <Link
              href="/shop"
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-[#12372A] underline-offset-4 hover:underline"
            >
              View full catalogue
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="group flex flex-col justify-between rounded-[10px] border border-[#E4DCC8] bg-white p-5 transition-colors hover:border-[#12372A]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#F2ECE0] text-[#12372A] group-hover:bg-[#12372A] group-hover:text-[#FAF7EF] transition-colors">
                      <Leaf className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-medium text-[#4F584F]">
                      {cat.productCount} {cat.productCount === 1 ? "item" : "items"}
                    </span>
                  </div>
                  <h3 className="mt-4 font-serif text-lg font-semibold text-[#202820] group-hover:text-[#12372A]">
                    {cat.name}
                  </h3>
                  {cat.nameHi && (
                    <p lang="hi" className="mt-0.5 text-xs text-[#4F584F]">
                      {cat.nameHi}
                    </p>
                  )}
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#355838]">
                  Browse
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </PageContainer>
      </section>

      {/* 3. Featured Formulations (Explicitly Managed DB Selection — Zero Fake Sales Stats) */}
      <section id="featured-products" className="bg-white py-12 sm:py-16">
        <PageContainer>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
                Selected Highlights
              </p>
              <h2 className="mt-1.5 font-serif text-2xl font-semibold text-[#202820] sm:text-3xl">
                Featured Formulations
              </h2>
            </div>
            <ButtonLink href="/shop" variant="secondary" size="sm">
              Explore All Products
            </ButtonLink>
          </div>

          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </PageContainer>
      </section>

      {/* 4. Value Combos & Offers (Live DB Offers) */}
      {comboOffers.length > 0 && (
        <section className="border-y border-[#E4DCC8] bg-[#F2ECE0]/70 py-12 sm:py-16">
          <PageContainer>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Routine Savings</span>
                </p>
                <h2 className="mt-1.5 font-serif text-2xl font-semibold text-[#202820] sm:text-3xl">
                  Value Combos &amp; Special Packs
                </h2>
              </div>
              <Link
                href="/shop?badge=COMBO"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-[#12372A] underline-offset-4 hover:underline"
              >
                Shop all combos
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {comboOffers.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </PageContainer>
        </section>
      )}

      {/* 5. Verified Client-Approved Testimonials ONLY (Omitted cleanly when 0 verified exist) */}
      {testimonials.length > 0 && (
        <section className="border-b border-[#E4DCC8] bg-white py-12 sm:py-16">
          <PageContainer>
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
                Verified Voices
              </p>
              <h2 className="mt-1.5 font-serif text-2xl font-semibold text-[#202820] sm:text-3xl">
                Customer Experiences
              </h2>
            </div>
            <div className="mt-7 grid gap-5 md:grid-cols-3">
              {testimonials.map((t) => (
                <blockquote
                  key={t.id}
                  className="flex flex-col justify-between rounded-[12px] border border-[#E4DCC8] bg-[#FAF7EF] p-6"
                >
                  <div>
                    <Quote className="h-5 w-5 text-[#C6A15B]" aria-hidden="true" />
                    <p className="mt-3 text-sm leading-relaxed text-[#202820]">
                      &ldquo;{t.quote}&rdquo;
                    </p>
                    {t.quoteHi && (
                      <p lang="hi" className="mt-2 text-xs text-[#4F584F]">
                        {t.quoteHi}
                      </p>
                    )}
                  </div>
                  <footer className="mt-4 border-t border-[#E4DCC8] pt-3 text-xs font-semibold text-[#12372A]">
                    {t.customerName}
                    {t.city ? ` · ${t.city}` : ""}
                  </footer>
                </blockquote>
              ))}
            </div>
          </PageContainer>
        </section>
      )}

      {/* 6. Wellness Journal Articles (Live DB CMS Blog) */}
      {blogPosts.length > 0 && (
        <section id="wellness-journal" className="border-b border-[#E4DCC8] bg-white py-12 sm:py-16">
          <PageContainer>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ayurvedic Reading</span>
                </p>
                <h2 className="mt-1.5 font-serif text-2xl font-semibold text-[#202820] sm:text-3xl">
                  From the Wellness Journal
                </h2>
              </div>
              <Link
                href="/blog"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-[#12372A] underline-offset-4 hover:underline"
              >
                All journal articles
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-7 grid gap-5 md:grid-cols-3">
              {blogPosts.map((post) => (
                <article
                  key={post.id}
                  className="flex flex-col justify-between rounded-[12px] border border-[#E4DCC8] bg-[#FAF7EF] p-5 transition-colors hover:border-[#12372A]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {post.categoryLabel && (
                        <Badge tone="herbal">{post.categoryLabel}</Badge>
                      )}
                      {post.isSyntheticDemo && (
                        <Badge tone="cream">Sample Article</Badge>
                      )}
                    </div>
                    <h3 className="mt-3 font-serif text-lg font-semibold leading-snug text-[#202820]">
                      <Link
                        href={`/blog/${post.slug}`}
                        className="hover:text-[#12372A] hover:underline underline-offset-4"
                      >
                        {post.title}
                      </Link>
                    </h3>
                    {post.excerpt && (
                      <p className="mt-2 text-sm leading-relaxed text-[#4F584F] line-clamp-3">
                        {post.excerpt}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E4DCC8] pt-3 text-xs text-[#4F584F]">
                    {post.publishedAt ? (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {new Date(post.publishedAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    ) : (
                      <span />
                    )}
                    <Link
                      href={`/blog/${post.slug}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#12372A]"
                    >
                      Read
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </PageContainer>
        </section>
      )}

      {/* 7. Published FAQ Highlights (Accessible Native <details> Accordions) */}
      {faqs.length > 0 && (
        <section id="homepage-faq" className="border-b border-[#E4DCC8] bg-[#FAF7EF] py-12 sm:py-16">
          <PageContainer>
            <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
                  Common Questions
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#202820] sm:text-3xl">
                  Helpful Answers Before You Shop
                </h2>
                <p className="text-sm leading-relaxed text-[#4F584F]">
                  Clear answers about SASA Ayurveda formulations, accounts, and customer support.
                </p>
                <div className="pt-1">
                  <ButtonLink href="/faq" variant="secondary" size="sm">
                    View All FAQs
                  </ButtonLink>
                </div>
              </div>

              <div className="rounded-[12px] border border-[#E4DCC8] bg-white px-6 py-2 lg:col-span-8">
                <div className="sasa-accordion">
                  {faqs.map((item) => (
                    <details key={item.id}>
                      <summary className="text-left text-sm sm:text-base">
                        <span>{item.question}</span>
                      </summary>
                      <p className="pb-4 text-sm leading-relaxed text-[#4F584F]">
                        {item.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </div>
            </div>
          </PageContainer>
        </section>
      )}

      {/* 8. Concise Brand Ethos & Direct WhatsApp Guidance */}
      <section className="bg-[#FAF7EF] py-12 sm:py-16">
        <PageContainer>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-8 lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
                The SASA Philosophy
              </p>
              <h2 className="mt-2 font-serif text-2xl font-semibold text-[#202820] sm:text-3xl">
                {cms?.brandStoryPage?.title ??
                  "Transparent Ayurveda Without Exaggerated Promises"}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#4F584F] sm:text-base">
                {cms?.brandStoryPage?.subtitle ??
                  "Rooted in Kareli, Madhya Pradesh, SASA Ayurveda is committed to honest botanical formulations, clear pack pricing, and attentive customer guidance."}
              </p>
              <div className="mt-6 grid gap-4 border-t border-[#EFE8D8] pt-5 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#12372A]" aria-hidden="true" />
                  <div>
                    <h3 className="font-sans text-sm font-semibold text-[#202820]">
                      Honest Labelling
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#4F584F]">
                      Clear MRP, selling price, pack size, and disclaimers on every formulation.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Leaf className="mt-0.5 h-5 w-5 shrink-0 text-[#426B45]" aria-hidden="true" />
                  <div>
                    <h3 className="font-sans text-sm font-semibold text-[#202820]">
                      Botanical Focus
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#4F584F]">
                      Single bottles and twin value packs tailored for consistent daily routines.
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-5">
                <Link
                  href="/about"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#426B45]"
                >
                  Read more about SASA Ayurveda
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-[12px] bg-[#12372A] p-6 text-[#FAF7EF] sm:p-8 lg:col-span-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E8D09B]">
                  Personal Guidance
                </p>
                <h2 className="mt-2 font-serif text-2xl font-semibold text-[#FAF7EF]">
                  Questions About Pack Sizes or Partnerships?
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#D6E1DB]">
                  Speak directly with the SASA Ayurveda team on WhatsApp or use our online contact
                  and dealership enquiry forms.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink
                  href={buildWhatsAppUrl("Hello SASA Ayurveda, I would like product guidance.")}
                  external
                  variant="gold"
                  size="md"
                  className="bg-[#FAF7EF] text-[#12372A] border-[#E8D09B] hover:bg-[#F2ECE0]"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Chat on WhatsApp
                </ButtonLink>
                <ButtonLink
                  href="/contact"
                  variant="ghost"
                  size="md"
                  className="border border-[#3D6A57] text-[#FAF7EF] hover:bg-[#1D4E3C]"
                >
                  Contact Us
                </ButtonLink>
              </div>
            </div>
          </div>
        </PageContainer>
      </section>
    </div>
  );
}
