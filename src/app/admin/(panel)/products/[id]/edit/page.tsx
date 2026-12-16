import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { ProductEditor } from "@/components/admin/product-editor";
import { ButtonLink } from "@/components/ui/button";
import { defaultAdminCatalogueService } from "@/server/services/admin-catalogue.service";
import { uuidParamSchema } from "@/server/validation/address";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Edit Product",
};

export default async function AdminEditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const [{ tab }, product, categories] = await Promise.all([
    searchParams,
    defaultAdminCatalogueService.getProductById(parsedId.data),
    defaultAdminCatalogueService.listCategories(),
  ]);

  if (!product) {
    notFound();
  }

  const initialTab =
    tab === "variants" || tab === "images" ? tab : "details";

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`Edit Product — ${product.title}`}
        subtitle={`Slug: /products/${product.slug} · Status: ${product.status}`}
        actions={
          <ButtonLink href="/admin/products" variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Products
          </ButtonLink>
        }
      />
      <ProductEditor
        mode="edit"
        categories={categories}
        initialProduct={product}
        initialTab={initialTab}
      />
    </div>
  );
}
