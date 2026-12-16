import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { BlogManager } from "@/components/admin/blog-manager";
import { defaultAdminContentService } from "@/server/services/admin-content.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wellness Blog",
};

export default async function AdminBlogPage() {
  const result = await defaultAdminContentService.listBlogPosts({ page: 1, limit: 50 });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Wellness Blog Management"
        subtitle="Publish educational Ayurvedic wellness articles with safe Markdown rendering, cover photography, and draft archival."
      />
      <BlogManager initialPosts={result.items} />
    </div>
  );
}
