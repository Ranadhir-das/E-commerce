import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { BrandLogo } from "@/components/storefront/brand-logo";
import { PageContainer } from "@/components/ui/container";
import { buildWhatsAppUrl, SITE_CONFIG } from "@/config/site";

export function StorefrontFooter() {
  return (
    <footer className="bg-[#173827] text-[#FBF9F4] border-t-2 border-[#C4A05D] pb-24 sm:pb-12">
      <PageContainer className="pt-14 pb-10">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <BrandLogo inverted />
            <p lang="hi" className="text-sm font-medium text-[#E6CB8E]">
              {SITE_CONFIG.brandTaglineHi}
            </p>
            <p className="text-sm leading-relaxed text-[#D2DCD6]">
              {SITE_CONFIG.brandTaglineEn}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href={SITE_CONFIG.social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center rounded-[4px] border border-[#3B6A52] px-3 text-xs font-medium text-[#FBF9F4] hover:border-[#C4A05D] hover:bg-[#204A35]"
              >
                Instagram
              </a>
              <a
                href={SITE_CONFIG.social.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center rounded-[4px] border border-[#3B6A52] px-3 text-xs font-medium text-[#FBF9F4] hover:border-[#C4A05D] hover:bg-[#204A35]"
              >
                Facebook
              </a>
              <a
                href={buildWhatsAppUrl("Hello SASA Ayurveda, I would like to connect.")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[4px] border border-[#3B6A52] px-3 text-xs font-medium text-[#FBF9F4] hover:border-[#C4A05D] hover:bg-[#204A35]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#E6CB8E]" aria-hidden="true" />
                WhatsApp
              </a>
            </div>
          </div>

          {/* Categories Column (Clickable anchors; live filtered pages in Gate C) */}
          <div className="lg:col-span-2">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#E6CB8E]">
              Categories
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {SITE_CONFIG.categoriesPreview.map((cat) => (
                <li key={cat.slug}>
                  <Link
                    href={`/#category-${cat.slug}`}
                    className="text-[#D2DCD6] hover:text-white underline-offset-4 hover:underline"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links & Policies */}
          <div className="lg:col-span-3">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#E6CB8E]">
              Explore &amp; Policies
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/how-it-works"
                  className="text-[#D2DCD6] hover:text-white underline-offset-4 hover:underline"
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link
                  href="/#brand-story"
                  className="text-[#D2DCD6] hover:text-white underline-offset-4 hover:underline"
                >
                  About SASA Ayurveda
                </Link>
              </li>
              <li>
                <Link
                  href="/#partner-contact"
                  className="text-[#D2DCD6] hover:text-white underline-offset-4 hover:underline"
                >
                  Dealership, Network &amp; Careers
                </Link>
              </li>
              <li className="pt-2 text-xs text-[#D2DCD6]">
                Policy pages (Privacy, Terms, Shipping, Cancellation, Refund) — CMS-managed
                in Gate D pending final client legal copy.
              </li>
            </ul>
          </div>

          {/* Contact Details */}
          <div className="lg:col-span-3">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#E6CB8E]">
              Contact
            </h2>
            <address className="mt-4 not-italic space-y-3 text-sm text-[#D2DCD6]">
              <p className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#E6CB8E]" aria-hidden="true" />
                <a href={SITE_CONFIG.contact.phoneHref} className="hover:text-white">
                  {SITE_CONFIG.contact.phoneDisplay}
                </a>
              </p>
              <p className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#E6CB8E]" aria-hidden="true" />
                <a href={`mailto:${SITE_CONFIG.contact.email}`} className="hover:text-white break-all">
                  {SITE_CONFIG.contact.email}
                </a>
              </p>
              <p className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E6CB8E]" aria-hidden="true" />
                <span>{SITE_CONFIG.contact.address}</span>
              </p>
            </address>
          </div>
        </div>

        {/* Standard Regulatory Disclaimer & WCAG-AAA Copyright */}
        <div className="mt-10 border-t border-[#2B5E44] pt-6 space-y-3 text-xs leading-relaxed text-[#D2DCD6]">
          <p>
            <strong className="font-semibold text-[#FBF9F4]">Disclaimer:</strong>{" "}
            Ayurvedic wellness products are not intended to diagnose, treat, cure, or prevent
            any disease. Individual experiences vary. Consult a qualified physician before use
            if you have an existing medical condition, are pregnant, nursing, or taking other
            medication. All final product claims, dosage instructions, and licence details
            require written client verification prior to public launch.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[#D2DCD6]">
            <p>© 2026 SASA Ayurveda · {SITE_CONFIG.legalEntityNote}</p>
            <p>Design &amp; Engineering Preview — Gate B Foundation</p>
          </div>
        </div>
      </PageContainer>
    </footer>
  );
}
