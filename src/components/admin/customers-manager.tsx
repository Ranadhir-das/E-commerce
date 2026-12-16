"use client";

import { useState } from "react";
import { Eye, Search, ShieldBan, ShieldCheck } from "lucide-react";
import { AdminConfirmDialog } from "@/components/admin/admin-shell-client";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";
import type {
  AdminCustomerDetailDTO,
  AdminCustomerListItemDTO,
} from "@/server/services/admin-customers.service";

export function CustomersManager({
  initialItems,
  initialTotal,
}: {
  initialItems: AdminCustomerListItemDTO[];
  initialTotal: number;
}) {
  const [items, setItems] = useState<AdminCustomerListItemDTO[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);

  const [selected, setSelected] = useState<AdminCustomerDetailDTO | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [statusAction, setStatusAction] = useState<{
    customer: AdminCustomerDetailDTO;
    nextStatus: "ACTIVE" | "SUSPENDED";
  } | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [mutating, setMutating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refreshList(queryText = q, status = statusFilter) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: "1", limit: "30" });
      if (queryText.trim()) params.set("q", queryText.trim());
      if (status) params.set("status", status);
      const data = await adminFetch<{
        items: AdminCustomerListItemDTO[];
        total: number;
      }>(`/api/v1/admin/customers?${params.toString()}`);
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to load customers.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function inspectCustomer(id: string) {
    setLoadingDetail(true);
    setFeedback(null);
    try {
      const data = await adminFetch<{ customer: AdminCustomerDetailDTO }>(
        `/api/v1/admin/customers/${id}`,
      );
      setSelected(data.customer);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to load customer details.",
      });
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleConfirmStatusChange() {
    if (!statusAction) return;
    setMutating(true);
    setFeedback(null);
    try {
      const data = await adminFetch<{
        customer: AdminCustomerDetailDTO;
        revokedSessionCount: number;
      }>(`/api/v1/admin/customers/${statusAction.customer.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: statusAction.nextStatus,
          reason: statusReason.trim() || null,
        }),
      });
      setSelected(data.customer);
      setFeedback({
        type: "success",
        text:
          statusAction.nextStatus === "SUSPENDED"
            ? `Customer "${data.customer.name}" suspended. ${data.revokedSessionCount} active session(s) revoked immediately.`
            : `Customer "${data.customer.name}" reactivated.`,
      });
      setStatusAction(null);
      setStatusReason("");
      await refreshList();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to update account status.",
      });
      setStatusAction(null);
    } finally {
      setMutating(false);
    }
  }

  const columns: readonly TableColumn<AdminCustomerListItemDTO>[] = [
    {
      key: "customer",
      header: "Customer",
      isRowHeader: true,
      render: (c) => (
        <div>
          <p className="font-medium text-[#202820]">{c.name}</p>
          <p className="text-xs text-[#525951]">{c.email}</p>
          {c.mobile && <p className="text-xs text-[#525951]">{c.mobile}</p>}
        </div>
      ),
    },
    {
      key: "activity",
      header: "Saved Data",
      render: (c) => (
        <p className="text-xs text-[#525951]">
          {c.addressCount} addr · {c.wishlistCount} wishlist · {c.activeSessionCount} active
          session(s)
        </p>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (c) => (
        <Badge tone={c.status === "ACTIVE" ? "herbal" : "danger"}>{c.status}</Badge>
      ),
    },
    {
      key: "joined",
      header: "Registered",
      render: (c) => (
        <span className="text-xs text-[#525951]">{formatAdminDateTime(c.createdAt)}</span>
      ),
    },
    {
      key: "actions",
      header: "Inspect",
      align: "right",
      render: (c) => (
        <Button variant="secondary" size="sm" onClick={() => void inspectCustomer(c.id)}>
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Details
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.text}</Alert>}

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <div className="flex flex-wrap items-end gap-3 rounded-[6px] border border-[#E4DCC8] bg-white p-4">
            <div className="min-w-[180px] flex-1">
              <TextInput
                label="Search customers"
                placeholder="Name, email, or mobile…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="w-40">
              <SelectField
                label="Account Status"
                value={statusFilter}
                options={[
                  { value: "", label: "All" },
                  { value: "ACTIVE", label: "Active" },
                  { value: "SUSPENDED", label: "Suspended" },
                ]}
                onChange={(e) => setStatusFilter(e.target.value)}
              />
            </div>
            <Button
              variant="primary"
              size="md"
              loading={loading}
              onClick={() => void refreshList(q, statusFilter)}
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Search
            </Button>
          </div>

          <ResponsiveTable
            caption={`Registered Customers (${total})`}
            columns={columns}
            rows={items}
            rowKey={(c) => c.id}
            emptyMessage="No customer accounts found."
          />
        </div>

        <div className="xl:col-span-5">
          <AdminPanel title="Customer Profile Summary">
            {loadingDetail ? (
              <p className="py-6 text-center text-sm text-[#525951]">Loading customer profile…</p>
            ) : !selected ? (
              <p className="py-6 text-center text-sm text-[#525951]">
                Select a customer from the directory to review profile details, saved delivery
                addresses, wishlist items, and account status controls.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE8D7] pb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-[#12372A]">{selected.name}</h3>
                    <p className="text-sm text-[#525951]">{selected.email}</p>
                    <p className="text-xs text-[#525951]">
                      Mobile: {selected.mobile || "Not provided"} · Joined{" "}
                      {formatAdminDateTime(selected.createdAt)}
                    </p>
                  </div>
                  <Badge tone={selected.status === "ACTIVE" ? "herbal" : "danger"}>
                    {selected.status}
                  </Badge>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-2.5">
                    <p className="text-xs text-[#525951]">Addresses</p>
                    <p className="font-serif text-xl font-semibold text-[#12372A]">
                      {selected.addressCount}
                    </p>
                  </div>
                  <div className="rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-2.5">
                    <p className="text-xs text-[#525951]">Wishlist</p>
                    <p className="font-serif text-xl font-semibold text-[#12372A]">
                      {selected.wishlistCount}
                    </p>
                  </div>
                  <div className="rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-2.5">
                    <p className="text-xs text-[#525951]">Active Sessions</p>
                    <p className="font-serif text-xl font-semibold text-[#12372A]">
                      {selected.activeSessionCount}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#525951]">
                    Saved Addresses
                  </h4>
                  {selected.addresses.length === 0 ? (
                    <p className="text-xs text-[#525951]">No saved delivery addresses.</p>
                  ) : (
                    <ul className="space-y-2">
                      {selected.addresses.map((addr) => (
                        <li
                          key={addr.id}
                          className="rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-3 text-xs"
                        >
                          <p className="font-semibold text-[#202820]">
                            {addr.recipientName} {addr.label ? `(${addr.label})` : ""}{" "}
                            {addr.isDefault ? "· Default" : ""}
                          </p>
                          <p className="text-[#525951]">
                            {addr.line1}
                            {addr.line2 ? `, ${addr.line2}` : ""}, {addr.city}, {addr.state}{" "}
                            {addr.postalCode}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2 border-t border-[#EFE8D7] pt-4">
                  <TextInput
                    label="Status Change Reason (recorded in audit log)"
                    placeholder="Optional internal reason for suspension or reactivation"
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                  />
                  {selected.status === "ACTIVE" ? (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() =>
                        setStatusAction({ customer: selected, nextStatus: "SUSPENDED" })
                      }
                    >
                      <ShieldBan className="h-4 w-4" aria-hidden="true" />
                      Suspend Customer &amp; Revoke Sessions
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        setStatusAction({ customer: selected, nextStatus: "ACTIVE" })
                      }
                    >
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Reactivate Customer
                    </Button>
                  )}
                </div>

                <Alert variant="info">
                  Passwords, password hashes, and session tokens are never accessible in the
                  administration console. Customer accounts cannot be elevated to
                  administrators here.
                </Alert>
              </div>
            )}
          </AdminPanel>
        </div>
      </div>

      <AdminConfirmDialog
        open={Boolean(statusAction)}
        onClose={() => setStatusAction(null)}
        onConfirm={handleConfirmStatusChange}
        loading={mutating}
        title={
          statusAction?.nextStatus === "SUSPENDED"
            ? "Suspend Customer Account"
            : "Reactivate Customer Account"
        }
        description={
          statusAction?.nextStatus === "SUSPENDED"
            ? `Suspend "${statusAction.customer.name}"? All active sign-in sessions will be revoked immediately, while saved wishlist and address records are preserved.`
            : `Reactivate "${statusAction?.customer.name}" so they can sign in again?`
        }
        confirmLabel={
          statusAction?.nextStatus === "SUSPENDED" ? "Suspend Account" : "Reactivate Account"
        }
        confirmVariant={statusAction?.nextStatus === "SUSPENDED" ? "danger" : "primary"}
      />
    </div>
  );
}
