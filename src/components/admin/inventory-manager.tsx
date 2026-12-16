"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowDownUp, Search } from "lucide-react";
import { AccessibleDialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";
import type {
  AdminInventoryItemDTO,
  InventoryMovementDTO,
} from "@/server/services/admin-inventory.service";

export function InventoryManager({
  initialItems,
  initialMovements,
  defaultThreshold,
}: {
  initialItems: AdminInventoryItemDTO[];
  initialMovements: InventoryMovementDTO[];
  defaultThreshold: number;
}) {
  const [items, setItems] = useState<AdminInventoryItemDTO[]>(initialItems);
  const [movements, setMovements] = useState<InventoryMovementDTO[]>(initialMovements);
  const [q, setQ] = useState("");
  const [stockFilter, setStockFilter] = useState("all");
  const [loading, setLoading] = useState(false);

  const [adjustTarget, setAdjustTarget] = useState<AdminInventoryItemDTO | null>(null);
  const [deltaInput, setDeltaInput] = useState("");
  const [reason, setReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refreshAll(queryText = q, filter = stockFilter) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: "1", limit: "50", stock: filter });
      if (queryText.trim()) params.set("q", queryText.trim());

      const [invData, movData] = await Promise.all([
        adminFetch<{ items: AdminInventoryItemDTO[] }>(
          `/api/v1/admin/inventory?${params.toString()}`,
        ),
        adminFetch<{ items: InventoryMovementDTO[] }>(
          "/api/v1/admin/inventory/movements?page=1&limit=30",
        ),
      ]);
      setItems(invData.items);
      setMovements(movData.items);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to load inventory.",
      });
    } finally {
      setLoading(false);
    }
  }

  function openAdjustDialog(item: AdminInventoryItemDTO) {
    setAdjustTarget(item);
    setDeltaInput("");
    setReason("");
    setFeedback(null);
  }

  async function handleAdjustSubmit(event: FormEvent) {
    event.preventDefault();
    if (!adjustTarget) return;
    setAdjusting(true);
    setFeedback(null);

    try {
      const quantityDelta = Number.parseInt(deltaInput, 10);
      await adminFetch("/api/v1/admin/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({
          variantId: adjustTarget.variantId,
          quantityDelta,
          reason: reason.trim(),
        }),
      });
      setFeedback({
        type: "success",
        text: `Adjusted ${adjustTarget.sku} by ${quantityDelta > 0 ? `+${quantityDelta}` : quantityDelta} units.`,
      });
      setAdjustTarget(null);
      await refreshAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Stock adjustment failed.",
      });
    } finally {
      setAdjusting(false);
    }
  }

  const invColumns: readonly TableColumn<AdminInventoryItemDTO>[] = [
    {
      key: "sku",
      header: "SKU & Product",
      isRowHeader: true,
      render: (item) => (
        <div>
          <p className="font-mono text-xs font-semibold text-[#12372A]">{item.sku}</p>
          <Link
            href={`/admin/products/${item.productId}/edit?tab=variants`}
            className="text-sm font-medium text-[#202820] hover:text-[#12372A] hover:underline"
          >
            {item.productTitle}
          </Link>
          <p className="text-xs text-[#525951]">
            {item.packLabel}
            {item.isCombo ? " · Combo" : ""}
          </p>
        </div>
      ),
    },
    {
      key: "onHand",
      header: "On Hand",
      align: "right",
      render: (item) => <span className="font-semibold">{item.stockOnHand}</span>,
    },
    {
      key: "reserved",
      header: "Reserved",
      align: "right",
      render: (item) => <span className="text-xs text-[#525951]">{item.stockReserved}</span>,
    },
    {
      key: "available",
      header: "Available",
      align: "right",
      render: (item) => (
        <Badge
          tone={
            item.stockState === "OUT_OF_STOCK"
              ? "danger"
              : item.stockState === "LOW_STOCK"
                ? "warning"
                : "herbal"
          }
        >
          {item.availableStock} avail
        </Badge>
      ),
    },
    {
      key: "threshold",
      header: "Alert Threshold",
      align: "right",
      render: (item) => (
        <span className="text-xs text-[#525951]">≤ {item.effectiveThreshold}</span>
      ),
    },
    {
      key: "actions",
      header: "Adjust",
      align: "right",
      render: (item) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => openAdjustDialog(item)}
          data-testid={`adjust-stock-${item.sku}`}
        >
          <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
          Adjust Stock
        </Button>
      ),
    },
  ];

  const movementColumns: readonly TableColumn<InventoryMovementDTO>[] = [
    {
      key: "time",
      header: "Timestamp",
      isRowHeader: true,
      render: (m) => (
        <span className="text-xs text-[#525951]">{formatAdminDateTime(m.createdAt)}</span>
      ),
    },
    {
      key: "sku",
      header: "SKU & Product",
      render: (m) => (
        <div>
          <p className="font-mono text-xs font-semibold text-[#12372A]">{m.sku}</p>
          <p className="text-xs text-[#525951]">
            {m.productTitle} — {m.packLabel}
          </p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Movement",
      render: (m) => <Badge tone="cream">{m.movementType}</Badge>,
    },
    {
      key: "delta",
      header: "Delta",
      align: "right",
      render: (m) => (
        <Badge tone={m.quantityDelta > 0 ? "herbal" : "danger"}>
          {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
        </Badge>
      ),
    },
    {
      key: "beforeAfter",
      header: "Stock Change",
      align: "right",
      render: (m) => (
        <span className="font-mono text-xs">
          {m.stockBefore} → {m.stockAfter}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason & Operator",
      render: (m) => (
        <div>
          <p className="text-xs text-[#202820]">{m.reason}</p>
          <p className="text-[0.6875rem] text-[#525951]">{m.actorName || "System"}</p>
        </div>
      ),
    },
  ];

  const parsedDelta = Number.parseInt(deltaInput || "0", 10);
  const projectedStock =
    adjustTarget && Number.isFinite(parsedDelta)
      ? adjustTarget.stockOnHand + parsedDelta
      : null;

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.text}</Alert>}

      <div className="grid gap-3 rounded-[6px] border border-[#E4DCC8] bg-white p-4 md:grid-cols-12 md:items-end">
        <div className="md:col-span-6">
          <TextInput
            label="Search by SKU, product, or pack label"
            placeholder="e.g., SASA-..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="md:col-span-4">
          <SelectField
            label="Stock State Filter"
            value={stockFilter}
            options={[
              { value: "all", label: "All variants" },
              { value: "low_stock", label: `Low stock (≤ threshold, default ${defaultThreshold})` },
              { value: "out_of_stock", label: "Out of stock (0 available)" },
              { value: "in_stock", label: "In stock" },
            ]}
            onChange={(e) => setStockFilter(e.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <Button
            variant="primary"
            size="md"
            loading={loading}
            className="w-full"
            onClick={() => void refreshAll(q, stockFilter)}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Filter
          </Button>
        </div>
      </div>

      <ResponsiveTable
        caption={`Sellable Variant Inventory (${items.length})`}
        columns={invColumns}
        rows={items}
        rowKey={(r) => r.variantId}
        emptyMessage="No variants match the selected stock filter."
      />

      <div className="space-y-2">
        <h2 className="text-base font-semibold text-[#202820]">
          Immutable Inventory Movement Ledger
        </h2>
        <ResponsiveTable
          caption="Recent stock adjustments and opening inventory records"
          columns={movementColumns}
          rows={movements}
          rowKey={(m) => m.id}
          emptyMessage="No inventory movements recorded yet."
        />
      </div>

      <AccessibleDialog
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={adjustTarget ? `Adjust Stock — ${adjustTarget.sku}` : "Adjust Stock"}
        description={
          adjustTarget
            ? `${adjustTarget.productTitle} (${adjustTarget.packLabel}) · Current on hand: ${adjustTarget.stockOnHand} · Reserved: ${adjustTarget.stockReserved}`
            : undefined
        }
      >
        {adjustTarget && (
          <form onSubmit={handleAdjustSubmit} className="space-y-4" data-testid="inventory-adjust-form">
            <TextInput
              label="Quantity Change (+ to restock, - to deduct)"
              type="number"
              required
              hint="Cannot drop stock below 0 or below currently reserved units."
              value={deltaInput}
              onChange={(e) => setDeltaInput(e.target.value)}
              placeholder="e.g., 25 or -3"
            />

            {projectedStock !== null && deltaInput.trim() !== "" && (
              <p
                className={`rounded-[6px] border px-3 py-2 text-xs font-medium ${
                  projectedStock < adjustTarget.stockReserved || projectedStock < 0
                    ? "border-[#E4AAAA] bg-[#FDF0F0] text-[#8F1919]"
                    : "border-[#C5D1B2] bg-[#EDF2E5] text-[#204A35]"
                }`}
              >
                Projected Stock On Hand: {adjustTarget.stockOnHand} → {projectedStock} units
                {projectedStock < adjustTarget.stockReserved
                  ? ` (Blocked: below ${adjustTarget.stockReserved} reserved)`
                  : ""}
              </p>
            )}

            <TextInput
              label="Audit Reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Fresh Kareli batch received (Batch #14) / Damaged bottle write-off"
            />

            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setAdjustTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={adjusting}
                data-testid="inventory-adjust-submit"
              >
                Commit Adjustment
              </Button>
            </div>
          </form>
        )}
      </AccessibleDialog>
    </div>
  );
}
