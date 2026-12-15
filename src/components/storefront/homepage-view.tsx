import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Leaf, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import { PageContainer } from "@/components/ui/container";
import { ButtonLink } from "@/components/ui/button";
import { ProductCard } from "@/components/ui/product-card";
import { buildWhatsAppUrl, SITE_CONFIG } from "@/config/site";
import type { CategoryTreeNode, ProductCardSummaryDTO } from "@/types/storefront";

export interface HomepageViewProps {
  categories: CategoryTreeNode[];
  featuredProducts: ProductCardSummaryDTO[];
  comboOffers: ProductCardSummaryDTO[];
  totalPublishedProducts: number;
}

export function HomepageView({
  categories,
  featuredProducts,
  comboOffers,
  totalPublishedProducts,
}: HomepageViewProps) {
  const heroProduct = featuredProducts[0] ?? null;

  return (
    <div>
      {/* 1. Botanical Luxury Hero Band — Deep Forest contrast breaking flat cream monotony */}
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
                Rooted in Classical Ayurveda, Crafted for Everyday Balance
              </h1>

              <p lang="hi" className="text-base font-medium text-[#E8D09B] sm:text-lg">
                {SITE_CONFIG.brandTaglineHi}
              </p>

              <p className="max-w-xl text-sm leading-relaxed text-[#D6E1DB] sm:text-base">
                Explore authentic botanical formulations, single-pack essentials, and curated
                routine combos designed around transparent ingredients and mindful daily care.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <ButtonLink
                  href="/shop"
                  variant="gold"
                  size="lg"
                  className="bg-[#FAF7EF] text-[#12372A] border-[#E8D09B] hover:bg-[#F2ECE0]"
                >
                  Shop All Formulations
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

      {/* 5. Concise Brand Ethos & Direct WhatsApp Guidance */}
      <section className="bg-[#FAF7EF] py-12 sm:py-16">
        <PageContainer>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-8 lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
                The SASA Philosophy
              </p>
              <h2 className="mt-2 font-serif text-2xl font-semibold text-[#202820] sm:text-3xl">
                Transparent Ayurveda Without Exaggerated Promises
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#4F584F] sm:text-base">
                Rooted in Kareli, Madhya Pradesh, SASA Ayurveda is committed to honest botanical
                formulations, clear pack pricing, and attentive customer guidance. Every product
                listing displays exact pack sizes, real stock availability, and transparent
                pricing before checkout.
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
            </div>

            <div className="flex flex-col justify-between rounded-[12px] bg-[#12372A] p-6 text-[#FAF7EF] sm:p-8 lg:col-span-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E8D09B]">
                  Personal Guidance
                </p>
                <h2 className="mt-2 font-serif text-2xl font-semibold text-[#FAF7EF]">
                  Questions About Pack Sizes or Orders?
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#D6E1DB]">
                  Speak directly with the SASA Ayurveda team on WhatsApp for product questions,
                  dealership enquiries, or assistance selecting the right routine pack.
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
                  href="/how-it-works"
                  variant="ghost"
                  size="md"
                  className="border border-[#3D6A57] text-[#FAF7EF] hover:bg-[#1D4E3C]"
                >
                  How It Works
                </ButtonLink>
              </div>
            </div>
          </div>
        </PageContainer>
      </section>
    </div>
  );
}
