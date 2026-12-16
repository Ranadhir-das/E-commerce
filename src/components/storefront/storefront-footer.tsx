import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { BrandLogo } from "@/components/storefront/brand-logo";
import { PageContainer } from "@/components/ui/container";
import { buildWhatsAppUrl, SITE_CONFIG } from "@/config/site";

export function StorefrontFooter() {
  return (
    <footer className="border-t-2 border-[#C6A15B] bg-[#0D291F] pb-24 text-[#FAF7EF] sm:pb-12">
      <PageContainer className="pt-14 pb-10">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="space-y-4 lg:col-span-4">
            <BrandLogo inverted />
            <p lang="hi" className="text-sm font-medium text-[#E8D09B]">
              {SITE_CONFIG.brandTaglineHi}
            </p>
            <p className="text-sm leading-relaxed text-[#D6E1DB]">
              {SITE_CONFIG.brandTaglineEn}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <a
                href={SITE_CONFIG.social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center rounded-[4px] border border-[#2C5B47] px-3 text-xs font-medium text-[#FAF7EF] hover:border-[#C6A15B] hover:bg-[#12372A]"
              >
                Instagram
              </a>
              <a
                href={SITE_CONFIG.social.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center rounded-[4px] border border-[#2C5B47] px-3 text-xs font-medium text-[#FAF7EF] hover:border-[#C6A15B] hover:bg-[#12372A]"
              >
                Facebook
              </a>
              <a
                href={buildWhatsAppUrl("Hello SASA Ayurveda, I would like to connect.")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[4px] border border-[#2C5B47] px-3 text-xs font-medium text-[#FAF7EF] hover:border-[#C6A15B] hover:bg-[#12372A]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#E8D09B]" aria-hidden="true" />
                WhatsApp
              </a>
            </div>
          </div>

          {/* Shop & Categories Column */}
          <div className="lg:col-span-2">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#E8D09B]">
              Shop
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/shop"
                  className="text-[#D6E1DB] underline-offset-4 hover:text-white hover:underline"
                >
                  All Formulations
                </Link>
              </li>
              {SITE_CONFIG.footerCategories.map((cat) => (
                <li key={cat.slug}>
                  <Link
                    href={`/categories/${cat.slug}`}
                    className="text-[#D6E1DB] underline-offset-4 hover:text-white hover:underline"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company & Opportunities Column */}
          <div className="lg:col-span-3">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#E8D09B]">
              Company &amp; Enquiries
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/about"
                  className="text-[#D6E1DB] underline-offset-4 hover:text-white hover:underline"
                >
                  About SASA Ayurveda
                </Link>
              </li>
              <li>
                <Link
                  href="/blog"
                  className="text-[#D6E1DB] underline-offset-4 hover:text-white hover:underline"
                >
                  Wellness Journal
                </Link>
              </li>
              <li>
                <Link
                  href="/faq"
                  className="text-[#D6E1DB] underline-offset-4 hover:text-white hover:underline"
                >
                  Frequently Asked Questions
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-[#D6E1DB] underline-offset-4 hover:text-white hover:underline"
                >
                  Contact Us
                </Link>
              </li>
              {SITE_CONFIG.footerBusinessLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-[#D6E1DB] underline-offset-4 hover:text-white hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Policies & Contact Column */}
          <div className="space-y-6 lg:col-span-3">
            <div>
              <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#E8D09B]">
                Policies &amp; Account
              </h2>
              <ul className="mt-4 space-y-2 text-sm">
                {SITE_CONFIG.footerPolicies.map((policy) => (
                  <li key={policy.href}>
                    <Link
                      href={policy.href}
                      className="text-[#D6E1DB] underline-offset-4 hover:text-white hover:underline"
                    >
                      {policy.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    href="/account"
                    className="text-[#D6E1DB] underline-offset-4 hover:text-white hover:underline"
                  >
                    Customer Account
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#E8D09B]">
                Contact
              </h2>
              <address className="mt-3 space-y-2.5 text-sm not-italic text-[#D6E1DB]">
                <p className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#E8D09B]" aria-hidden="true" />
                  <a href={SITE_CONFIG.contact.phoneHref} className="hover:text-white">
                    {SITE_CONFIG.contact.phoneDisplay}
                  </a>
                </p>
                <p className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#E8D09B]" aria-hidden="true" />
                  <a href={`mailto:${SITE_CONFIG.contact.email}`} className="break-all hover:text-white">
                    {SITE_CONFIG.contact.email}
                  </a>
                </p>
                <p className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E8D09B]" aria-hidden="true" />
                  <span>{SITE_CONFIG.contact.address}</span>
                </p>
              </address>
            </div>
          </div>
        </div>

        {/* Standard Regulatory Disclaimer & Copyright */}
        <div className="mt-10 space-y-3 border-t border-[#1D4E3C] pt-6 text-xs leading-relaxed text-[#D6E1DB]">
          <p>
            <strong className="font-semibold text-[#FAF7EF]">Disclaimer:</strong>{" "}
            Ayurvedic wellness products are not intended to diagnose, treat, cure, or prevent
            any disease. Individual experiences vary. Consult a qualified healthcare practitioner
            before use if you have an existing medical condition, are pregnant, nursing, or
            taking medication.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[#D6E1DB]">
            <p>© 2026 {SITE_CONFIG.legalEntityNote}. All rights reserved.</p>
            <p>Kareli, Madhya Pradesh, India</p>
          </div>
        </div>
      </PageContainer>
    </footer>
  );
}
