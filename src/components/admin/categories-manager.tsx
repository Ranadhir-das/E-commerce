"use client";

import { useState, type FormEvent } from "react";
import { Image as ImageIcon, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { AdminConfirmDialog } from "@/components/admin/admin-shell-client";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { MediaPickerDialog } from "@/components/admin/media-picker-dialog";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch, slugifyText } from "@/lib/admin-api";
import type { AdminCategoryDTO } from "@/server/services/admin-catalogue.service";

interface CategoryFormState {
  name: string;
  nameHi: string;
  slug: string;
  parentId: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
  sortOrder: string;
  metaTitle: string;
  metaDescription: string;
}

const EMPTY_FORM: CategoryFormState = {
  name: "",
  nameHi: "",
  slug: "",
  parentId: "",
  description: "",
  imageUrl: "",
  isActive: true,
  sortOrder: "0",
  metaTitle: "",
  metaDescription: "",
};

export function CategoriesManager({
  initialCategories,
}: {
  initialCategories: AdminCategoryDTO[];
}) {
  const [categories, setCategories] = useState<AdminCategoryDTO[]>(initialCategories);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<AdminCategoryDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refresh(queryText = search) {
    const params = new URLSearchParams();
    if (queryText.trim()) params.set("q", queryText.trim());
    const data = await adminFetch<{ categories: AdminCategoryDTO[] }>(
      `/api/v1/admin/categories?${params.toString()}`,
    );
    setCategories(data.categories);
  }

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFeedback(null);
  }

  function startEdit(cat: AdminCategoryDTO) {
    setEditingId(cat.id);
    setForm({
      name: cat.name,
      nameHi: cat.nameHi ?? "",
      slug: cat.slug,
      parentId: cat.parentId ?? "",
      description: cat.description ?? "",
      imageUrl: cat.imageUrl ?? "",
      isActive: cat.isActive,
      sortOrder: String(cat.sortOrder),
      metaTitle: cat.metaTitle ?? "",
      metaDescription: cat.metaDescription ?? "",
    });
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = {
        name: form.name.trim(),
        nameHi: form.nameHi.trim() || null,
        slug: form.slug.trim().toLowerCase(),
        parentId: form.parentId || null,
        description: form.description.trim() || null,
        imageUrl: form.imageUrl.trim() || null,
        isActive: form.isActive,
        sortOrder: Number.parseInt(form.sortOrder || "0", 10) || 0,
        metaTitle: form.metaTitle.trim() || null,
        metaDescription: form.metaDescription.trim() || null,
      };

      if (editingId) {
        await adminFetch(`/api/v1/admin/categories/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: `Category "${payload.name}" updated.` });
      } else {
        await adminFetch("/api/v1/admin/categories", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: `Category "${payload.name}" created.` });
        setForm(EMPTY_FORM);
      }

      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save category.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/categories/${deletingTarget.id}`, {
        method: "DELETE",
      });
      setFeedback({
        type: "success",
        text: `Category "${deletingTarget.name}" removed.`,
      });
      if (editingId === deletingTarget.id) {
        startCreate();
      }
      setDeletingTarget(null);
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Cannot delete category.",
      });
      setDeletingTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly TableColumn<AdminCategoryDTO>[] = [
    {
      key: "name",
      header: "Category",
      isRowHeader: true,
      render: (cat) => (
        <div>
          <p className="font-medium text-[#202820]">{cat.name}</p>
          {cat.nameHi && (
            <p lang="hi" className="text-xs text-[#525951]">
              {cat.nameHi}
            </p>
          )}
          <p className="font-mono text-[0.7rem] text-[#525951]">/{cat.slug}</p>
        </div>
      ),
    },
    {
      key: "parent",
      header: "Parent",
      render: (cat) =>
        cat.parentName ? (
          <Badge tone="cream">{cat.parentName}</Badge>
        ) : (
          <span className="text-xs text-[#525951]">Top-level</span>
        ),
    },
    {
      key: "products",
      header: "Products",
      align: "right",
      render: (cat) => <span className="text-sm font-medium">{cat.productCount}</span>,
    },
    {
      key: "order",
      header: "Order",
      align: "right",
      render: (cat) => <span className="text-xs text-[#525951]">{cat.sortOrder}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (cat) => (
        <Badge tone={cat.isActive ? "herbal" : "neutral"}>
          {cat.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (cat) => (
        <div className="flex justify-end gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => startEdit(cat)}
            aria-label={`Edit ${cat.name}`}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeletingTarget(cat)}
            aria-label={`Delete ${cat.name}`}
            className="text-[#8F1919] hover:bg-[#FDF0F0]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  const parentOptions = [
    { value: "", label: "None (Top-level category)" },
    ...categories
      .filter((c) => c.id !== editingId)
      .map((c) => ({ value: c.id, label: c.name })),
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* Left: Listing */}
      <div className="space-y-4 xl:col-span-7">
        <div className="flex flex-wrap items-end gap-3 rounded-[6px] border border-[#E4DCC8] bg-white p-4">
          <div className="min-w-[200px] flex-1">
            <TextInput
              label="Search categories"
              placeholder="Search by name, Hindi name, or slug…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button variant="secondary" size="md" onClick={() => void refresh(search)}>
            <Search className="h-4 w-4" aria-hidden="true" />
            Filter
          </Button>
          <Button variant="primary" size="md" onClick={startCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Category
          </Button>
        </div>

        <Alert variant="info">
          Deactivating a category hides that category and its products from public storefront
          browsing while preserving all database records safely. Categories with assigned
          products or subcategories cannot be deleted.
        </Alert>

        <ResponsiveTable
          caption={`Categories (${categories.length})`}
          columns={columns}
          rows={categories}
          rowKey={(c) => c.id}
          emptyMessage="No categories found."
        />
      </div>

      {/* Right: Create / Edit Form */}
      <div className="xl:col-span-5">
        <AdminPanel title={editingId ? "Edit Category" : "Add New Category"}>
          {feedback && (
            <Alert variant={feedback.type} className="mb-4">
              {feedback.text}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" data-testid="category-form">
            <TextInput
              label="Category Name (English)"
              required
              value={form.name}
              onChange={(e) => {
                const val = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  name: val,
                  slug: editingId ? prev.slug : slugifyText(val),
                }));
              }}
              placeholder="e.g., Digestive Care"
            />

            <TextInput
              label="Category Name (Hindi)"
              value={form.nameHi}
              onChange={(e) => setForm((prev) => ({ ...prev, nameHi: e.target.value }))}
              placeholder="उदा. पाचन स्वास्थ्य"
            />

            <TextInput
              label="URL Slug"
              required
              hint="Lowercase letters, numbers, and hyphens only."
              value={form.slug}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, slug: slugifyText(e.target.value) }))
              }
              placeholder="digestive-care"
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Parent Category"
                value={form.parentId}
                options={parentOptions}
                onChange={(e) => setForm((prev) => ({ ...prev, parentId: e.target.value }))}
              />
              <TextInput
                label="Display Order"
                type="number"
                min={0}
                max={9999}
                value={form.sortOrder}
                onChange={(e) => setForm((prev) => ({ ...prev, sortOrder: e.target.value }))}
              />
            </div>

            <TextAreaField
              label="Description"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Brief overview displayed on the category landing page."
            />

            <div className="space-y-2">
              <TextInput
                label="Category Image URL"
                value={form.imageUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
                placeholder="/api/v1/media/..."
              />
              <Button
                variant="gold"
                size="sm"
                onClick={() => setPickerOpen(true)}
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                Choose / Upload Image
              </Button>
            </div>

            <label className="flex items-center gap-2.5 text-sm font-medium text-[#202820]">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                className="h-4 w-4 rounded border-[#767C74] accent-[#12372A]"
              />
              Category is active and visible on storefront
            </label>

            <div className="grid gap-4 border-t border-[#EFE8D7] pt-4">
              <TextInput
                label="SEO Meta Title"
                value={form.metaTitle}
                onChange={(e) => setForm((prev) => ({ ...prev, metaTitle: e.target.value }))}
              />
              <TextAreaField
                label="SEO Meta Description"
                rows={2}
                value={form.metaDescription}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, metaDescription: e.target.value }))
                }
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button type="submit" variant="primary" loading={saving}>
                {editingId ? "Save Changes" : "Create Category"}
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
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(asset) => setForm((prev) => ({ ...prev, imageUrl: asset.publicUrl }))}
      />

      <AdminConfirmDialog
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete Category"
        description={
          deletingTarget
            ? `Delete "${deletingTarget.name}"? This is only permitted when no products or subcategories are attached.`
            : ""
        }
        confirmLabel="Delete Category"
      />
    </div>
  );
}
