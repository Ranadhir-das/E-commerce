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
import type { AdminFaqDTO } from "@/server/services/admin-content.service";

interface FaqForm {
  category: string;
  question: string;
  questionHi: string;
  answer: string;
  answerHi: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  sortOrder: string;
}

const EMPTY_FAQ: FaqForm = {
  category: "General",
  question: "",
  questionHi: "",
  answer: "",
  answerHi: "",
  status: "DRAFT",
  sortOrder: "0",
};

export function FaqsManager({ initialFaqs }: { initialFaqs: AdminFaqDTO[] }) {
  const [faqs, setFaqs] = useState<AdminFaqDTO[]>(initialFaqs);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FaqForm>(EMPTY_FAQ);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminFaqDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refresh() {
    const data = await adminFetch<{ faqs: AdminFaqDTO[] }>("/api/v1/admin/faqs");
    setFaqs(data.faqs);
  }

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_FAQ);
    setFeedback(null);
  }

  function startEdit(f: AdminFaqDTO) {
    setEditingId(f.id);
    setForm({
      category: f.category,
      question: f.question,
      questionHi: f.questionHi ?? "",
      answer: f.answer,
      answerHi: f.answerHi ?? "",
      status: f.status,
      sortOrder: String(f.sortOrder),
    });
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        category: form.category.trim() || "General",
        productId: null,
        question: form.question.trim(),
        questionHi: form.questionHi.trim() || null,
        answer: form.answer.trim(),
        answerHi: form.answerHi.trim() || null,
        status: form.status,
        sortOrder: Number.parseInt(form.sortOrder || "0", 10) || 0,
      };
      if (editingId) {
        await adminFetch(`/api/v1/admin/faqs/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: "FAQ updated." });
      } else {
        await adminFetch("/api/v1/admin/faqs", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", text: "FAQ created." });
        setForm(EMPTY_FAQ);
      }
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save FAQ.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminFetch(`/api/v1/admin/faqs/${deleteTarget.id}`, { method: "DELETE" });
      setFeedback({ type: "success", text: "FAQ deleted." });
      if (editingId === deleteTarget.id) startCreate();
      setDeleteTarget(null);
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to delete FAQ.",
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly TableColumn<AdminFaqDTO>[] = [
    {
      key: "question",
      header: "Question",
      isRowHeader: true,
      render: (f) => (
        <div>
          <p className="font-medium text-[#202820]">{f.question}</p>
          <p className="line-clamp-1 text-xs text-[#525951]">{f.answer}</p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Group",
      render: (f) => <Badge tone="cream">{f.category}</Badge>,
    },
    {
      key: "order",
      header: "Order",
      align: "right",
      render: (f) => <span className="text-xs">{f.sortOrder}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (f) => (
        <Badge
          tone={
            f.status === "PUBLISHED" ? "forest" : f.status === "ARCHIVED" ? "neutral" : "gold"
          }
        >
          {f.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (f) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => startEdit(f)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteTarget(f)}
            aria-label="Delete FAQ"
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
            New FAQ
          </Button>
        </div>
        <ResponsiveTable
          caption={`Frequently Asked Questions (${faqs.length})`}
          columns={columns}
          rows={faqs}
          rowKey={(f) => f.id}
          emptyMessage="No FAQs configured yet."
        />
      </div>

      <div className="xl:col-span-5">
        <AdminPanel title={editingId ? "Edit FAQ" : "Add FAQ Entry"}>
          {feedback && (
            <Alert variant={feedback.type} className="mb-4">
              {feedback.text}
            </Alert>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <TextInput
                label="Category"
                required
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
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
                  setForm((p) => ({ ...p, status: e.target.value as FaqForm["status"] }))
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

            <TextInput
              label="Question (English)"
              required
              value={form.question}
              onChange={(e) => setForm((p) => ({ ...p, question: e.target.value }))}
            />
            <TextInput
              label="Question (Hindi)"
              value={form.questionHi}
              onChange={(e) => setForm((p) => ({ ...p, questionHi: e.target.value }))}
            />
            <TextAreaField
              label="Answer (English)"
              required
              rows={4}
              value={form.answer}
              onChange={(e) => setForm((p) => ({ ...p, answer: e.target.value }))}
            />
            <TextAreaField
              label="Answer (Hindi)"
              rows={3}
              value={form.answerHi}
              onChange={(e) => setForm((p) => ({ ...p, answerHi: e.target.value }))}
            />

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" variant="primary" loading={saving}>
                {editingId ? "Update FAQ" : "Create FAQ"}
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
        title="Delete FAQ"
        description="Permanently delete this FAQ entry?"
        confirmLabel="Delete FAQ"
      />
    </div>
  );
}
