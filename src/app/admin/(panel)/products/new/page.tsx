import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { ProductEditor } from "@/components/admin/product-editor";
import { ButtonLink } from "@/components/ui/button";
import { defaultAdminCatalogueService } from "@/server/services/admin-catalogue.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Add Product",
};

export default async function AdminNewProductPage() {
  const categories = await defaultAdminCatalogueService.listCategories();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Add New Product"
        subtitle="Create a draft formulation record, then add sellable pack variants and verified product imagery."
        actions={
          <ButtonLink href="/admin/products" variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Products
          </ButtonLink>
        }
      />
      <ProductEditor mode="create" categories={categories} />
    </div>
  );
}
