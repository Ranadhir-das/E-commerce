"use client";

import { useState, type FormEvent } from "react";
import { Archive, Eye, Image as ImageIcon, Pencil, Plus } from "lucide-react";
import { AdminConfirmDialog } from "@/components/admin/admin-shell-client";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { MediaPickerDialog } from "@/components/admin/media-picker-dialog";
import { SafeMarkdownRenderer } from "@/components/cms/safe-markdown-renderer";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import {
  AdminApiError,
  adminFetch,
  formatAdminDate,
  slugifyText,
  toDatetimeLocalValue,
} from "@/lib/admin-api";
import type { AdminBlogPostDTO } from "@/server/services/admin-content.service";

interface BlogForm {
  title: string;
  titleHi: string;
  slug: string;
  excerpt: string;
  bodyMarkdown: string;
  bodyMarkdownHi: string;
  coverImageUrl: string;
  authorName: string;
  categoryLabel: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  publishedAt: string;
  metaTitle: string;
  metaDescription: string;
}

const EMPTY_BLOG: BlogForm = {
  title: "",
  titleHi: "",
  slug: "",
  excerpt: "",
  bodyMarkdown: "## Wellness Guide\n\nWrite educational Ayurvedic wellness insights here.",
  bodyMarkdownHi: "",
  coverImageUrl: "",
  authorName: "SASA Ayurveda Editorial Team",
  categoryLabel: "Ayurvedic Lifestyle",
  status: "DRAFT",
  publishedAt: "",
  metaTitle: "",
  metaDescription: "",
};

