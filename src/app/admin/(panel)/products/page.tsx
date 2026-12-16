import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { ProductsManager } from "@/components/admin/products-manager";
import { defaultAdminCatalogueService } from "@/server/services/admin-catalogue.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Products",
};

export default async function AdminProductsPage() {
  const [productsResult, categories] = await Promise.all([
    defaultAdminCatalogueService.listProducts({ page: 1, limit: 20 }),
    defaultAdminCatalogueService.listCategories(),
  ]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Product Catalogue"
        subtitle="Manage Ayurvedic formulations, publication lifecycle, compliance review status, variants, photography, and draft CSV imports."
      />
      <ProductsManager
        initialItems={productsResult.items}
        initialTotal={productsResult.total}
        categories={categories}
      />
    </div>
  );
}
