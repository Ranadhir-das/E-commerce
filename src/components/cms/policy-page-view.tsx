import Link from "next/link";
import { FileText, Mail, MessageCircle, Phone } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { PageContainer, SectionBand } from "@/components/ui/container";
import { SafeMarkdownRenderer } from "@/components/cms/safe-markdown-renderer";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { buildWhatsAppUrl, SITE_CONFIG } from "@/config/site";

interface PolicyPageViewProps {
  slug: string;
  fallbackTitle: string;
  fallbackTitleHi?: string;
  fallbackSummary: string;
}

export async function PolicyPageView({
  slug,
  fallbackTitle,
  fallbackTitleHi,
  fallbackSummary,
}: PolicyPageViewProps) {
  const resolution = isDatabaseConfigured()
    ? await defaultCmsService.getPolicyPageResolution(slug)
    : { state: "pending_publication" as const, slug };

  const publishedPage =
    resolution.state === "published" ? resolution.page : null;
  const pageTitle = publishedPage?.title ?? fallbackTitle;
  const pageTitleHi = publishedPage?.titleHi ?? fallbackTitleHi;

  return (
    <div>
      {/* Deep Forest Editorial Header */}
      <section className="border-b border-[#C6A15B]/35 bg-[#12372A] py-10 text-[#FAF7EF] sm:py-12">
        <PageContainer size="narrow">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E8D09B]">
            SASA Ayurveda Policies
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#FAF7EF] sm:text-4xl">
            {pageTitle}
          </h1>
          {pageTitleHi && (
            <p lang="hi" className="mt-1.5 text-base font-medium text-[#E8D09B]">
              {pageTitleHi}
            </p>
          )}
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#D6E1DB]">
            {publishedPage?.subtitle ?? fallbackSummary}
          </p>
        </PageContainer>
      </section>

      <SectionBand tone="ivory" className="py-10 sm:py-14">
        <PageContainer size="narrow">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: pageTitle },
            ]}
            className="mb-6"
          />

          {publishedPage ? (
            <article className="space-y-8 rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-10">
              {publishedPage.publishedAt && (
                <p className="text-xs font-medium text-[#4F584F]">
                  Last updated:{" "}
                  {new Date(publishedPage.publishedAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              )}
              <SafeMarkdownRenderer markdown={publishedPage.bodyMarkdown} lang="en" />
              {publishedPage.bodyMarkdownHi && (
                <div className="border-t border-[#E4DCC8] pt-6">
                  <SafeMarkdownRenderer markdown={publishedPage.bodyMarkdownHi} lang="hi" />
                </div>
              )}
            </article>
          ) : (
            <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-10 space-y-6">
              <div className="flex items-start gap-3.5">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F4EFDF] text-[#12372A]">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="space-y-2">
                  <h2 className="font-serif text-2xl font-semibold text-[#12372A]">
                    Official Policy Document Coming Soon
                  </h2>
                  <p className="text-sm leading-relaxed text-[#4F584F]">
                    The finalized {fallbackTitle.toLowerCase()} for SASA Ayurveda is currently
                    being confirmed for publication so that all terms accurately reflect our
                    verified store operations.
                  </p>
                  <p className="text-sm leading-relaxed text-[#4F584F]">
                    If you have any questions about orders, privacy, delivery, cancellations, or
                    returns before this document is published, please reach out to our team
                    directly.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF] p-5 text-sm text-[#2F372F] sm:grid-cols-2">
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-[#12372A]" aria-hidden="true" />
                  <a href={SITE_CONFIG.contact.phoneHref} className="font-medium hover:underline">
                    {SITE_CONFIG.contact.phoneDisplay}
                  </a>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[#12372A]" aria-hidden="true" />
                  <a href={`mailto:${SITE_CONFIG.contact.email}`} className="font-medium break-all hover:underline">
                    {SITE_CONFIG.contact.email}
                  </a>
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <ButtonLink href="/contact" variant="primary" size="md">
                  Contact SASA Ayurveda
                </ButtonLink>
                <ButtonLink
                  href={buildWhatsAppUrl(`Hello SASA Ayurveda, I have a question regarding your ${fallbackTitle}.`)}
                  external
                  variant="gold"
                  size="md"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Ask on WhatsApp
                </ButtonLink>
              </div>
            </div>
          )}

          {/* Cross-links to all 5 Policy Pages */}
          <nav
            aria-label="Policy documents"
            className="mt-8 rounded-[10px] border border-[#E4DCC8] bg-white p-5"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#73571E]">
              Store Policies
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {SITE_CONFIG.footerPolicies.map((p) => {
                const active = p.slug === slug;
                return (
                  <li key={p.href}>
                    <Link
                      href={p.href}
                      aria-current={active ? "page" : undefined}
                      className={
                        active
                          ? "font-semibold text-[#12372A] underline decoration-[#C6A15B] underline-offset-4"
                          : "text-[#4F584F] hover:text-[#12372A] hover:underline underline-offset-4"
                      }
                    >
                      {p.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </PageContainer>
      </SectionBand>
    </div>
  );
}
