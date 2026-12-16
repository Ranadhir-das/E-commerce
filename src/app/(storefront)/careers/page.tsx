import type { Metadata } from "next";
import { CmsPageShell } from "@/components/cms/cms-article-shell";
import { EnquiryForm } from "@/components/enquiries/enquiry-form";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("careers")
    : null;
  return {
    title: page?.metaTitle ?? "Careers — SASA Ayurveda",
    description:
      page?.metaDescription ??
      "Express your interest in joining SASA Ayurveda across sales, operations, and customer support.",
  };
}

export default async function CareersPage() {
  const page = isDatabaseConfigured()
    ? await defaultCmsService.getPublishedPageBySlug("careers")
    : null;

  return (
    <CmsPageShell
      eyebrow="Join Our Team"
      breadcrumbLabel="Careers"
      page={page}
      fallbackTitle="Careers at SASA Ayurveda"
      fallbackTitleHi="सासा आयुर्वेद में करियर"
      fallbackSubtitle="We welcome interest from committed professionals in sales, customer care, packaging operations, and wellness retail."
      fallbackBodyMarkdown={`## Working With SASA Ayurveda

Headquartered in Kareli, Madhya Pradesh, SASA Ayurveda values integrity, customer attentiveness, and respect for traditional Ayurvedic craftsmanship.

## How to Express Interest

Use the career enquiry form to introduce your experience, preferred department, and city. Our hiring coordinator reviews submissions and reaches out when a suitable role opens.

*Please share a concise experience summary in the form; file or resume uploads are not required at the initial enquiry stage.*`}
      sidebar={
        <EnquiryForm
          enquiryType="CAREER"
          heading="Career Enquiry Form"
          description="Tell us about your background, location, and the type of role you are interested in."
          submitLabel="Submit Career Enquiry"
        />
      }
    />
  );
}
