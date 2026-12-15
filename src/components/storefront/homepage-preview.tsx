"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  FileCheck2,
  Leaf,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { PageContainer, SectionBand, SectionHeading } from "@/components/ui/container";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { AccessibleDialog } from "@/components/ui/dialog";
import { ProductCard, type ProductCardData } from "@/components/ui/product-card";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { buildWhatsAppUrl, SITE_CONFIG } from "@/config/site";

/**
 * Only the single product verified during Gate A audit of sasaayurveda.com is shown.
 * No invented products, no unverified claims, no fake ratings or scarcity indicators.
 */
const AUDITED_PRODUCT_PREVIEW: ProductCardData = {
  slug: "sasa-ayurved-pil-preventer",
  title: "SASA Ayurved Pil Preventer",
  titleHi: "सासा आयुर्वेद पिल प्रिवेंटर (विवरण सत्यापन हेतु लंबित)",
  categoryName: "Digestive Care",
  packLabel: "Pack Size & Net Weight Pending Client Confirmation",
  shortDescription:
    "Traditional herbal Ayurvedic formulation currently listed on sasaayurveda.com. Full verified ingredient table, official dosage directions, pack variants, and applicable FSSAI/AYUSH licence numbers will be published upon client sign-off.",
  mrpPaise: 199900,
  sellingPricePaise: 79900,
  statusNote:
    "Gate B Preview: Reference pricing observed on existing site (GST inclusivity & variant stock pending client confirmation). Legacy unverified cure claims and AI packaging mockups are intentionally omitted.",
  isPreviewPlaceholder: true,
};

interface SpecRow {
  field: string;
  currentStatus: string;
  targetGate: string;
}

const TRANSPARENCY_ROWS: readonly SpecRow[] = [
  {
    field: "Reference Pricing",
    currentStatus: "₹799 selling / ₹1,999 MRP (audited on live site; confirm GST rule)",
    targetGate: "Gate C / F",
  },
  {
    field: "Pack Size, Variants & Combos",
    currentStatus: "Missing on live site — awaiting client product sheet (up to 20 products)",
    targetGate: "Gate C / G",
  },
  {
    field: "Complete Ingredients & Official Dosage",
    currentStatus: "Pending client sign-off to resolve live-site text contradictions",
    targetGate: "Gate G",
  },
  {
    field: "FSSAI / AYUSH / GMP Licence Numbers",
    currentStatus: "Pending verified registration numbers from client",
    targetGate: "Gate G",
  },
];

const SPEC_COLUMNS: readonly TableColumn<SpecRow>[] = [
  { key: "field", header: "Product Attribute", isRowHeader: true, render: (r) => r.field },
  { key: "status", header: "Verification Status", render: (r) => r.currentStatus },
  { key: "gate", header: "Activation", align: "right", render: (r) => r.targetGate },
];

const EDUCATION_PILLARS = [
  {
    step: "01",
    title: "Thoughtful Botanical Sourcing",
    description:
      "Classical Ayurvedic care begins with clean, traceable herbal ingredients documented clearly on every product label.",
  },
  {
    step: "02",
    title: "Transparent Usage Guidance",
    description:
      "Every published product page will present verified directions, precautions, manufacturer details, and disclaimers without contradiction.",
  },
  {
    step: "03",
    title: "Consistent Everyday Balance",
    description:
      "Ayurvedic wellness complements mindful nutrition, hydration, and routine habits rather than instant cure promises.",
  },
] as const;

const WELLNESS_ARTICLE_PREVIEWS = [
  {
    category: "Ayurvedic Lifestyle",
    title: "Building a Calm Morning Routine Inspired by Classical Dinacharya",
    excerpt:
      "Editorial layout preview — client-reviewed wellness articles will be authored and published through the Admin Blog CMS.",
    status: "CMS Preview · Gate D",
  },
  {
    category: "Digestive Wellness",
    title: "Understanding Mindful Eating & Traditional Culinary Herbs in Everyday Meals",
    excerpt:
      "Editorial layout preview — educational wellness reading designed for clean SEO and mobile readability without medical claims.",
    status: "CMS Preview · Gate D",
  },
  {
    category: "Quality & Transparency",
    title: "How to Read Ayurvedic Product Labels, Ingredients, and Licence Information",
    excerpt:
      "Editorial layout preview — empowering shoppers to inspect ingredients, pack sizes, manufacturer details, and usage guidance.",
    status: "CMS Preview · Gate D",
  },
] as const;

