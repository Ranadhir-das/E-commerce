"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { AdminConfirmDialog } from "@/components/admin/admin-shell-client";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import {
  AdminApiError,
  adminFetch,
  formatAdminDate,
  paiseToRupeeInput,
  rupeeInputToPaise,
  toDatetimeLocalValue,
} from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/money";
import type { AdminCouponDTO } from "@/server/services/admin-coupons.service";

interface CouponFormState {
  code: string;
  description: string;
  discountType: "PERCENTAGE" | "FIXED";
  discountDisplay: string;
  maxDiscountRupees: string;
  minOrderRupees: string;
  maxUses: string;
  maxUsesPerUser: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
}

const EMPTY_COUPON: CouponFormState = {
  code: "",
  description: "",
  discountType: "PERCENTAGE",
  discountDisplay: "10",
  maxDiscountRupees: "",
  minOrderRupees: "0",
  maxUses: "",
  maxUsesPerUser: "1",
  startsAt: "",
  expiresAt: "",
  isActive: true,
};

export function CouponsManager({
  initialCoupons,
}: {
  initialCoupons: AdminCouponDTO[];
}) {
  const [coupons, setCoupons] = useState<AdminCouponDTO[]>(initialCoupons);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CouponFormState>(EMPTY_COUPON);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminCouponDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refresh(queryText = q, status = statusFilter) {
    const params = new URLSearchParams({ limit: "50", status });
    if (queryText.trim()) params.set("q", queryText.trim());
    const data = await adminFetch<{ items: AdminCouponDTO[] }>(
      `/api/v1/admin/coupons?${params.toString()}`,
    );
    setCoupons(data.items);
  }

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_COUPON);
    setFeedback(null);
  }

  function startEdit(c: AdminCouponDTO) {
    setEditingId(c.id);
    setForm({
      code: c.code,
      description: c.description ?? "",
      discountType: c.discountType,
      discountDisplay:
        c.discountType === "PERCENTAGE"
          ? String(c.discountValue / 100)
          : paiseToRupeeInput(c.discountValue),
      maxDiscountRupees:
        c.maxDiscountPaise !== null ? paiseToRupeeInput(c.maxDiscountPaise) : "",
      minOrderRupees: paiseToRupeeInput(c.minOrderPaise),
      maxUses: c.maxUses !== null ? String(c.maxUses) : "",
      maxUsesPerUser: c.maxUsesPerUser !== null ? String(c.maxUsesPerUser) : "",
      startsAt: toDatetimeLocalValue(c.startsAt),
      expiresAt: toDatetimeLocalValue(c.expiresAt),
      isActive: c.isActive,
    });
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const discountValue =
        form.discountType === "PERCENTAGE"
          ? Math.round(Number(form.discountDisplay) * 100)
          : rupeeInputToPaise(form.discountDisplay);

      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description.trim() || null,
        discountType: form.discountType,
        discountValue,
        maxDiscountPaise: form.maxDiscountRupees.trim()
          ? rupeeInputToPaise(form.maxDiscountRupees)
          : null,
        minOrderPaise: rupeeInputToPaise(form.minOrderRupees || "0"),
        maxUses: form.maxUses.trim() ? Number.parseInt(form.maxUses, 10) : null,
        maxUsesPerUser: form.maxUsesPerUser.trim()
          ? Number.parseInt(form.maxUsesPerUser, 10)
          : null,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        isActive: form.isActive,
      };

      if (editingId) {
        await adminFetch(`/api/v1/admin/coupons/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: `Coupon "${payload.code}" updated.` });
      } else {
        await adminFetch("/api/v1/admin/coupons", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: `Coupon "${payload.code}" created.` });
        setForm(EMPTY_COUPON);
      }

      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save coupon.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await adminFetch<{ mode: "deleted" | "deactivated" }>(
        `/api/v1/admin/coupons/${deleteTarget.id}`,
        { method: "DELETE" },
      );
      setFeedback({
        type: "success",
        text:
          res.mode === "deactivated"
            ? `Coupon "${deleteTarget.code}" was safely deactivated to preserve redemption history.`
            : `Coupon "${deleteTarget.code}" removed.`,
      });
      if (editingId === deleteTarget.id) startCreate();
      setDeleteTarget(null);
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to remove coupon.",
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly TableColumn<AdminCouponDTO>[] = [
    {
      key: "code",
      header: "Coupon",
      isRowHeader: true,
      render: (c) => (
        <div>
          <p className="font-mono text-sm font-semibold text-[#12372A]">{c.code}</p>
          {c.description && <p className="text-xs text-[#525951]">{c.description}</p>}
        </div>
      ),
    },
    {
      key: "discount",
      header: "Discount",
      render: (c) => (
        <div className="text-sm">
          <p className="font-medium text-[#202820]">
            {c.discountType === "PERCENTAGE"
              ? `${(c.discountValue / 100).toFixed(c.discountValue % 100 === 0 ? 0 : 2)}% off`
              : `${formatInrFromPaise(c.discountValue)} flat off`}
          </p>
          <p className="text-xs text-[#525951]">
            Min order: {formatInrFromPaise(c.minOrderPaise)}
            {c.maxDiscountPaise ? ` · Cap ${formatInrFromPaise(c.maxDiscountPaise)}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "usage",
      header: "Usage",
      align: "right",
      render: (c) => (
        <span className="text-xs text-[#525951]">
          {c.usedCount} / {c.maxUses ?? "∞"}
        </span>
      ),
    },
    {
      key: "validity",
      header: "Validity",
      render: (c) => (
        <div className="text-xs text-[#525951]">
          <p>Start: {formatAdminDate(c.startsAt)}</p>
          <p>Expiry: {formatAdminDate(c.expiresAt)}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (c) => (
        <Badge
          tone={
            !c.isActive ? "neutral" : c.isCurrentlyExpired ? "warning" : "herbal"
          }
        >
          {!c.isActive ? "Disabled" : c.isCurrentlyExpired ? "Expired" : "Active"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (c) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => startEdit(c)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteTarget(c)}
            aria-label={`Delete ${c.code}`}
            className="text-[#8F1919] hover:bg-[#FDF0F0]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      <div className="space-y-4 xl:col-span-7">
        <div className="flex flex-wrap items-end gap-3 rounded-[6px] border border-[#E4DCC8] bg-white p-4">
          <div className="min-w-[180px] flex-1">
            <TextInput
              label="Search coupons"
              placeholder="Code or description…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="w-40">
            <SelectField
              label="Status"
              value={statusFilter}
              options={[
                { value: "all", label: "All" },
                { value: "active", label: "Active" },
                { value: "inactive", label: "Disabled" },
                { value: "expired", label: "Expired" },
              ]}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
          <Button variant="secondary" size="md" onClick={() => void refresh(q, statusFilter)}>
            <Search className="h-4 w-4" aria-hidden="true" />
            Filter
          </Button>
          <Button variant="primary" size="md" onClick={startCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Coupon
          </Button>
        </div>

        <ResponsiveTable
          caption={`Promotional Coupons (${coupons.length})`}
          columns={columns}
          rows={coupons}
          rowKey={(c) => c.id}
          emptyMessage="No coupons configured yet."
        />
      </div>

      <div className="xl:col-span-5">
        <AdminPanel title={editingId ? "Edit Coupon" : "Create Promotional Coupon"}>
          {feedback && (
            <Alert variant={feedback.type} className="mb-4">
              {feedback.text}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" data-testid="coupon-form">
            <TextInput
              label="Coupon Code"
              required
              value={form.code}
              onChange={(e) =>
                setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
              }
              placeholder="e.g., AYURVEDA10"
              hint="3–40 uppercase letters, numbers, hyphens, or underscores."
            />

            <TextInput
              label="Description"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Seasonal wellness discount"
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Discount Type"
                value={form.discountType}
                options={[
                  { value: "PERCENTAGE", label: "Percentage (%)" },
                  { value: "FIXED", label: "Fixed Amount (₹)" },
                ]}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    discountType: e.target.value as "PERCENTAGE" | "FIXED",
                  }))
                }
              />
              <TextInput
                label={form.discountType === "PERCENTAGE" ? "Percentage (%)" : "Discount (₹)"}
                type="number"
                step="0.01"
                min="1"
                max={form.discountType === "PERCENTAGE" ? "100" : undefined}
                required
                value={form.discountDisplay}
                onChange={(e) => setForm((p) => ({ ...p, discountDisplay: e.target.value }))}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                label="Minimum Order (₹)"
                type="number"
                step="0.01"
                min="0"
                value={form.minOrderRupees}
                onChange={(e) => setForm((p) => ({ ...p, minOrderRupees: e.target.value }))}
              />
              <TextInput
                label="Max Discount Cap (₹, optional)"
                type="number"
                step="0.01"
                min="1"
                value={form.maxDiscountRupees}
                onChange={(e) =>
                  setForm((p) => ({ ...p, maxDiscountRupees: e.target.value }))
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                label="Max Total Uses (optional)"
                type="number"
                min="1"
                value={form.maxUses}
                onChange={(e) => setForm((p) => ({ ...p, maxUses: e.target.value }))}
              />
              <TextInput
                label="Max Uses Per Customer"
                type="number"
                min="1"
                max="100"
                value={form.maxUsesPerUser}
                onChange={(e) => setForm((p) => ({ ...p, maxUsesPerUser: e.target.value }))}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                label="Starts At (optional)"
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))}
              />
              <TextInput
                label="Expires At (optional)"
                type="datetime-local"
                value={form.expiresAt}
                onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))}
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm font-medium text-[#202820]">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="h-4 w-4 rounded accent-[#12372A]"
              />
              Coupon is enabled (active carts re-evaluate changes automatically)
            </label>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" variant="primary" loading={saving}>
                {editingId ? "Update Coupon" : "Create Coupon"}
              </Button>
              {editingId && (
                <Button variant="secondary" onClick={startCreate}>
                  Cancel Edit
                </Button>
              )}
            </div>
          </form>
        </AdminPanel>
      </div>

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Remove Coupon"
        description={
          deleteTarget
            ? `Remove coupon "${deleteTarget.code}"? Coupons with previous redemptions are deactivated automatically instead of deleted.`
            : ""
        }
        confirmLabel="Confirm"
      />
    </div>
  );
}
