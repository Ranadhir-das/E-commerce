import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageContainer, SectionBand, SectionHeading } from "@/components/ui/container";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { buildWhatsAppUrl } from "@/config/site";

export const metadata: Metadata = {
  title: "How It Works",
  description:
    "How SASA Ayurveda formulations fit into a consistent, transparent daily wellness routine (dedicated preserved URL).",
};

/**
 * Dedicated `/how-it-works` route preserved per Gate B Section 14 decision
 * (do not redirect to `/about#how-it-works`; will be CMS-managed in Gate D/E).
 */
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

        <div className="mb-4 flex flex-wrap gap-2">
          <Badge tone="forest">Preserved Legacy URL (/how-it-works)</Badge>
          <Badge tone="gold">CMS-Managed in Gate D</Badge>
        </div>

        <SectionHeading
          as="h1"
          eyebrow="Ayurvedic Routine"
          title="How SASA Ayurveda Formulations Support Everyday Care"
          titleHi="आयुर्वेद का पारंपरिक सहयोग"
          description="This dedicated URL is preserved directly from sasaayurveda.com so existing bookmarks and indexed links resolve cleanly with HTTP 200."
        />

        <div className="mt-8 space-y-6">
          <Alert variant="warning" title="Usage & Dosage Copy Pending Client Verification">
            During the Gate A audit, contradictory usage directions and mismatched imagery
            (powder copy vs softgel photo) were detected on the legacy page. Final official
            dosage instructions, form factor details, and approved Hindi/English copy will be
            published here via CMS once verified in writing by SASA Ayurveda.
          </Alert>

          <div className="grid gap-5 sm:grid-cols-3">
            {[
              {
                title: "1. Verified Ingredients",
                body: "Clear herbal formulation details and label disclosures for every published product.",
              },
              {
                title: "2. Clear Usage Guidance",
                body: "Single reconciled intake instruction per product, accompanied by standard precautions.",
              },
              {
                title: "3. Physician Consultation",
                body: "Shoppers with existing conditions, pregnancy, or ongoing medication are advised to consult a qualified physician.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-[6px] border border-[#E4DCC8] bg-white p-5"
              >
                <h3 className="text-base font-semibold text-[#292D28]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#525951]">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <ButtonLink href="/" variant="primary" size="md">
              Return to Homepage Preview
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
      </PageContainer>
    </SectionBand>
  );
}
