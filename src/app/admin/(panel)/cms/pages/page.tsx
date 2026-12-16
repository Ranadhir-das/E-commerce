import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { CmsPagesManager } from "@/components/admin/cms-pages-manager";
import { defaultAdminContentService } from "@/server/services/admin-content.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CMS Pages",
};

export default async function AdminCmsPagesPage() {
  const pages = await defaultAdminContentService.listPages();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="CMS & Policy Pages"
        subtitle="Manage informational and legal policy pages in English and Hindi with safe Markdown rendering and draft preview."
      />
      <CmsPagesManager initialPages={pages} />
    </div>
  );
}
