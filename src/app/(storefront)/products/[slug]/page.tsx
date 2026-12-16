import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageContainer } from "@/components/ui/container";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ProductDetailView } from "@/components/storefront/product-detail-view";
import { ProductReviewsSection } from "@/components/storefront/product-reviews-section";
import { defaultCatalogueService } from "@/server/services/catalogue.service";
import { defaultReviewService } from "@/server/services/review.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await defaultCatalogueService.getPublicProductBySlug(slug);
  if (!product) {
    return { title: "Product Not Found — SASA Ayurveda" };
  }
  return {
    title: product.metaTitle ?? `${product.title} — SASA Ayurveda`,
    description:
      product.metaDescription ??
      product.shortDescription ??
      product.description.slice(0, 155),
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await defaultCatalogueService.getPublicProductBySlug(slug);
  if (!product) {
    notFound();
  }
  const reviewSummary = await defaultReviewService.getPublicProductReviews(
    product.id,
  );

  const breadcrumbs = [
    { label: "Home", href: "/" },
    { label: "Shop", href: "/shop" },
    ...(product.category.parent
      ? [
          {
            label: product.category.parent.name,
            href: `/categories/${product.category.parent.slug}`,
          },
        ]
      : []),
    {
      label: product.category.name,
      href: `/categories/${product.category.slug}`,
    },
    { label: product.title },
  ];

  return (
    <div className="bg-[#FAF7EF] py-8 sm:py-12">
      <PageContainer>
        <Breadcrumbs items={breadcrumbs} className="mb-6" />
        <ProductDetailView product={product} />
        <ProductReviewsSection summary={reviewSummary} />
      </PageContainer>
    </div>
  );
}
