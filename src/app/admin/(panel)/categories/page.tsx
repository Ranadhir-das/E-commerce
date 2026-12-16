import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { CategoriesManager } from "@/components/admin/categories-manager";
import { defaultAdminCatalogueService } from "@/server/services/admin-catalogue.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Categories",
};

export default async function AdminCategoriesPage() {
  const categories = await defaultAdminCatalogueService.listCategories();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Category Management"
        subtitle="Organize storefront categories and subcategories with bilingual titles, SEO metadata, and circular-hierarchy protection."
      />
      <CategoriesManager initialCategories={categories} />
    </div>
  );
}
