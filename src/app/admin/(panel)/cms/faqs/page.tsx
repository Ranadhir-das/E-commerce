import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { FaqsManager } from "@/components/admin/faqs-manager";
import { defaultAdminContentService } from "@/server/services/admin-content.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "FAQs",
};

export default async function AdminFaqsPage() {
  const faqs = await defaultAdminContentService.listFaqs();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="FAQ Management"
        subtitle="Manage bilingual customer questions and verified support answers grouped by topic."
      />
      <FaqsManager initialFaqs={faqs} />
    </div>
  );
}
