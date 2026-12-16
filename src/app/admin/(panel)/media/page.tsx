import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { MediaLibraryManager } from "@/components/admin/media-library-manager";
import { defaultMediaService } from "@/server/services/media.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Media Library",
};

export default async function AdminMediaPage() {
  const result = await defaultMediaService.listAssets({ page: 1, limit: 60 });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Media Library"
        subtitle="Manage uploaded product photography, category images, homepage banners, and wellness blog covers."
      />
      <MediaLibraryManager initialAssets={result.items} />
    </div>
  );
}
