"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Archive,
  CheckCircle2,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Upload,
} from "lucide-react";
import { AdminConfirmDialog } from "@/components/admin/admin-shell-client";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField, TextAreaField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch, formatAdminDate } from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/money";
import type {
  AdminCategoryDTO,
  AdminProductListItemDTO,
} from "@/server/services/admin-catalogue.service";
import type { CsvImportResultDTO } from "@/server/services/csv-import.service";

const SAMPLE_CSV_TEMPLATE = `product_slug,product_title,category_slug,description,sku,pack_label,mrp_rupees,selling_price_rupees,opening_stock,is_combo,disclaimer
sasa-herbal-sample,SASA Herbal Sample Draft,daily-wellness,"Draft description awaiting client review and product photography.",SASA-SMP-100G,100g Pack,499,399,10,false,"Ayurvedic wellness product. Consult a qualified practitioner before use."`;

export function ProductsManager({
  initialItems,
  initialTotal,
  categories,
}: {
  initialItems: AdminProductListItemDTO[];
  initialTotal: number;
  categories: AdminCategoryDTO[];
}) {
  const [items, setItems] = useState<AdminProductListItemDTO[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(Math.max(1, Math.ceil(initialTotal / 20)));
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("");
  const [stock, setStock] = useState("");
  const [loading, setLoading] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<AdminProductListItemDTO | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  // CSV Import panel state
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvRunning, setCsvRunning] = useState(false);
  const [csvResult, setCsvResult] = useState<CsvImportResultDTO | null>(null);

  async function loadProducts(targetPage = 1) {
    setLoading(true);
    setFeedback(null);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: "20",
      });
      if (q.trim()) params.set("q", q.trim());
      if (categoryId) params.set("categoryId", categoryId);
      if (status) params.set("status", status);
      if (stock) params.set("stock", stock);

      const data = await adminFetch<{
        items: AdminProductListItemDTO[];
        total: number;
        page: number;
        totalPages: number;
      }>(`/api/v1/admin/products?${params.toString()}`);

      setItems(data.items);
      setTotal(data.total);
      setPage(data.page);
      setTotalPages(data.totalPages);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to load products.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleArchive() {
    if (!archiveTarget) return;
    setArchiving(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/products/${archiveTarget.id}`, {
        method: "DELETE",
      });
      setFeedback({
        type: "success",
        text: `Product "${archiveTarget.title}" archived safely.`,
      });
      setArchiveTarget(null);
      await loadProducts(page);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to archive product.",
      });
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  }

  async function runCsvImport(dryRun: boolean) {
    if (!csvText.trim()) {
      setFeedback({ type: "error", text: "Paste CSV content or upload a .csv file first." });
      return;
    }
    setCsvRunning(true);
    setFeedback(null);
    setCsvResult(null);
    try {
      const res = await fetch("/api/v1/admin/products/import", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText, dryRun }),
      });
      const payload = (await res.json()) as {
        success: boolean;
        data?: CsvImportResultDTO;
        error?: { message?: string };
      };
      if (payload.success && payload.data) {
        setCsvResult(payload.data);
        if (!dryRun && payload.data.valid) {
          setFeedback({
            type: "success",
            text: `Imported ${payload.data.createdProducts} draft product(s) and ${payload.data.createdVariants} variant(s). Review and publish each product after attaching verified imagery.`,
          });
          setCsvText("");
          await loadProducts(1);
        }
      } else {
        setFeedback({
          type: "error",
          text: payload.error?.message ?? "CSV import failed.",
        });
      }
    } catch {
      setFeedback({ type: "error", text: "Network error while processing CSV import." });
    } finally {
      setCsvRunning(false);
    }
  }

  function handleCsvFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCsvText(reader.result);
        setCsvResult(null);
      }
    };
    reader.readAsText(file, "utf-8");
    event.target.value = "";
  }

  const columns: readonly TableColumn<AdminProductListItemDTO>[] = [
    {
      key: "product",
      header: "Product",
      isRowHeader: true,
      render: (item) => (
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[6px] border border-[#E4DCC8] bg-[#F4EFDF]">
            {item.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.thumbnailUrl}
                alt={item.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-[0.65rem] text-[#525951]">
                No img
              </span>
            )}
          </div>
          <div className="min-w-0">
            <Link
              href={`/admin/products/${item.id}/edit`}
              className="font-semibold text-[#12372A] hover:underline"
            >
              {item.title}
            </Link>
            <p className="text-xs text-[#525951]">
              {item.categoryName} · {item.variantCount} variant(s)
              {item.isFeatured ? " · Featured" : ""}
            </p>
            {item.skus.length > 0 && (
              <p className="font-mono text-[0.6875rem] text-[#525951]">
                {item.skus.slice(0, 2).join(", ")}
                {item.skus.length > 2 ? ` +${item.skus.length - 2}` : ""}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "price",
      header: "Price",
      align: "right",
      render: (item) => {
        if (item.minPricePaise === null) {
          return <span className="text-xs text-[#525951]">No variants</span>;
        }
        if (item.minPricePaise === item.maxPricePaise || item.maxPricePaise === null) {
          return <span className="font-medium">{formatInrFromPaise(item.minPricePaise)}</span>;
        }
        return (
          <span className="font-medium">
            {formatInrFromPaise(item.minPricePaise)} – {formatInrFromPaise(item.maxPricePaise)}
          </span>
        );
      },
    },
    {
      key: "stock",
      header: "Available Stock",
      align: "right",
      render: (item) => (
        <Badge
          tone={
            item.totalAvailableStock <= 0
              ? "danger"
              : item.totalAvailableStock <= 5
                ? "warning"
                : "herbal"
          }
        >
          {item.totalAvailableStock} units
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item) => (
        <div className="flex flex-wrap gap-1">
          <Badge
            tone={
              item.status === "PUBLISHED"
                ? "forest"
                : item.status === "ARCHIVED"
                  ? "neutral"
                  : "gold"
            }
          >
            {item.status}
          </Badge>
          {item.complianceReviewedAt && (
            <Badge tone="herbal">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Reviewed
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "updated",
      header: "Updated",
      render: (item) => (
        <span className="text-xs text-[#525951]">{formatAdminDate(item.updatedAt)}</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (item) => (
        <div className="flex justify-end gap-1.5">
          <ButtonLink href={`/admin/products/${item.id}/edit`} variant="secondary" size="sm">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </ButtonLink>
          {item.status !== "ARCHIVED" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setArchiveTarget(item)}
              aria-label={`Archive ${item.title}`}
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
      {feedback && <Alert variant={feedback.type}>{feedback.text}</Alert>}

      {/* Filters & Toolbar */}
      <div className="rounded-[6px] border border-[#E4DCC8] bg-white p-4 space-y-4">
        <div className="grid gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
            <TextInput
              label="Search products or SKU"
              placeholder="Title, slug, or SKU…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <SelectField
              label="Category"
              value={categoryId}
              options={[
                { value: "", label: "All categories" },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
              onChange={(e) => setCategoryId(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <SelectField
              label="Status"
              value={status}
              options={[
                { value: "", label: "All statuses" },
                { value: "PUBLISHED", label: "Published" },
                { value: "DRAFT", label: "Draft" },
                { value: "ARCHIVED", label: "Archived" },
              ]}
              onChange={(e) => setStatus(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <SelectField
              label="Stock Filter"
              value={stock}
              options={[
                { value: "", label: "All stock states" },
                { value: "in_stock", label: "In stock" },
                { value: "low_stock", label: "Low stock" },
                { value: "out_of_stock", label: "Out of stock" },
              ]}
              onChange={(e) => setStock(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE8D7] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={loading}
              onClick={() => void loadProducts(1)}
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Apply Filters
            </Button>
            <Button
              variant="gold"
              size="sm"
              onClick={() => setCsvOpen((v) => !v)}
              data-testid="toggle-csv-import-btn"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {csvOpen ? "Hide CSV Import" : "Bulk CSV Import"}
            </Button>
          </div>
          <ButtonLink href="/admin/products/new" variant="primary" size="sm">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Product
          </ButtonLink>
        </div>
      </div>

      {/* Collapsible CSV Product Import Panel */}
      {csvOpen && (
        <AdminPanel title="CSV Product & Variant Import (Drafts Only)">
          <div className="space-y-4">
            <Alert variant="info">
              Imported products are always created in <strong>DRAFT</strong> status so
              administrators can attach verified photography and confirm compliance review
              before publishing. Run <strong>Validate Dry-Run</strong> first to inspect
              line-by-line checks.
            </Alert>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-[6px] border border-[#12372A] bg-[#F2ECE0] px-3.5 py-2 text-sm font-medium text-[#12372A] hover:bg-[#E7DEC9]">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Load .csv File</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileUpload}
                  className="sr-only"
                />
              </label>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCsvText(SAMPLE_CSV_TEMPLATE);
                  setCsvResult(null);
                }}
              >
                Load Sample CSV Row
              </Button>
            </div>

            <TextAreaField
              label="CSV Content"
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="product_slug,product_title,category_slug,description,sku,pack_label,mrp_rupees,selling_price_rupees,opening_stock"
              className="font-mono text-xs"
            />

            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                loading={csvRunning}
                onClick={() => void runCsvImport(true)}
              >
                Validate Dry-Run
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={csvRunning}
                onClick={() => void runCsvImport(false)}
              >
                Import as Drafts
              </Button>
            </div>

            {csvResult && (
              <div className="space-y-3 border-t border-[#EFE8D7] pt-4">
                {csvResult.valid ? (
                  <Alert variant="success">
                    {csvResult.dryRun
                      ? `Dry-run passed: ${csvResult.validRowCount} valid row(s) ready to import.`
                      : `Committed ${csvResult.createdProducts} draft product(s) and ${csvResult.createdVariants} variant(s).`}
                  </Alert>
                ) : (
                  <Alert variant="error" title="CSV Validation Errors Found">
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                      {csvResult.errors.map((err, idx) => (
                        <li key={`${err.rowNumber}-${err.field}-${idx}`}>
                          Row {err.rowNumber} (<code>{err.field}</code>): {err.message}
                        </li>
                      ))}
                    </ul>
                  </Alert>
                )}
              </div>
            )}
          </div>
        </AdminPanel>
      )}

      {/* Product Table */}
      <ResponsiveTable
        caption={`Catalogue Products (${total} matching)`}
        columns={columns}
        rows={items}
        rowKey={(p) => p.id}
        emptyMessage="No products match the current filter criteria."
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
              onClick={() => void loadProducts(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => void loadProducts(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <AdminConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        loading={archiving}
        title="Archive Product"
        description={
          archiveTarget
            ? `Archive "${archiveTarget.title}"? It will be hidden from the public storefront immediately while preserving historical records safely.`
            : ""
        }
        confirmLabel="Archive Product"
      />
    </div>
  );
}
