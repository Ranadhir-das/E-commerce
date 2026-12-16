import type { Metadata } from "next";
import { HelpCircle, MessageCircle } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { PageContainer, SectionBand } from "@/components/ui/container";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { buildWhatsAppUrl } from "@/config/site";
import type { FaqDTO } from "@/types/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Frequently Asked Questions — SASA Ayurveda",
  description:
    "Answers to common questions about SASA Ayurveda products, pack sizes, accounts, and customer support.",
};

export default async function FaqPage() {
  const faqs = isDatabaseConfigured()
    ? await defaultCmsService.listPublishedFaqs()
    : [];

  // Group FAQs by category preserving display order
  const grouped = new Map<string, FaqDTO[]>();
  for (const faq of faqs) {
    const key = faq.category || "General";
    const list = grouped.get(key) ?? [];
    list.push(faq);
    grouped.set(key, list);
  }

  return (
    <div>
      <section className="border-b border-[#C6A15B]/35 bg-[#12372A] py-10 text-[#FAF7EF] sm:py-14">
        <PageContainer size="narrow">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E8D09B]">
            Help Centre
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#FAF7EF] sm:text-4xl">
            Frequently Asked Questions
          </h1>
          <p lang="hi" className="mt-1.5 text-base font-medium text-[#E8D09B]">
            अक्सर पूछे जाने वाले प्रश्न
          </p>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#D6E1DB] sm:text-base">
            Find clear answers about SASA Ayurveda formulations, shopping accounts, and how to
            reach our support team.
          </p>
        </PageContainer>
      </section>

      <SectionBand tone="ivory" className="py-10 sm:py-14">
        <PageContainer size="narrow">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "FAQ" },
            ]}
            className="mb-7"
          />

          {faqs.length === 0 ? (
            <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-8 text-center">
              <HelpCircle className="mx-auto h-8 w-8 text-[#8A6A28]" aria-hidden="true" />
              <h2 className="mt-3 font-serif text-xl font-semibold text-[#12372A]">
                FAQs are being updated
              </h2>
              <p className="mt-2 text-sm text-[#4F584F]">
                Please contact our team directly with any questions about SASA Ayurveda products
                or orders.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <ButtonLink href="/contact" variant="primary" size="md">
                  Contact Us
                </ButtonLink>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {Array.from(grouped.entries()).map(([category, items]) => (
                <section
                  key={category}
                  className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-8"
                >
                  <h2 className="font-serif text-2xl font-semibold text-[#12372A] pb-3 border-b border-[#E4DCC8]">
                    {category}
                  </h2>
                  <div className="sasa-accordion mt-1">
                    {items.map((item) => (
                      <details key={item.id}>
                        <summary className="text-left text-base">
                          <span>
                            <span className="block">{item.question}</span>
                            {item.questionHi && (
                              <span
                                lang="hi"
                                className="mt-0.5 block text-sm font-normal text-[#4F584F]"
                              >
                                {item.questionHi}
                              </span>
                            )}
                          </span>
                        </summary>
                        <div className="pb-4 space-y-2 text-sm leading-relaxed text-[#4F584F]">
                          <p>{item.answer}</p>
                          {item.answerHi && (
                            <p lang="hi" className="text-[#2F372F]">
                              {item.answerHi}
                            </p>
                          )}
                        </div>
                      </details>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* Still have questions */}
          <div className="mt-10 rounded-[12px] bg-[#12372A] p-6 text-[#FAF7EF] sm:p-8 flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-lg">
              <h2 className="font-serif text-2xl font-semibold text-[#FAF7EF]">
                Still have a question?
              </h2>
              <p className="mt-1.5 text-sm text-[#D6E1DB]">
                Write to our customer care team or connect directly on WhatsApp for assistance.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonLink
                href="/contact"
                variant="gold"
                size="md"
                className="bg-[#FAF7EF] text-[#12372A] border-[#E8D09B] hover:bg-[#F2ECE0]"
              >
                Contact Form
              </ButtonLink>
              <ButtonLink
                href={buildWhatsAppUrl("Hello SASA Ayurveda, I have a question that isn't covered in the FAQ.")}
                external
                variant="ghost"
                size="md"
                className="border border-[#3D6A57] text-[#FAF7EF] hover:bg-[#1D4E3C]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                WhatsApp
              </ButtonLink>
            </div>
          </div>
        </PageContainer>
      </SectionBand>
    </div>
  );
}