export function BlogManager({
  initialPosts,
}: {
  initialPosts: AdminBlogPostDTO[];
}) {
  const [posts, setPosts] = useState<AdminBlogPostDTO[]>(initialPosts);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BlogForm>(EMPTY_BLOG);
  const [showPreview, setShowPreview] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<AdminBlogPostDTO | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refresh() {
    const data = await adminFetch<{ items: AdminBlogPostDTO[] }>(
      "/api/v1/admin/posts?page=1&limit=50",
    );
    setPosts(data.items);
  }

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_BLOG);
    setFeedback(null);
  }

  function startEdit(post: AdminBlogPostDTO) {
    setEditingId(post.id);
    setForm({
      title: post.title,
      titleHi: post.titleHi ?? "",
      slug: post.slug,
      excerpt: post.excerpt ?? "",
      bodyMarkdown: post.bodyMarkdown,
      bodyMarkdownHi: post.bodyMarkdownHi ?? "",
      coverImageUrl: post.coverImageUrl ?? "",
      authorName: post.authorName ?? "",
      categoryLabel: post.categoryLabel ?? "",
      status: post.status,
      publishedAt: toDatetimeLocalValue(post.publishedAt),
      metaTitle: post.metaTitle ?? "",
      metaDescription: post.metaDescription ?? "",
    });
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = {
        title: form.title.trim(),
        titleHi: form.titleHi.trim() || null,
        slug: form.slug.trim().toLowerCase(),
        excerpt: form.excerpt.trim() || null,
        excerptHi: null,
        bodyMarkdown: form.bodyMarkdown.trim(),
        bodyMarkdownHi: form.bodyMarkdownHi.trim() || null,
        coverImageUrl: form.coverImageUrl.trim() || null,
        authorName: form.authorName.trim() || null,
        categoryLabel: form.categoryLabel.trim() || null,
        status: form.status,
        publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : null,
        metaTitle: form.metaTitle.trim() || null,
        metaDescription: form.metaDescription.trim() || null,
      };

      if (editingId) {
        await adminFetch(`/api/v1/admin/posts/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: `Article "${payload.title}" updated.` });
      } else {
        await adminFetch("/api/v1/admin/posts", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: `Article "${payload.title}" created.` });
        setForm(EMPTY_BLOG);
      }
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save blog article.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!archiveTarget) return;
    setArchiving(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/posts/${archiveTarget.id}`, { method: "DELETE" });
      setFeedback({ type: "success", text: `Article "${archiveTarget.title}" archived.` });
      setArchiveTarget(null);
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to archive article.",
      });
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  }

  const columns: readonly TableColumn<AdminBlogPostDTO>[] = [
    {
      key: "title",
      header: "Article",
      isRowHeader: true,
      render: (p) => (
        <div>
          <p className="font-medium text-[#202820]">{p.title}</p>
          <p className="font-mono text-xs text-[#525951]">/blog/{p.slug}</p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Topic",
      render: (p) => <Badge tone="cream">{p.categoryLabel || "General"}</Badge>,
    },
    {
      key: "status",
      header: "Status",
      render: (p) => (
        <Badge
          tone={
            p.status === "PUBLISHED" ? "forest" : p.status === "ARCHIVED" ? "neutral" : "gold"
          }
        >
          {p.status}
        </Badge>
      ),
    },
    {
      key: "published",
      header: "Published",
      render: (p) => (
        <span className="text-xs text-[#525951]">{formatAdminDate(p.publishedAt)}</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (p) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => startEdit(p)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          {p.status !== "ARCHIVED" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setArchiveTarget(p)}
              aria-label={`Archive ${p.title}`}
              className="text-[#8F1919] hover:bg-[#FDF0F0]"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="primary" size="sm" onClick={startCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Wellness Article
        </Button>
      </div>

      <ResponsiveTable
        caption={`Wellness Blog Articles (${posts.length})`}
        columns={columns}
        rows={posts}
        rowKey={(p) => p.id}
        emptyMessage="No blog articles created yet."
      />

      <AdminPanel title={editingId ? "Edit Wellness Article" : "Create Wellness Article"}>
        {feedback && (
          <Alert variant={feedback.type} className="mb-4">
            {feedback.text}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <TextInput
              label="Article Title (English)"
              required
              value={form.title}
              onChange={(e) => {
                const v = e.target.value;
                setForm((p) => ({
                  ...p,
                  title: v,
                  slug: editingId ? p.slug : slugifyText(v),
                }));
              }}
            />
            <TextInput
              label="URL Slug"
              required
              value={form.slug}
              onChange={(e) => setForm((p) => ({ ...p, slug: slugifyText(e.target.value) }))}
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
                  status: e.target.value as BlogForm["status"],
                }))
              }
            />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <TextInput
              label="Category / Topic"
              value={form.categoryLabel}
              onChange={(e) => setForm((p) => ({ ...p, categoryLabel: e.target.value }))}
            />
            <TextInput
              label="Author Name"
              value={form.authorName}
              onChange={(e) => setForm((p) => ({ ...p, authorName: e.target.value }))}
            />
            <TextInput
              label="Publish Timestamp (optional)"
              type="datetime-local"
              value={form.publishedAt}
              onChange={(e) => setForm((p) => ({ ...p, publishedAt: e.target.value }))}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <TextAreaField
              label="Short Excerpt"
              rows={2}
              value={form.excerpt}
              onChange={(e) => setForm((p) => ({ ...p, excerpt: e.target.value }))}
            />
            <div className="space-y-2">
              <TextInput
                label="Cover Image URL"
                value={form.coverImageUrl}
                onChange={(e) => setForm((p) => ({ ...p, coverImageUrl: e.target.value }))}
              />
              <Button variant="gold" size="sm" onClick={() => setPickerOpen(true)}>
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                Choose Cover Image
              </Button>
            </div>
          </div>

          <div className="flex justify-end">
            <Button variant="gold" size="sm" onClick={() => setShowPreview((v) => !v)}>
              <Eye className="h-4 w-4" aria-hidden="true" />
              {showPreview ? "Hide Live Preview" : "Show Live Preview"}
            </Button>
          </div>

          <div className={`grid gap-4 ${showPreview ? "lg:grid-cols-2" : ""}`}>
            <TextAreaField
              label="Article Body (Safe Markdown)"
              required
              rows={10}
              value={form.bodyMarkdown}
              onChange={(e) => setForm((p) => ({ ...p, bodyMarkdown: e.target.value }))}
              className="font-mono text-sm"
            />
            {showPreview && (
              <div className="rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-5">
                <p className="mb-3 border-b border-[#E4DCC8] pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#73571E]">
                  Article Preview
                </p>
                <SafeMarkdownRenderer markdown={form.bodyMarkdown} />
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button type="submit" variant="primary" loading={saving}>
              {editingId ? "Update Article" : "Create Article"}
            </Button>
            {editingId && (
              <Button variant="secondary" onClick={startCreate}>
                Cancel Edit
              </Button>
            )}
          </div>
        </form>
      </AdminPanel>

      <MediaPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(asset) => setForm((p) => ({ ...p, coverImageUrl: asset.publicUrl }))}
      />

      <AdminConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        loading={archiving}
        title="Archive Wellness Article"
        description={
          archiveTarget
            ? `Archive "${archiveTarget.title}"? It will no longer appear on the public Wellness Blog.`
            : ""
        }
        confirmLabel="Archive Article"
      />
    </div>
  );
}
