import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageContainer } from "@/components/ui/container";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { CatalogueExplorer } from "@/components/storefront/catalogue-explorer";
import { defaultCatalogueService } from "@/server/services/catalogue.service";
import { productListQuerySchema } from "@/server/validation/storefront";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = await defaultCatalogueService.getPublicCategoryBySlug(slug);
  if (!category) {
    return { title: "Category Not Found — SASA Ayurveda" };
  }
  return {
    title: category.metaTitle ?? `${category.name} — SASA Ayurveda`,
    description:
      category.metaDescription ??
      category.description ??
      `Explore ${category.name} Ayurvedic formulations from SASA Ayurveda.`,
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const category = await defaultCatalogueService.getPublicCategoryBySlug(slug);
  if (!category) {
    notFound();
  }

  const rawSearch = await searchParams;
  const flatParams: Record<string, string> = {};
  for (const [key, val] of Object.entries(rawSearch)) {
    if (typeof val === "string") {
      flatParams[key] = val;
    } else if (Array.isArray(val) && val[0]) {
      flatParams[key] = val[0];
    }
  }

  const parsed = productListQuerySchema.safeParse({
    ...flatParams,
    category: category.parent ? category.parent.slug : category.slug,
    subcategory: category.parent ? category.slug : flatParams.subcategory,
  });
  const query = parsed.success
    ? parsed.data
    : productListQuerySchema.parse({ category: category.slug });

  const [categories, result] = await Promise.all([
    defaultCatalogueService.listPublicCategories(),
    defaultCatalogueService.listPublicProducts(query),
  ]);

  const breadcrumbItems = category.parent
    ? [
        { label: "Home", href: "/" },
        { label: "Shop", href: "/shop" },
        { label: category.parent.name, href: `/categories/${category.parent.slug}` },
        { label: category.name },
      ]
    : [
        { label: "Home", href: "/" },
        { label: "Shop", href: "/shop" },
        { label: category.name },
      ];

  return (
    <div className="bg-[#FAF7EF] py-8 sm:py-12">
      <PageContainer>
        <Breadcrumbs items={breadcrumbItems} />

        <div className="mt-4 border-b border-[#E4DCC8] pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
            Wellness Category
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#202820] sm:text-4xl">
            {category.name}
          </h1>
          {category.nameHi && (
            <p lang="hi" className="mt-1 text-base font-medium text-[#355838]">
              {category.nameHi}
            </p>
          )}
          {category.description && (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4F584F] sm:text-base">
              {category.description}
            </p>
          )}
        </div>

        <div className="mt-8">
          <CatalogueExplorer
            basePath={`/categories/${category.slug}`}
            categories={categories}
            result={result}
            activeFilters={{
              q: query.q,
              category: category.slug,
              subcategory: category.parent ? undefined : query.subcategory,
              inStock: query.inStock,
              badge: query.badge,
              sort: query.sort,
              page: result.meta.page,
            }}
            lockedCategorySlug={category.slug}
            lockedCategoryChildren={category.children}
          />
        </div>
      </PageContainer>
    </div>
  );
}
