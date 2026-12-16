import type { Metadata } from "next";
import { CmsPageShell } from "@/components/cms/cms-article-shell";
import { EnquiryForm } from "@/components/enquiries/enquiry-form";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("dealership")
    : null;
  return {
    title: page?.metaTitle ?? "Dealership & Distribution Enquiry — SASA Ayurveda",
    description:
      page?.metaDescription ??
      "Enquire about retail dealership and regional distribution opportunities with SASA Ayurveda.",
  };
}

export default async function DealershipPage() {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("dealership")
    : null;

  return (
    <CmsPageShell
      eyebrow="Business Partnerships"
      breadcrumbLabel="Dealership Enquiry"
      page={page}
      fallbackTitle="Dealership & Distribution Enquiry"
      fallbackTitleHi="डीलरशिप एवं वितरण पूछताछ"
      fallbackSubtitle="Interested in stocking SASA Ayurveda formulations in your pharmacy, wellness store, or regional distribution network? Submit an enquiry below."
      fallbackBodyMarkdown={`## Partner With SASA Ayurveda

SASA Ayurveda welcomes enquiries from licensed pharmacies, Ayurvedic retail stores, and regional distributors across India.

## How the Enquiry Process Works

1. Submit your firm details, city, state, and preferred territory using the enquiry form.
2. Our trade desk reviews your enquiry and contacts you directly to discuss product availability, documentation, and commercial terms.

*All commercial terms, minimum order quantities, and territory agreements are confirmed offline directly with SASA Ayurveda management.*`}
      sidebar={
        <EnquiryForm
          enquiryType="DEALERSHIP"
          heading="Submit Dealership Enquiry"
          description="Provide your business details and territory of interest so our trade desk can follow up."
          submitLabel="Submit Dealership Enquiry"
        />
      }
    />
  );
}
