"use client";

import { useState, type FormEvent } from "react";
import { Image as ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { AdminConfirmDialog } from "@/components/admin/admin-shell-client";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { MediaPickerDialog } from "@/components/admin/media-picker-dialog";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch, toDatetimeLocalValue } from "@/lib/admin-api";
import type { AdminBannerDTO } from "@/server/services/admin-content.service";

interface BannerForm {
  placement: "ANNOUNCEMENT_BAR" | "HERO" | "PROMO_STRIP" | "OFFER_CARD";
  title: string;
  titleHi: string;
  subtitle: string;
  subtitleHi: string;
  ctaLabel: string;
  ctaUrl: string;
  imageUrl: string;
  mobileImageUrl: string;
  altText: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  sortOrder: string;
  startsAt: string;
  endsAt: string;
}

const EMPTY_BANNER: BannerForm = {
  placement: "HERO",
  title: "",
  titleHi: "",
  subtitle: "",
  subtitleHi: "",
  ctaLabel: "",
  ctaUrl: "/shop",
  imageUrl: "",
  mobileImageUrl: "",
  altText: "",
  status: "DRAFT",
  sortOrder: "0",
  startsAt: "",
  endsAt: "",
};

export function BannersManager({
  initialBanners,
}: {
  initialBanners: AdminBannerDTO[];
}) {
  const [banners, setBanners] = useState<AdminBannerDTO[]>(initialBanners);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BannerForm>(EMPTY_BANNER);
  const [pickerTarget, setPickerTarget] = useState<"desktop" | "mobile" | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminBannerDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refresh() {
    const data = await adminFetch<{ banners: AdminBannerDTO[] }>("/api/v1/admin/banners");
    setBanners(data.banners);
  }

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_BANNER);
    setFeedback(null);
  }

  function startEdit(b: AdminBannerDTO) {
    setEditingId(b.id);
    setForm({
      placement: b.placement,
      title: b.title,
      titleHi: b.titleHi ?? "",
      subtitle: b.subtitle ?? "",
      subtitleHi: b.subtitleHi ?? "",
      ctaLabel: b.ctaLabel ?? "",
      ctaUrl: b.ctaUrl ?? "",
      imageUrl: b.imageUrl ?? "",
      mobileImageUrl: b.mobileImageUrl ?? "",
      altText: b.altText ?? "",
      status: b.status,
      sortOrder: String(b.sortOrder),
      startsAt: toDatetimeLocalValue(b.startsAt),
      endsAt: toDatetimeLocalValue(b.endsAt),
    });
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        placement: form.placement,
        title: form.title.trim(),
        titleHi: form.titleHi.trim() || null,
        subtitle: form.subtitle.trim() || null,
        subtitleHi: form.subtitleHi.trim() || null,
        ctaLabel: form.ctaLabel.trim() || null,
        ctaUrl: form.ctaUrl.trim() || null,
        imageUrl: form.imageUrl.trim() || null,
        mobileImageUrl: form.mobileImageUrl.trim() || null,
        altText: form.altText.trim() || null,
        status: form.status,
        sortOrder: Number.parseInt(form.sortOrder || "0", 10) || 0,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      };

      if (editingId) {
        await adminFetch(`/api/v1/admin/banners/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: "Banner updated." });
      } else {
        await adminFetch("/api/v1/admin/banners", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: "Banner created." });
        setForm(EMPTY_BANNER);
      }
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save banner.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/banners/${deleteTarget.id}`, { method: "DELETE" });
      setFeedback({ type: "success", text: "Banner deleted." });
      if (editingId === deleteTarget.id) startCreate();
      setDeleteTarget(null);
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to delete banner.",
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly TableColumn<AdminBannerDTO>[] = [
    {
      key: "title",
      header: "Banner",
      isRowHeader: true,
      render: (b) => (
        <div>
          <p className="font-medium text-[#202820]">{b.title}</p>
          {b.subtitle && <p className="text-xs text-[#525951]">{b.subtitle}</p>}
        </div>
      ),
    },
    {
      key: "placement",
      header: "Placement",
      render: (b) => <Badge tone="cream">{b.placement}</Badge>,
    },
    {
      key: "order",
      header: "Order",
      align: "right",
      render: (b) => <span className="text-xs">{b.sortOrder}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (b) => (
        <Badge
          tone={
            b.status === "PUBLISHED" ? "forest" : b.status === "ARCHIVED" ? "neutral" : "gold"
          }
        >
          {b.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (b) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => startEdit(b)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteTarget(b)}
            aria-label={`Delete ${b.title}`}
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
        <div className="flex justify-end">
          <Button variant="primary" size="sm" onClick={startCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Banner
          </Button>
        </div>
        <ResponsiveTable
          caption={`Homepage & Promotional Banners (${banners.length})`}
          columns={columns}
          rows={banners}
          rowKey={(b) => b.id}
          emptyMessage="No banners configured yet."
        />
      </div>

      <div className="xl:col-span-5">
        <AdminPanel title={editingId ? "Edit Banner" : "Create Banner"}>
          {feedback && (
            <Alert variant={feedback.type} className="mb-4">
              {feedback.text}
            </Alert>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Placement"
                value={form.placement}
                options={[
                  { value: "HERO", label: "Homepage Hero" },
                  { value: "ANNOUNCEMENT_BAR", label: "Announcement Bar" },
                  { value: "PROMO_STRIP", label: "Promotional Strip" },
                  { value: "OFFER_CARD", label: "Offer Card" },
                ]}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    placement: e.target.value as BannerForm["placement"],
                  }))
                }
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
                    status: e.target.value as BannerForm["status"],
                  }))
                }
              />
            </div>

            <TextInput
              label="Headline (English)"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            />
            <TextInput
              label="Headline (Hindi)"
              value={form.titleHi}
              onChange={(e) => setForm((p) => ({ ...p, titleHi: e.target.value }))}
            />
            <TextInput
              label="Subtitle (English)"
              value={form.subtitle}
              onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                label="CTA Button Label"
                value={form.ctaLabel}
                onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                placeholder="Explore Formulations"
              />
              <TextInput
                label="CTA Destination URL"
                value={form.ctaUrl}
                onChange={(e) => setForm((p) => ({ ...p, ctaUrl: e.target.value }))}
                placeholder="/shop"
                hint="Internal path (/...) or https:// only."
              />
            </div>

            <div className="space-y-2">
              <TextInput
                label="Desktop Image URL"
                value={form.imageUrl}
                onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
              />
              <Button variant="gold" size="sm" onClick={() => setPickerTarget("desktop")}>
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                Pick Desktop Image
              </Button>
            </div>

            <TextInput
              label="Image Alt Text"
              value={form.altText}
              onChange={(e) => setForm((p) => ({ ...p, altText: e.target.value }))}
              placeholder="Descriptive accessibility label for banner imagery"
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <TextInput
                label="Order"
                type="number"
                min="0"
                value={form.sortOrder}
                onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
              />
              <TextInput
                label="Starts At"
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))}
              />
              <TextInput
                label="Ends At"
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => setForm((p) => ({ ...p, endsAt: e.target.value }))}
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" variant="primary" loading={saving}>
                {editingId ? "Update Banner" : "Create Banner"}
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

      <MediaPickerDialog
        open={Boolean(pickerTarget)}
        onClose={() => setPickerTarget(null)}
        onSelect={(asset) => {
          setForm((p) => ({
            ...p,
            [pickerTarget === "mobile" ? "mobileImageUrl" : "imageUrl"]: asset.publicUrl,
            altText: p.altText || asset.altText || "",
          }));
        }}
      />

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Banner"
        description={deleteTarget ? `Delete banner "${deleteTarget.title}"?` : ""}
        confirmLabel="Delete Banner"
      />
    </div>
  );
}
