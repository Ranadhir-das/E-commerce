"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Search } from "lucide-react";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/money";
import type { OrderSummaryDTO } from "@/types/commerce";

interface OrdersManagerProps {
  initialItems: OrderSummaryDTO[];
  initialPagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function fulfilmentTone(status: string): BadgeTone {
  switch (status) {
    case "DELIVERED":
      return "forest";
    case "CANCELLED":
    case "RETURNED":
      return "danger";
    case "SHIPPED":
    case "OUT_FOR_DELIVERY":
      return "herbal";
    default:
      return "cream";
  }
}

function paymentTone(status: string): BadgeTone {
  switch (status) {
    case "CAPTURED":
      return "herbal";
    case "FAILED":
    case "COD_FAILED":
      return "danger";
    case "REFUNDED":
    case "PARTIALLY_REFUNDED":
      return "warning";
    default:
      return "gold";
  }
}

export function OrdersManager({
  initialItems,
  initialPagination,
}: OrdersManagerProps) {
  const [items, setItems] = useState(initialItems);
  const [pagination, setPagination] = useState(initialPagination);
  const [q, setQ] = useState("");
  const [fulfilmentStatus, setFulfilmentStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [reconciliationStatus, setReconciliationStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchOrders(nextPage = 1) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: "20",
      });
      if (q.trim()) params.set("q", q.trim());
      if (fulfilmentStatus) params.set("fulfilmentStatus", fulfilmentStatus);
      if (paymentStatus) params.set("paymentStatus", paymentStatus);
      if (paymentMethod) params.set("paymentMethod", paymentMethod);
      if (reconciliationStatus)
        params.set("reconciliationStatus", reconciliationStatus);

      const data = await adminFetch<{
        items: OrderSummaryDTO[];
        pagination: OrdersManagerProps["initialPagination"];
      }>(`/api/v1/admin/orders?${params.toString()}`);
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }

  const columns: readonly TableColumn<OrderSummaryDTO>[] = [
    {
      key: "orderNumber",
      header: "Order #",
      isRowHeader: true,
      render: (row) => (
        <div>
          <Link
            href={`/admin/orders/${row.id}`}
            className="font-mono text-xs font-bold text-[#12372A] hover:underline"
          >
            {row.orderNumber}
          </Link>
          {row.reconciliationStatus !== "NORMAL" && (
            <div className="mt-1">
              <Badge tone="danger">{row.reconciliationStatus}</Badge>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-[#202820]">{row.customerName}</p>
          <p className="text-[#525951]">{row.customerEmail}</p>
        </div>
      ),
    },
    {
      key: "items",
      header: "Items",
      render: (row) => (
        <div className="text-xs">
          <p className="text-[#202820] line-clamp-1">{row.firstItemTitle}</p>
          <p className="text-[#525951]">{row.itemCount} unit(s)</p>
        </div>
      ),
    },
    {
      key: "payment",
      header: "Payment",
      render: (row) => (
        <div className="space-y-1">
          <Badge tone={paymentTone(row.paymentStatus)}>{row.paymentStatus}</Badge>
          <p className="text-[11px] text-[#525951]">{row.paymentMethod}</p>
        </div>
      ),
    },
    {
      key: "fulfilment",
      header: "Fulfilment",
      render: (row) => (
        <Badge tone={fulfilmentTone(row.fulfilmentStatus)}>
          {row.fulfilmentStatus}
        </Badge>
      ),
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (row) => (
        <span className="text-xs font-bold text-[#12372A] tabular-nums">
          {formatInrFromPaise(row.totalPaise)}
        </span>
      ),
    },
    {
      key: "placedAt",
      header: "Placed",
      align: "right",
      render: (row) => (
        <span className="text-xs text-[#525951]">
          {formatAdminDateTime(row.placedAt)}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      align: "right",
      render: (row) => (
        <ButtonLink href={`/admin/orders/${row.id}`} variant="secondary" size="sm">
          Manage
        </ButtonLink>
      ),
    },
  ];

  const exportParams = new URLSearchParams();
  if (fulfilmentStatus) exportParams.set("fulfilmentStatus", fulfilmentStatus);
  if (paymentStatus) exportParams.set("paymentStatus", paymentStatus);
  const exportHref = `/api/v1/admin/exports/orders${exportParams.toString() ? `?${exportParams.toString()}` : ""}`;

  return (
    <div className="space-y-5">
      <AdminPanel title="Filter & Export Orders">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchOrders(1);
          }}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
        >
          <div className="lg:col-span-2">
            <label htmlFor="admin-orders-q" className="visually-hidden">
              Search orders
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#525951]"
                aria-hidden="true"
              />
              <input
                id="admin-orders-q"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Order #, customer name/email, tracking..."
                className="min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <select
            aria-label="Filter by fulfilment status"
            value={fulfilmentStatus}
            onChange={(e) => setFulfilmentStatus(e.target.value)}
            className="min-h-11 rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
          >
            <option value="">All Fulfilment</option>
            <option value="PLACED">Placed</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PACKED">Packed</option>
            <option value="SHIPPED">Shipped</option>
            <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="RETURNED">Returned</option>
          </select>

          <select
            aria-label="Filter by payment status"
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            className="min-h-11 rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
          >
            <option value="">All Payment Status</option>
            <option value="PENDING">Pending</option>
            <option value="AWAITING_COD">Awaiting COD</option>
            <option value="AUTHORIZED">Authorized</option>
            <option value="CAPTURED">Captured</option>
            <option value="FAILED">Failed</option>
            <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
            <option value="REFUNDED">Refunded</option>
            <option value="COD_FAILED">COD Failed</option>
          </select>

          <select
            aria-label="Filter by payment method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="min-h-11 rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
          >
            <option value="">All Methods</option>
            <option value="RAZORPAY">Online (Razorpay)</option>
            <option value="COD">Cash on Delivery</option>
          </select>

          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="md" loading={loading} className="flex-1">
              Apply
            </Button>
            <ButtonLink
              href={exportHref}
              variant="secondary"
              size="md"
              data-testid="admin-orders-export-csv"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              CSV
            </ButtonLink>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 text-[#525951]">
            <input
              type="checkbox"
              checked={reconciliationStatus === "PAID_OUT_OF_STOCK_REVIEW"}
              onChange={(e) => {
                const next = e.target.checked ? "PAID_OUT_OF_STOCK_REVIEW" : "";
                setReconciliationStatus(next);
              }}
              className="h-4 w-4 accent-[#12372A]"
            />
            Show only PAID_OUT_OF_STOCK_REVIEW reconciliation alerts
          </label>
        </div>
      </AdminPanel>

      {error && <Alert variant="error">{error}</Alert>}

      <ResponsiveTable
        caption={`${pagination.total} order(s) matching current filters`}
        columns={columns}
        rows={items}
        rowKey={(r) => r.id}
        emptyMessage="No orders match the current filter criteria."
      />

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-[#525951]">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => fetchOrders(pagination.page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => fetchOrders(pagination.page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
