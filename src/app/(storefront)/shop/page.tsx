import type { Metadata } from "next";
import { PageContainer } from "@/components/ui/container";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { CatalogueExplorer } from "@/components/storefront/catalogue-explorer";
import { defaultCatalogueService } from "@/server/services/catalogue.service";
import { productListQuerySchema } from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop Ayurvedic Formulations — SASA Ayurveda",
  description:
    "Browse SASA Ayurveda formulations by wellness category, pack size, combo value, and availability.",
};

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawSearch = await searchParams;
  const flatParams: Record<string, string> = {};
  for (const [key, val] of Object.entries(rawSearch)) {
    if (typeof val === "string") {
      flatParams[key] = val;
    } else if (Array.isArray(val) && val[0]) {
      flatParams[key] = val[0];
    }
  }

  const parsed = productListQuerySchema.safeParse(flatParams);
  const query = parsed.success
    ? parsed.data
    : productListQuerySchema.parse({});

  const [categories, result] = await Promise.all([
    defaultCatalogueService.listPublicCategories(),
    defaultCatalogueService.listPublicProducts(query),
  ]);

  return (
    <div className="bg-[#FAF7EF] py-8 sm:py-12">
      <PageContainer>
        <Breadcrumbs
          items={[{ label: "Home", href: "/" }, { label: "Shop" }]}
        />

        <div className="mt-4 border-b border-[#E4DCC8] pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
            Ayurvedic Storefront
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#202820] sm:text-4xl">
            Shop All Formulations
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4F584F] sm:text-base">
            Filter by wellness category, pack format, or availability to explore transparent
            botanical formulations and value combo packs.
          </p>
        </div>

        <div className="mt-8">
          <CatalogueExplorer
            basePath="/shop"
            categories={categories}
            result={result}
            activeFilters={{
              q: query.q,
              category: query.category,
              subcategory: query.subcategory,
              inStock: query.inStock,
              badge: query.badge,
              sort: query.sort,
              page: result.meta.page,
            }}
          />
        </div>
      </PageContainer>
    </div>
  );
}
