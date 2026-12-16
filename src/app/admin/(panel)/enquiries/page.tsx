import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { EnquiriesManager } from "@/components/admin/enquiries-manager";
import { defaultAdminEnquiriesService } from "@/server/services/admin-enquiries.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Enquiries Inbox",
};

export default async function AdminEnquiriesPage() {
  const result = await defaultAdminEnquiriesService.listEnquiries({ page: 1, limit: 40 });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Business & Customer Enquiries Inbox"
        subtitle="Filter, inspect, and track general contact, dealership, network marketing, and career enquiries."
      />
      <EnquiriesManager initialItems={result.items} initialCounts={result.counts} />
    </div>
  );
}