const BUSINESS_ENQUIRY_CARDS = [
  {
    icon: Building2,
    title: "Dealership Enquiry",
    description:
      "Interested in authorized retail or regional dealership with SASA Ayurveda? Dedicated form launches in Gate D.",
    whatsappText: "Hello SASA Ayurveda, I am interested in Dealership opportunities.",
    gateLabel: "Dedicated Form · Gate D",
  },
  {
    icon: Users,
    title: "Network Marketing Enquiry",
    description:
      "Submit structured network partnership enquiries directly to the SASA team (manual follow-up; no automated MLM portal).",
    whatsappText: "Hello SASA Ayurveda, I am interested in Network Marketing enquiries.",
    gateLabel: "Dedicated Form · Gate D",
  },
  {
    icon: Briefcase,
    title: "Careers at SASA Ayurveda",
    description:
      "Explore roles in operations, sales, and customer support with structured application capture in Gate D.",
    whatsappText: "Hello SASA Ayurveda, I am interested in Career opportunities.",
    gateLabel: "Dedicated Form · Gate D",
  },
] as const;

export function HomepagePreview() {
  const [productDialogOpen, setProductDialogOpen] = useState(false);

  return (
    <>
      {/* 8. Premium Editorial Hero Section (Visible product showcase on Desktop AND Mobile) */}
      <section className="relative border-b border-[#E4DCC8] bg-[#FBF9F4]">
        <PageContainer className="py-10 sm:py-14 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Editorial Copy Column */}
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="gold">SASA Ayurveda · Redesign Preview</Badge>
                <Badge tone="herbal">Gate B Visual Foundation</Badge>
              </div>

              <h1 className="mt-5 text-3xl sm:text-4xl lg:text-[3.125rem] font-semibold tracking-[-0.02em] leading-[1.14] text-[#292D28]">
                Rooted in Classical Ayurveda, Crafted for Mindful Daily Balance.
              </h1>

              <p
                lang="hi"
                className="mt-3.5 text-lg sm:text-xl font-medium text-[#204A35]"
              >
                {SITE_CONFIG.brandTaglineHi}
              </p>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#525951]">
                A calm, transparent storefront experience built for SASA Ayurveda —
                presenting authentic Ayurvedic formulations with clear ingredient
                transparency, honest pricing, and effortless mobile-first ordering.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <ButtonLink href="#featured-product" variant="primary" size="lg">
                  Explore Featured Formulation
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </ButtonLink>
                <ButtonLink
                  href={buildWhatsAppUrl(
                    "Hello SASA Ayurveda, I would like to know more about your Ayurvedic products.",
                  )}
                  external
                  variant="gold"
                  size="lg"
                >
                  <MessageCircle className="h-4 w-4 text-[#204A35]" aria-hidden="true" />
                  Consult on WhatsApp
                </ButtonLink>
              </div>

              {/* Quiet Factual Meta Bar — Zero Fabricated Claims or Unverified Certs */}
              <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-[#E4DCC8] pt-6 sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[#73571E]">
                    Heritage Origin
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-[#292D28]">
                    Kareli, Madhya Pradesh
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[#73571E]">
                    Order Transparency
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-[#292D28]">
                    Online Payment &amp; COD Ready
                  </dd>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[#73571E]">
                    Catalogue Scope
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-[#292D28]">
                    Up to 20 Verified Products
                  </dd>
                </div>
              </dl>
            </div>

            {/* Editorial Botanical Visual Showcase (Always Visible on Mobile + Desktop) */}
            <div className="lg:col-span-5">
              <div className="rounded-[10px] border border-[#C8BEA4] bg-[#F4EFDF] p-5 sm:p-7 shadow-[0_12px_30px_-16px_rgba(32,74,53,0.18)]">
                <div className="rounded-[6px] border border-[#DFD5BC] bg-[#204A35] px-6 py-8 sm:py-10 text-center text-[#FBF9F4]">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6CB8E]">
                    Featured Formulation Preview
                  </p>

                  {/* Clean Apothecary Vessel Illustration (Development Placeholder SVG) */}
                  <div className="mx-auto my-6 flex h-36 w-36 items-center justify-center rounded-full border border-[#C4A05D]/60 bg-[#173827]">
                    <svg
                      width="84"
                      height="84"
                      viewBox="0 0 84 84"
                      fill="none"
                      role="img"
                      aria-label="Development placeholder illustration for SASA Ayurveda formulation vessel"
                    >
                      <rect
                        x="25"
                        y="16"
                        width="34"
                        height="8"
                        rx="2"
                        fill="#C4A05D"
                      />
                      <rect
                        x="22"
                        y="25"
                        width="40"
                        height="44"
                        rx="5"
                        fill="#FBF9F4"
                        stroke="#C4A05D"
                        strokeWidth="1.5"
                      />
                      <rect x="26" y="34" width="32" height="24" rx="2" fill="#F4EFDF" />
                      <path
                        d="M42 52C42 46 46 41.5 50 40C49 44.5 46.5 49 42 52Z"
                        fill="#204A35"
                      />
                      <path
                        d="M42 52C42 46 38 41.5 34 40C35 44.5 37.5 49 42 52Z"
                        fill="#5F7441"
                      />
                      <circle cx="42" cy="38.5" r="1.8" fill="#8A6A28" />
                    </svg>
                  </div>

                  <p className="font-serif text-xl font-semibold text-[#FBF9F4]">
                    SASA Ayurved Pil Preventer
                  </p>
                  <p className="mt-1.5 text-xs text-[#D2DCD6]">
                    Development placeholder — awaiting verified studio photography &amp; label
                    sign-off from client
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#DFD5BC] pt-4 text-xs text-[#525951]">
                  <span>Digestive Care · Audited Reference Item</span>
                  <Link
                    href="#featured-product"
                    className="font-semibold text-[#204A35] underline-offset-4 hover:underline"
                  >
                    Inspect details
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* 9. Product Category Presentation */}
      <SectionBand id="categories" tone="white">
        <PageContainer>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Wellness Categories"
              title="Structured Ayurvedic Range"
              titleHi="आयुर्वेदिक उत्पाद श्रेणियाँ"
              description="Transforming the legacy site's non-clickable category list into an organized, filterable multi-product storefront across five core wellness pillars."
            />
            <Badge tone="cream">Dynamic Filtering Activates in Gate C</Badge>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {SITE_CONFIG.categoriesPreview.map((cat) => (
              <div
                key={cat.slug}
                id={`category-${cat.slug}`}
                className="flex flex-col justify-between rounded-[6px] border border-[#E4DCC8] bg-[#FBF9F4] p-5 transition-colors hover:border-[#83965F]"
              >
                <div>
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-[4px] border border-[#DFD5BC] bg-[#F4EFDF] text-[#204A35]">
                    <Leaf className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-semibold text-[#292D28]">{cat.name}</h3>
                  <p lang="hi" className="mt-0.5 text-xs font-medium text-[#485A30]">
                    {cat.nameHi}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#525951]">
                    {cat.description}
                  </p>
                </div>
                <p className="mt-4 border-t border-[#E4DCC8] pt-3 text-xs font-medium text-[#73571E]">
                  {cat.itemNote}
                </p>
              </div>
            ))}
          </div>
        </PageContainer>
      </SectionBand>

      {/* 10. Featured Product Section (Single Audited Product — Zero Invented SKUs) */}
      <SectionBand id="featured-product" tone="ivory">
        <PageContainer>
          <SectionHeading
            eyebrow="Featured Formulation"
            title="Current Audited Catalogue Item"
            description="Only the single verified product observed on sasaayurveda.com is displayed during Gate B. Additional formulations (up to 20 products) will be populated strictly from verified client data."
          />

          <div className="mt-8 grid items-start gap-8 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-5">
              <ProductCard
                product={AUDITED_PRODUCT_PREVIEW}
                onPreviewAction={() => setProductDialogOpen(true)}
              />
            </div>

            <div className="min-w-0 lg:col-span-7 space-y-5">
              <Alert variant="info" title="Content & Compliance Verification Notice">
                Consistent with project governance, unverified medical cure claims,
                contradictory dosage/age text, unverified certification badges, and AI-garbled
                packaging mockups from the legacy website are withheld until SASA Ayurveda
                provides written sign-off.
              </Alert>

              <ResponsiveTable
                caption="Audited Product Verification Readiness (Pil Preventer)"
                columns={SPEC_COLUMNS}
                rows={TRANSPARENCY_ROWS}
                rowKey={(row) => row.field}
              />

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setProductDialogOpen(true)}
                >
                  Preview Gate C Variant &amp; Cart Plan
                </Button>
                <ButtonLink href="/how-it-works" variant="gold" size="md">
                  Visit Dedicated How It Works Page
                </ButtonLink>
              </div>
            </div>
          </div>
        </PageContainer>
      </SectionBand>

      {/* 11. Brand Introduction */}
      <SectionBand id="brand-story" tone="cream">
        <PageContainer>
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <SectionHeading
                eyebrow="Our Heritage"
                title="Rooted in Traditional Indian Wellness"
                titleHi="परंपरागत आयुर्वेद और गुणवत्ता के प्रति समर्पण"
                description="Headquartered along NH 44 in Kareli, District Narsinghpur, Madhya Pradesh, SASA Ayurveda brings traditional plant-based formulations into a clear, dependable modern e-commerce experience."
              />
              <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#525951]">
                The redesigned platform replaces fragmented single-page promotional funnels
                with transparent product documentation, independent customer order tracking,
                downloadable tax invoices, and direct administrative inventory control.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink href="/how-it-works" variant="primary" size="md">
                  Learn How Our Formulations Fit Daily Care
                </ButtonLink>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-[8px] border border-[#C8BEA4] bg-[#FBF9F4] p-6 space-y-4">
                <div className="flex items-center gap-2.5 text-[#204A35]">
                  <MapPin className="h-5 w-5 text-[#8A6A28]" aria-hidden="true" />
                  <h3 className="text-lg font-semibold text-[#292D28]">
                    Regional Presence
                  </h3>
                </div>
                <p className="text-sm leading-relaxed text-[#525951]">
                  {SITE_CONFIG.contact.address}
                </p>
                <div className="border-t border-[#E4DCC8] pt-4 text-xs text-[#525951]">
                  Full About Us narrative, verified facility photography, and updated Google
                  Map embed will be published in Gate D after client content confirmation.
                </div>
              </div>
            </div>
          </div>
        </PageContainer>
      </SectionBand>

      {/* 12. Product Education Section */}
      <SectionBand id="ayurvedic-approach" tone="white">
        <PageContainer>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Ayurvedic Education"
              title="Clarity Before Every Purchase"
              description="Designed to give shoppers honest botanical information before ordering — linked to our dedicated, preserved How It Works page."
            />
            <ButtonLink href="/how-it-works" variant="secondary" size="sm">
              Read How It Works
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </ButtonLink>
          </div>

          <ol className="mt-9 grid gap-6 md:grid-cols-3">
            {EDUCATION_PILLARS.map((pillar) => (
              <li
                key={pillar.step}
                className="rounded-[6px] border border-[#E4DCC8] bg-[#FBF9F4] p-6"
              >
                <span className="font-serif text-2xl font-semibold text-[#8A6A28]">
                  {pillar.step}
                </span>
                <h3 className="mt-3 text-lg font-semibold text-[#292D28]">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#525951]">
                  {pillar.description}
                </p>
              </li>
            ))}
          </ol>
        </PageContainer>
      </SectionBand>

      {/* 13. Verified Trust & Transparency Strip (Zero Fabricated Badges or Testimonials) */}
      <SectionBand id="transparency" tone="forest">
        <PageContainer>
          <SectionHeading
            eyebrow="Platform Standards"
            title="Built Around Verifiable Trust"
            description="No synthetic urgency timers, no unverified customer quotes, and no unsubstantiated certification seals. Every claim displayed at launch will trace to client-verified records."
            inverted
          />

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: ShieldCheck,
                title: "Verified Payments",
                body: "Server-verified Razorpay integration (UPI, cards, netbanking) plus admin-controlled COD.",
              },
              {
                icon: FileCheck2,
                title: "Licence Transparency",
                body: "Dedicated FSSAI / AYUSH licence, manufacturer, and disclaimer fields awaiting official numbers.",
              },
              {
                icon: CheckCircle2,
                title: "Authentic Buyer Reviews",
                body: "Only moderated reviews from verified delivered orders will appear on product pages.",
              },
              {
                icon: Sparkles,
                title: "Real Inventory Control",
                body: "Transactional stock reservation prevents overselling and eliminates fake low-stock messages.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-[6px] border border-[#3B6A52] bg-[#173827] p-5"
                >
                  <Icon className="h-5 w-5 text-[#E6CB8E]" aria-hidden="true" />
                  <h3 className="mt-3 font-sans text-base font-semibold text-[#FBF9F4]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#D2DCD6]">
                    {item.body}
                  </p>
                </div>
              );
            })}
          </div>
        </PageContainer>
      </SectionBand>

      {/* 14. Wellness Article Section */}
      <SectionBand id="wellness-journal" tone="ivory">
        <PageContainer>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Wellness Journal"
              title="Ayurvedic Reading & Routine Guides"
              description="Server-rendered blog architecture designed for clean readability and search discoverability. Final articles will be managed by SASA admins via CMS."
            />
            <Badge tone="cream">Blog CMS Activates in Gate D &amp; E</Badge>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {WELLNESS_ARTICLE_PREVIEWS.map((article) => (
              <article
                key={article.title}
                className="flex flex-col justify-between rounded-[6px] border border-[#E4DCC8] bg-white p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#485A30]">
                      {article.category}
                    </span>
                    <BookOpen className="h-4 w-4 text-[#8A6A28]" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 text-lg font-semibold leading-snug text-[#292D28]">
                    {article.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#525951]">
                    {article.excerpt}
                  </p>
                </div>
                <p className="mt-5 border-t border-[#E4DCC8] pt-3 text-xs font-medium text-[#73571E]">
                  {article.status}
                </p>
              </article>
            ))}
          </div>
        </PageContainer>
      </SectionBand>

      {/* 15. Contact & Business Enquiry Links */}
      <SectionBand id="partner-contact" tone="cream">
        <PageContainer>
          <SectionHeading
            eyebrow="Connect & Partner"
            title="Work With SASA Ayurveda"
            description="Replacing the legacy site's single undifferentiated WhatsApp link with distinct enquiry pathways for Dealership, Network Marketing, Careers, and Customer Support."
          />

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {BUSINESS_ENQUIRY_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="flex flex-col justify-between rounded-[6px] border border-[#D8CEB5] bg-[#FBF9F4] p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="h-5 w-5 text-[#204A35]" aria-hidden="true" />
                      <Badge tone="gold">{card.gateLabel}</Badge>
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-[#292D28]">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#525951]">
                      {card.description}
                    </p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-[#E4DCC8]">
                    <ButtonLink
                      href={buildWhatsAppUrl(card.whatsappText)}
                      external
                      variant="secondary"
                      size="sm"
                      className="w-full"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      WhatsApp Enquiry
                    </ButtonLink>
                  </div>
                </div>
              );
            })}
          </div>
        </PageContainer>
      </SectionBand>

      {/* Native <dialog> Product Preview Details */}
      <AccessibleDialog
        open={productDialogOpen}
        onClose={() => setProductDialogOpen(false)}
        title="Product Detail & Storefront Preview (Gate C)"
        description="Transparent summary of what will activate when Gate C is authorized."
      >
        <div className="space-y-4 text-sm leading-relaxed text-[#525951]">
          <p>
            In <strong className="text-[#292D28]">Gate C (Storefront)</strong>,{" "}
            <code className="rounded bg-[#F4EFDF] px-1.5 py-0.5 text-xs text-[#204A35]">
              /products/[slug]
            </code>{" "}
            will render multi-image product galleries, pack size &amp; combo variant selectors
            with independent SKU pricing/stock, full Ayurvedic specification sections
            (ingredients, benefits, verified directions, precautions, licence, manufacturer,
            disclaimers), related products, wishlist, and persistent shopping cart.
          </p>
          <p>
            Direct ordering and Razorpay/COD checkout will then activate in{" "}
            <strong className="text-[#292D28]">Gate F</strong>.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="primary" size="sm" onClick={() => setProductDialogOpen(false)}>
              Close Preview
            </Button>
          </div>
        </div>
      </AccessibleDialog>
    </>
  );
}
