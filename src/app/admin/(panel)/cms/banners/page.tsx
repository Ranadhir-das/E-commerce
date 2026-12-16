import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { BannersManager } from "@/components/admin/banners-manager";
import { defaultAdminContentService } from "@/server/services/admin-content.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Banners",
};

export default async function AdminBannersPage() {
  const banners = await defaultAdminContentService.listBanners();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Homepage & Promotional Banners"
        subtitle="Manage hero banners, announcement bars, promotional strips, safe CTA destinations, and scheduling."
      />
      <BannersManager initialBanners={banners} />
    </div>
  );
}
