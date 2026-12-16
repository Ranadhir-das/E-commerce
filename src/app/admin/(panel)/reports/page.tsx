import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { ReportsManager } from "@/components/admin/reports-manager";
import { defaultAdminReportsService } from "@/server/services/admin-reports.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sales Reports",
};

export default async function AdminReportsPage() {
  const initialReport = await defaultAdminReportsService.getSalesReport();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Sales Reports & CSV Exports"
        subtitle="Real PostgreSQL financial aggregates separating gross order value, captured online payments, collected COD, and completed refunds."
      />
      <ReportsManager initialReport={initialReport} />
    </div>
  );
}
