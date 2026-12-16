import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { AuditLogsViewer } from "@/components/admin/audit-logs-viewer";
import { defaultAuditLogService } from "@/server/services/audit.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Audit Logs",
};

export default async function AdminAuditLogsPage() {
  const result = await defaultAuditLogService.listAuditLogs({ page: 1, limit: 25 });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Administrative Audit Logs"
        subtitle="Immutable record of administrative logins, catalogue updates, stock adjustments, customer status actions, content publishing, and settings changes."
      />
      <AuditLogsViewer
        initialItems={result.items}
        initialTotal={result.total}
        initialEntityTypes={result.entityTypes}
      />
    </div>
  );
}
