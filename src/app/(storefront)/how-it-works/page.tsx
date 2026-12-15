import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageContainer, SectionBand, SectionHeading } from "@/components/ui/container";
import { ButtonLink } from "@/components/ui/button";
import { buildWhatsAppUrl } from "@/config/site";

export const metadata: Metadata = {
  title: "How It Works — SASA Ayurveda",
  description:
    "How SASA Ayurveda botanical formulations support mindful everyday wellness routines with transparent labelling and guidance.",
};

export default function HowItWorksPage() {
  return (
    <SectionBand tone="ivory" className="py-10 sm:py-14">
      <PageContainer size="narrow">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "How It Works" },
          ]}
          className="mb-6"
        />

        <SectionHeading
          as="h1"
          eyebrow="Ayurvedic Routine"
          title="How SASA Ayurveda Formulations Support Everyday Care"
          titleHi="आयुर्वेद का पारंपरिक सहयोग"
          description="Our approach centers on clear botanical labelling, consistent daily habits, and transparent guidance before every purchase."
        />

        <div className="mt-8 space-y-6">
          <div className="grid gap-5 sm:grid-cols-3">
            {[
              {
                title: "1. Clear Product Labelling",
                body: "Every published listing presents pack sizes, honest pricing, stock availability, and clear usage guidance directly from verified packaging.",
              },
              {
                title: "2. Mindful Daily Consistency",
                body: "Ayurvedic routines work best alongside balanced nutrition, hydration, and regular daily schedules rather than quick-fix promises.",
              },
              {
                title: "3. Qualified Consultation",
                body: "Customers managing an existing medical condition, pregnancy, nursing, or concurrent medication should consult a qualified physician prior to use.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-[10px] border border-[#E4DCC8] bg-white p-5"
              >
                <h2 className="font-serif text-lg font-semibold text-[#202820]">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#4F584F]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-[10px] border border-[#E4DCC8] bg-white p-6 text-sm leading-relaxed text-[#4F584F]">
            <p className="font-semibold text-[#202820]">
              Need assistance choosing a formulation or pack size?
            </p>
            <p className="mt-1.5">
              Connect with our team directly on WhatsApp or explore the full product catalogue to compare single packs and routine value combos.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <ButtonLink href="/shop" variant="primary" size="md">
                Explore Formulations
              </ButtonLink>
              <ButtonLink
                href={buildWhatsAppUrl("Hello SASA Ayurveda, I have a question about product usage.")}
                external
                variant="gold"
                size="md"
              >
                Ask via WhatsApp
              </ButtonLink>
            </div>
          </div>
        </div>
      </PageContainer>
    </SectionBand>
  );
}
