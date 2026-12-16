import type { Metadata } from "next";
import { CmsPageShell } from "@/components/cms/cms-article-shell";
import { EnquiryForm } from "@/components/enquiries/enquiry-form";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("network-marketing")
    : null;
  return {
    title: page?.metaTitle ?? "Network Marketing Enquiry — SASA Ayurveda",
    description:
      page?.metaDescription ??
      "Submit an enquiry to learn more about SASA Ayurveda direct-selling and regional outreach opportunities.",
  };
}

export default async function NetworkMarketingPage() {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("network-marketing")
    : null;

  return (
    <CmsPageShell
      eyebrow="Outreach & Partnerships"
      breadcrumbLabel="Network Marketing"
      page={page}
      fallbackTitle="Network Marketing Enquiry"
      fallbackTitleHi="नेटवर्क मार्केटिंग पूछताछ"
      fallbackSubtitle="Learn about SASA Ayurveda's direct outreach initiatives by submitting an informational enquiry to our coordination team."
      fallbackBodyMarkdown={`## Informational Partnership Enquiry

If you are interested in introducing SASA Ayurveda formulations in your local community or regional network, please share your details through the enquiry form.

## Important Clarification

- This website provides an **enquiry submission desk only**.
- SASA Ayurveda does not make guaranteed income promises or run automated online recruitment portals.
- Our team reviews every enquiry individually and shares official program documentation directly where applicable.`}
      sidebar={
        <EnquiryForm
          enquiryType="NETWORK_MARKETING"
          heading="Submit Network Marketing Enquiry"
          description="Share your contact details, location, and questions. Our team will get in touch directly."
          submitLabel="Submit Partnership Enquiry"
        />
      }
    />
  );
}
