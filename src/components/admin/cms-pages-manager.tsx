"use client";

import { useState, type FormEvent } from "react";
import { Eye, Pencil, Plus } from "lucide-react";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { SafeMarkdownRenderer } from "@/components/cms/safe-markdown-renderer";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch, formatAdminDate, slugifyText } from "@/lib/admin-api";
import type { AdminCmsPageDTO } from "@/server/services/admin-content.service";

interface CmsPageForm {
  slug: string;
  title: string;
  titleHi: string;
  subtitle: string;
  subtitleHi: string;
  bodyMarkdown: string;
  bodyMarkdownHi: string;
  isPolicy: boolean;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  metaTitle: string;
  metaDescription: string;
}

const EMPTY_PAGE: CmsPageForm = {
  slug: "",
  title: "",
  titleHi: "",
  subtitle: "",
  subtitleHi: "",
  bodyMarkdown: "## Section Heading\n\nEnter client-verified informational text here.",
  bodyMarkdownHi: "",
  isPolicy: false,
  status: "DRAFT",
  metaTitle: "",
  metaDescription: "",
};

export function CmsPagesManager({
  initialPages,
}: {
  initialPages: AdminCmsPageDTO[];
}) {
  const [pages, setPages] = useState<AdminCmsPageDTO[]>(initialPages);
  const [editingPage, setEditingPage] = useState<AdminCmsPageDTO | null>(null);
  const [form, setForm] = useState<CmsPageForm>(EMPTY_PAGE);
  const [langTab, setLangTab] = useState<"en" | "hi">("en");
  const [showPreview, setShowPreview] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refresh() {
    const data = await adminFetch<{ pages: AdminCmsPageDTO[] }>("/api/v1/admin/pages");
    setPages(data.pages);
  }

  function startCreate() {
    setEditingPage(null);
    setForm(EMPTY_PAGE);
    setFeedback(null);
  }

  function startEdit(p: AdminCmsPageDTO) {
    setEditingPage(p);
    setForm({
      slug: p.slug,
      title: p.title,
      titleHi: p.titleHi ?? "",
      subtitle: p.subtitle ?? "",
      subtitleHi: p.subtitleHi ?? "",
      bodyMarkdown: p.bodyMarkdown,
      bodyMarkdownHi: p.bodyMarkdownHi ?? "",
      isPolicy: p.isPolicy,
      status: p.status,
      metaTitle: p.metaTitle ?? "",
      metaDescription: p.metaDescription ?? "",
    });
    setFeedback(null);
  }

  function insertMarkdownSnippet(snippet: string) {
    setForm((prev) => ({
      ...prev,
      [langTab === "en" ? "bodyMarkdown" : "bodyMarkdownHi"]: `${
        (langTab === "en" ? prev.bodyMarkdown : prev.bodyMarkdownHi) || ""
      }\n${snippet}`,
    }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = {
        slug: form.slug.trim().toLowerCase(),
        title: form.title.trim(),
        titleHi: form.titleHi.trim() || null,
        subtitle: form.subtitle.trim() || null,
        subtitleHi: form.subtitleHi.trim() || null,
        bodyMarkdown: form.bodyMarkdown.trim(),
        bodyMarkdownHi: form.bodyMarkdownHi.trim() || null,
        isPolicy: form.isPolicy,
        status: form.status,
        metaTitle: form.metaTitle.trim() || null,
        metaDescription: form.metaDescription.trim() || null,
      };

      if (editingPage) {
        const res = await adminFetch<{ page: AdminCmsPageDTO }>(
          `/api/v1/admin/pages/${editingPage.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
          },
        );
        setEditingPage(res.page);
        setFeedback({
          type: "success",
          text: `Page "/${res.page.slug}" saved (${res.page.status}).`,
        });
      } else {
        const res = await adminFetch<{ page: AdminCmsPageDTO }>("/api/v1/admin/pages", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setEditingPage(res.page);
        setFeedback({
          type: "success",
          text: `Page "/${res.page.slug}" created (${res.page.status}).`,
        });
      }
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save CMS page.",
      });
    } finally {
      setSaving(false);
    }
  }

  const columns: readonly TableColumn<AdminCmsPageDTO>[] = [
    {
      key: "page",
      header: "Page & Slug",
      isRowHeader: true,
      render: (p) => (
        <div>
          <p className="font-medium text-[#202820]">{p.title}</p>
          <p className="font-mono text-xs text-[#525951]">/{p.slug}</p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (p) => (
        <Badge tone={p.isPolicy ? "gold" : "cream"}>
          {p.isPolicy ? "Policy" : "Informational"}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => (
        <Badge
          tone={
            p.status === "PUBLISHED" ? "forest" : p.status === "ARCHIVED" ? "neutral" : "warning"
          }
        >
          {p.status}
        </Badge>
      ),
    },
    {
      key: "updated",
      header: "Updated",
      render: (p) => <span className="text-xs text-[#525951]">{formatAdminDate(p.updatedAt)}</span>,
    },
    {
      key: "actions",
      header: "Edit",
      align: "right",
      render: (p) => (
        <Button variant="secondary" size="sm" onClick={() => startEdit(p)}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit
        </Button>
      ),
    },
  ];

  const previewMarkdown =
    langTab === "en" ? form.bodyMarkdown : form.bodyMarkdownHi || form.bodyMarkdown;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="primary" size="sm" onClick={startCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New CMS Page
        </Button>
      </div>

      <ResponsiveTable
        caption={`Managed CMS & Legal Policy Pages (${pages.length})`}
        columns={columns}
        rows={pages}
        rowKey={(p) => p.id}
        emptyMessage="No CMS pages configured yet."
      />

      <AdminPanel
        title={
          editingPage ? `Editing Page: /${editingPage.slug}` : "Create New CMS Page"
        }
      >
        {feedback && (
          <Alert variant={feedback.type} className="mb-4">
            {feedback.text}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <TextInput
              label="Page Title (English)"
              required
              value={form.title}
              onChange={(e) => {
                const v = e.target.value;
                setForm((p) => ({
                  ...p,
                  title: v,
                  slug: editingPage ? p.slug : slugifyText(v),
                }));
              }}
            />
            <TextInput
              label="URL Slug"
              required
              disabled={Boolean(editingPage?.isSystemSlugLocked)}
              hint={
                editingPage?.isSystemSlugLocked
                  ? "System route slug is locked."
                  : "Lowercase letters, numbers, hyphens."
              }
              value={form.slug}
              onChange={(e) => setForm((p) => ({ ...p, slug: slugifyText(e.target.value) }))}
            />
            <SelectField
              label="Publication Status"
              value={form.status}
              options={[
                { value: "DRAFT", label: "DRAFT (Hidden Publicly)" },
                { value: "PUBLISHED", label: "PUBLISHED (Live)" },
                { value: "ARCHIVED", label: "ARCHIVED" },
              ]}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  status: e.target.value as "DRAFT" | "PUBLISHED" | "ARCHIVED",
                }))
              }
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <TextInput
              label="Page Title (Hindi)"
              value={form.titleHi}
              onChange={(e) => setForm((p) => ({ ...p, titleHi: e.target.value }))}
            />
            <TextInput
              label="Subtitle (English)"
              value={form.subtitle}
              onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
            />
          </div>

          {/* Bilingual Editor Toolbar + Live Safe Preview Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={langTab === "en" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setLangTab("en")}
              >
                English Markdown
              </Button>
              <Button
                variant={langTab === "hi" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setLangTab("hi")}
              >
                Hindi Markdown (हिंदी)
              </Button>
              <span className="mx-1 h-4 w-px bg-[#DFD5BC]" aria-hidden="true" />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => insertMarkdownSnippet("## Heading")}
              >
                H2
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => insertMarkdownSnippet("- Bullet item")}
              >
                List
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => insertMarkdownSnippet("**Bold emphasis**")}
              >
                Bold
              </Button>
            </div>
            <Button
              variant="gold"
              size="sm"
              onClick={() => setShowPreview((v) => !v)}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              {showPreview ? "Hide Safe Preview" : "Show Safe Preview"}
            </Button>
          </div>

          <div className={`grid gap-4 ${showPreview ? "lg:grid-cols-2" : ""}`}>
            <div>
              {langTab === "en" ? (
                <TextAreaField
                  label="Body Content (Markdown — Raw HTML/Scripts Disabled)"
                  required
                  rows={12}
                  value={form.bodyMarkdown}
                  onChange={(e) => setForm((p) => ({ ...p, bodyMarkdown: e.target.value }))}
                  className="font-mono text-sm"
                />
              ) : (
                <TextAreaField
                  label="Hindi Body Content (Markdown — Optional)"
                  rows={12}
                  value={form.bodyMarkdownHi}
                  onChange={(e) => setForm((p) => ({ ...p, bodyMarkdownHi: e.target.value }))}
                  className="font-mono text-sm"
                />
              )}
            </div>

            {showPreview && (
              <div className="rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-5">
                <p className="mb-3 border-b border-[#E4DCC8] pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#73571E]">
                  Admin Draft Preview ({langTab === "en" ? "English" : "Hindi"})
                </p>
                <SafeMarkdownRenderer markdown={previewMarkdown} />
              </div>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <TextInput
              label="SEO Meta Title"
              value={form.metaTitle}
              onChange={(e) => setForm((p) => ({ ...p, metaTitle: e.target.value }))}
            />
            <TextInput
              label="SEO Meta Description"
              value={form.metaDescription}
              onChange={(e) => setForm((p) => ({ ...p, metaDescription: e.target.value }))}
            />
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-[#202820]">
            <input
              type="checkbox"
              checked={form.isPolicy}
              onChange={(e) => setForm((p) => ({ ...p, isPolicy: e.target.checked }))}
              className="h-4 w-4 rounded accent-[#12372A]"
            />
            Legal / Policy document (only publish after client legal sign-off)
          </label>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <Button type="submit" variant="primary" loading={saving}>
              {editingPage ? "Save Page Changes" : "Create CMS Page"}
            </Button>
          </div>
        </form>
      </AdminPanel>
    </div>
  );
}
