import type { Metadata } from "next";
import { CmsPageShell } from "@/components/cms/cms-article-shell";
import { ButtonLink } from "@/components/ui/button";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { buildWhatsAppUrl } from "@/config/site";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("about")
    : null;
  return {
    title: page?.metaTitle ?? "About SASA Ayurveda — Authentic Ayurvedic Wellness",
    description:
      page?.metaDescription ??
      "Learn about SASA Ayurveda in Kareli, Madhya Pradesh, our commitment to transparent botanical labelling, and attentive customer care.",
  };
}

export default async function AboutPage() {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("about")
    : null;

  return (
    <CmsPageShell
      eyebrow="Our Brand"
      breadcrumbLabel="About Us"
      page={page}
      fallbackTitle="About SASA Ayurveda"
      fallbackTitleHi="सासा आयुर्वेद का परिचय"
      fallbackSubtitle="Based in Kareli, District Narsinghpur, Madhya Pradesh, SASA Ayurveda is dedicated to honest Ayurvedic formulations and accessible everyday wellness."
      fallbackBodyMarkdown={`## Rooted in Honest Botanical Care

SASA Ayurveda serves customers across India from Kareli, Madhya Pradesh, focusing on transparent pack labelling, straightforward pricing, and supportive customer guidance.

## What Guides Our Store

- **Clear Product Information:** Every published listing shows pack sizes, MRP, selling price, and live stock availability.
- **Direct Assistance:** Customers can connect with our team via phone, email, or WhatsApp for questions regarding pack sizes or orders.
- **Respect for Responsible Wellness:** Ayurvedic products support everyday balance alongside healthy routines and are not presented as cures for medical conditions.`}
      afterContent={
        <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-serif text-xl font-semibold text-[#12372A]">
              Explore Our Formulations or Connect With Us
            </p>
            <p className="mt-1 text-sm text-[#4F584F]">
              Browse single packs and value combos, or reach our Kareli support desk directly.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/shop" variant="primary" size="md">
              Browse Shop
            </ButtonLink>
            <ButtonLink
              href={buildWhatsAppUrl("Hello SASA Ayurveda, I would like to learn more about your brand.")}
              external
              variant="gold"
              size="md"
            >
              Chat on WhatsApp
            </ButtonLink>
          </div>
        </div>
      }
    />
  );
}
