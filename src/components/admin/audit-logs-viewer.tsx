"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";
import type { AuditLogDTO } from "@/server/services/audit.service";

export function AuditLogsViewer({
  initialItems,
  initialTotal,
  initialEntityTypes,
}: {
  initialItems: AuditLogDTO[];
  initialTotal: number;
  initialEntityTypes: string[];
}) {
  const [items, setItems] = useState<AuditLogDTO[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(Math.max(1, Math.ceil(initialTotal / 25)));
  const [entityTypes, setEntityTypes] = useState<string[]>(initialEntityTypes);
  const [actionFilter, setActionFilter] = useState("");
  const [entityType, setEntityType] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadLogs(targetPage = 1) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: "25",
      });
      if (actionFilter.trim()) params.set("action", actionFilter.trim());
      if (entityType) params.set("entityType", entityType);

      const data = await adminFetch<{
        items: AuditLogDTO[];
        total: number;
        page: number;
        totalPages: number;
        entityTypes: string[];
      }>(`/api/v1/admin/audit-logs?${params.toString()}`);

      setItems(data.items);
      setTotal(data.total);
      setPage(data.page);
      setTotalPages(data.totalPages);
      setEntityTypes(data.entityTypes);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }

  const columns: readonly TableColumn<AuditLogDTO>[] = [
    {
      key: "timestamp",
      header: "Timestamp",
      isRowHeader: true,
      render: (row) => (
        <span className="whitespace-nowrap text-xs text-[#525951]">
          {formatAdminDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-[#12372A]">{row.action}</span>
      ),
    },
    {
      key: "entity",
      header: "Entity",
      render: (row) => (
        <div>
          <Badge tone="cream">{row.entityType}</Badge>
          {row.entityId && (
            <p className="mt-0.5 font-mono text-[0.6875rem] text-[#525951]">
              {row.entityId.slice(0, 12)}
              {row.entityId.length > 12 ? "…" : ""}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-[#202820]">{row.actorName || row.actorRole}</p>
          {row.actorEmail && <p className="text-[#525951]">{row.actorEmail}</p>}
        </div>
      ),
    },
    {
      key: "metadata",
      header: "Sanitized Metadata",
      render: (row) => (
        <pre className="max-w-xs overflow-x-auto rounded-[4px] bg-[#FAF7EF] p-1.5 font-mono text-[0.6875rem] text-[#292D28]">
          {JSON.stringify(row.metadata ?? {})}
        </pre>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Alert variant="info">
        Audit records are strictly read-only in the administration console. Sensitive fields
        (passwords, token hashes, and credentials) are stripped automatically before storage.
      </Alert>

      {error && <Alert variant="error">{error}</Alert>}

      <div className="flex flex-wrap items-end gap-3 rounded-[6px] border border-[#E4DCC8] bg-white p-4">
        <div className="min-w-[200px] flex-1">
          <TextInput
            label="Filter by action"
            placeholder="e.g., PRODUCT_, INVENTORY_, COUPON_, CUSTOMER_"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          />
        </div>
        <div className="w-52">
          <SelectField
            label="Entity Type"
            value={entityType}
            options={[
              { value: "", label: "All entity types" },
              ...entityTypes.map((et) => ({ value: et, label: et })),
            ]}
            onChange={(e) => setEntityType(e.target.value)}
          />
        </div>
        <Button variant="primary" size="md" loading={loading} onClick={() => void loadLogs(1)}>
          <Search className="h-4 w-4" aria-hidden="true" />
          Filter Logs
        </Button>
      </div>

      <ResponsiveTable
        caption={`Administrative Audit History (${total} entries)`}
        columns={columns}
        rows={items}
        rowKey={(row) => row.id}
        emptyMessage="No audit log entries match the active filters."
      />

      {totalPages > 1 && (
        <div className="flex items-center justify-between rounded-[6px] border border-[#E4DCC8] bg-white px-4 py-3 text-sm">
          <span className="text-[#525951]">
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => void loadLogs(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => void loadLogs(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
