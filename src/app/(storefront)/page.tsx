import type { Metadata } from "next";
import { HomepageView } from "@/components/storefront/homepage-view";
import { defaultCatalogueService } from "@/server/services/catalogue.service";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SASA Ayurveda — Authentic Ayurvedic Formulations & Wellness Store",
  description:
    "Shop Ayurvedic formulations, botanical blends, and curated wellness combos from SASA Ayurveda with transparent pricing and direct WhatsApp support.",
};

export default async function HomePage() {
  const [catalogueData, cmsData] = await Promise.all([
    defaultCatalogueService.getHomepageCatalogueData(),
    isDatabaseConfigured()
      ? defaultCmsService.getHomepageCmsData()
      : Promise.resolve({
          heroBanner: null,
          promoBanner: null,
          brandStoryPage: null,
          faqs: [],
          blogPosts: [],
          testimonials: [],
        }),
  ]);

  return <HomepageView {...catalogueData} cms={cmsData} />;
}
