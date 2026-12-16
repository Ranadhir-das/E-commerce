"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { AdminConfirmDialog } from "@/components/admin/admin-shell-client";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import type { AdminTestimonialDTO } from "@/server/services/admin-content.service";

interface TestimonialForm {
  customerName: string;
  city: string;
  rating: string;
  quote: string;
  quoteHi: string;
  consentRecorded: boolean;
  isVerifiedClientApproved: boolean;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  sortOrder: string;
}

const EMPTY_TESTIMONIAL: TestimonialForm = {
  customerName: "",
  city: "",
  rating: "5",
  quote: "",
  quoteHi: "",
  consentRecorded: false,
  isVerifiedClientApproved: false,
  status: "DRAFT",
  sortOrder: "0",
};

export function TestimonialsManager({
  initialItems,
}: {
  initialItems: AdminTestimonialDTO[];
}) {
  const [items, setItems] = useState<AdminTestimonialDTO[]>(initialItems);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TestimonialForm>(EMPTY_TESTIMONIAL);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminTestimonialDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refresh() {
    const data = await adminFetch<{ testimonials: AdminTestimonialDTO[] }>(
      "/api/v1/admin/testimonials",
    );
    setItems(data.testimonials);
  }

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_TESTIMONIAL);
    setFeedback(null);
  }

  function startEdit(t: AdminTestimonialDTO) {
    setEditingId(t.id);
    setForm({
      customerName: t.customerName,
      city: t.city ?? "",
      rating: String(t.rating),
      quote: t.quote,
      quoteHi: t.quoteHi ?? "",
      consentRecorded: t.consentRecorded,
      isVerifiedClientApproved: t.isVerifiedClientApproved,
      status: t.status,
      sortOrder: String(t.sortOrder),
    });
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = {
        customerName: form.customerName.trim(),
        city: form.city.trim() || null,
        rating: Number.parseInt(form.rating || "5", 10) || 5,
        quote: form.quote.trim(),
        quoteHi: form.quoteHi.trim() || null,
        consentRecorded: form.consentRecorded,
        isVerifiedClientApproved: form.isVerifiedClientApproved,
        status: form.status,
        sortOrder: Number.parseInt(form.sortOrder || "0", 10) || 0,
      };
      if (editingId) {
        await adminFetch(`/api/v1/admin/testimonials/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: "Testimonial updated." });
      } else {
        await adminFetch("/api/v1/admin/testimonials", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: "Testimonial saved." });
        setForm(EMPTY_TESTIMONIAL);
      }
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save testimonial.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminFetch(`/api/v1/admin/testimonials/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setFeedback({ type: "success", text: "Testimonial deleted." });
      if (editingId === deleteTarget.id) startCreate();
      setDeleteTarget(null);
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to delete testimonial.",
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly TableColumn<AdminTestimonialDTO>[] = [
    {
      key: "customer",
      header: "Customer",
      isRowHeader: true,
      render: (t) => (
        <div>
          <p className="font-medium text-[#202820]">
            {t.customerName} {t.city ? `· ${t.city}` : ""}
          </p>
          <p className="line-clamp-2 text-xs text-[#525951]">“{t.quote}”</p>
        </div>
      ),
    },
    {
      key: "compliance",
      header: "Verification",
      render: (t) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone={t.consentRecorded ? "herbal" : "warning"}>
            {t.consentRecorded ? "Consent OK" : "No Consent"}
          </Badge>
          <Badge tone={t.isVerifiedClientApproved ? "herbal" : "warning"}>
            {t.isVerifiedClientApproved ? "Client Approved" : "Unverified"}
          </Badge>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (t) => (
        <Badge
          tone={
            t.status === "PUBLISHED" ? "forest" : t.status === "ARCHIVED" ? "neutral" : "gold"
          }
        >
          {t.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (t) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => startEdit(t)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteTarget(t)}
            aria-label={`Delete testimonial from ${t.customerName}`}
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
        <Alert variant="warning">
          <strong>Strict Publication Rule:</strong> Testimonials cannot be published to the
          storefront until <em>both</em> documented customer consent and client approval are
          explicitly verified. Never publish fabricated testimonials or disease-cure claims.
        </Alert>

        <div className="flex justify-end">
          <Button variant="primary" size="sm" onClick={startCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Testimonial
          </Button>
        </div>

        <ResponsiveTable
          caption={`Customer Testimonials (${items.length})`}
          columns={columns}
          rows={items}
          rowKey={(t) => t.id}
          emptyMessage="No customer testimonials recorded yet."
        />
      </div>

      <div className="xl:col-span-5">
        <AdminPanel title={editingId ? "Edit Testimonial" : "Record Customer Testimonial"}>
          {feedback && (
            <Alert variant={feedback.type} className="mb-4">
              {feedback.text}
            </Alert>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                label="Customer Name"
                required
                value={form.customerName}
                onChange={(e) => setForm((p) => ({ ...p, customerName: e.target.value }))}
              />
              <TextInput
                label="City (optional)"
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField
                label="Rating"
                value={form.rating}
                options={[
                  { value: "5", label: "5 / 5" },
                  { value: "4", label: "4 / 5" },
                  { value: "3", label: "3 / 5" },
                  { value: "2", label: "2 / 5" },
                  { value: "1", label: "1 / 5" },
                ]}
                onChange={(e) => setForm((p) => ({ ...p, rating: e.target.value }))}
              />
              <SelectField
                label="Status"
                value={form.status}
                options={[
                  { value: "DRAFT", label: "DRAFT" },
                  { value: "PUBLISHED", label: "PUBLISHED" },
                  { value: "ARCHIVED", label: "ARCHIVED" },
                ]}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    status: e.target.value as TestimonialForm["status"],
                  }))
                }
              />
              <TextInput
                label="Order"
                type="number"
                min="0"
                value={form.sortOrder}
                onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
              />
            </div>

            <TextAreaField
              label="Quote (English)"
              required
              rows={4}
              value={form.quote}
              onChange={(e) => setForm((p) => ({ ...p, quote: e.target.value }))}
            />
            <TextAreaField
              label="Quote (Hindi — optional)"
              rows={3}
              value={form.quoteHi}
              onChange={(e) => setForm((p) => ({ ...p, quoteHi: e.target.value }))}
            />

            <div className="space-y-2 rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-3.5">
              <label className="flex items-start gap-2.5 text-sm font-medium text-[#202820]">
                <input
                  type="checkbox"
                  checked={form.consentRecorded}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, consentRecorded: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded accent-[#12372A]"
                />
                <span>Customer consent for public display has been recorded</span>
              </label>
              <label className="flex items-start gap-2.5 text-sm font-medium text-[#202820]">
                <input
                  type="checkbox"
                  checked={form.isVerifiedClientApproved}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, isVerifiedClientApproved: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded accent-[#12372A]"
                />
                <span>Verified and approved by SASA Ayurveda client owner</span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" variant="primary" loading={saving}>
                {editingId ? "Update Testimonial" : "Save Testimonial"}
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
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Testimonial"
        description="Permanently remove this testimonial record?"
        confirmLabel="Delete Testimonial"
      />
    </div>
  );
}
