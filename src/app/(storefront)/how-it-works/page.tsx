import type { Metadata } from "next";
import { CmsPageShell } from "@/components/cms/cms-article-shell";
import { ButtonLink } from "@/components/ui/button";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { buildWhatsAppUrl } from "@/config/site";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("how-it-works")
    : null;
  return {
    title: page?.metaTitle ?? "How It Works — SASA Ayurveda",
    description:
      page?.metaDescription ??
      "How SASA Ayurveda botanical formulations support mindful everyday wellness routines with transparent labelling and guidance.",
  };
}

export default async function HowItWorksPage() {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("how-it-works")
    : null;

  return (
    <CmsPageShell
      eyebrow="Ayurvedic Routine"
      breadcrumbLabel="How It Works"
      page={page}
      fallbackTitle="How SASA Ayurveda Formulations Support Everyday Care"
      fallbackTitleHi="आयुर्वेद का पारंपरिक सहयोग"
      fallbackSubtitle="Our approach centers on clear botanical labelling, consistent daily habits, and transparent guidance before every purchase."
      fallbackBodyMarkdown={`## 1. Clear Product Labelling

Every published listing presents pack sizes, honest pricing, live stock availability, and clear usage guidance directly from verified packaging.

## 2. Mindful Daily Consistency

Ayurvedic routines work best alongside balanced nutrition, hydration, and regular daily schedules rather than exaggerated quick-fix promises.

## 3. Qualified Consultation

Customers managing an existing medical condition, pregnancy, nursing, or concurrent medication should consult a qualified healthcare practitioner before use.`}
      afterContent={
        <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 space-y-3">
          <p className="font-serif text-xl font-semibold text-[#12372A]">
            Need assistance choosing a formulation or pack size?
          </p>
          <p className="text-sm leading-relaxed text-[#4F584F]">
            Connect with our team directly on WhatsApp or explore the full product catalogue to
            compare single packs and routine value combos.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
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
      }
    />
  );
}
