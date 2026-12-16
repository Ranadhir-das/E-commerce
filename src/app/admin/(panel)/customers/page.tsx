import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { CustomersManager } from "@/components/admin/customers-manager";
import { defaultAdminCustomersService } from "@/server/services/admin-customers.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Customers",
};

export default async function AdminCustomersPage() {
  const result = await defaultAdminCustomersService.listCustomers({ page: 1, limit: 30 });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Customer Directory"
        subtitle="Review registered customer profiles, saved address and wishlist summaries, and safely suspend or reactivate customer accounts."
      />
      <CustomersManager initialItems={result.items} initialTotal={result.total} />
    </div>
  );
}
