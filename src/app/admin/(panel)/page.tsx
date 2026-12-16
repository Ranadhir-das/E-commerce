import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Boxes,
  FolderPlus,
  Inbox,
  PackagePlus,
  ShoppingCart,
  Star,
  Tag,
} from "lucide-react";
import {
  AdminPageHeader,
  AdminPanel,
  AdminStatCard,
} from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { formatAdminDateTime } from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/money";
import {
  defaultAdminDashboardService,
  type AdminDashboardDTO,
  type LowStockVariantAlertDTO,
} from "@/server/services/admin-dashboard.service";
import type { AuditLogDTO } from "@/server/services/audit.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard",
};

type RecentOrderRow = AdminDashboardDTO["commerce"]["recentOrders"][number];

export default async function AdminDashboardPage() {
  const data = await defaultAdminDashboardService.getDashboardMetrics();

  const recentOrderColumns: readonly TableColumn<RecentOrderRow>[] = [
    {
      key: "orderNumber",
      header: "Order #",
      isRowHeader: true,
      render: (row) => (
        <Link
          href={`/admin/orders/${row.id}`}
          className="font-mono text-xs font-semibold text-[#12372A] hover:underline"
        >
          {row.orderNumber}
        </Link>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (row) => <span className="text-xs text-[#202820]">{row.customerName}</span>,
    },
    {
      key: "payment",
      header: "Payment",
      render: (row) => (
        <span className="text-xs text-[#525951]">
          {row.paymentMethod} · {row.paymentStatus}
        </span>
      ),
    },
    {
      key: "status",
      header: "Fulfilment",
      render: (row) => (
        <Badge
          tone={
            row.fulfilmentStatus === "DELIVERED"
              ? "herbal"
              : row.fulfilmentStatus === "CANCELLED"
                ? "danger"
                : "cream"
          }
        >
          {row.fulfilmentStatus}
        </Badge>
      ),
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (row) => (
        <span className="text-xs font-semibold text-[#12372A] tabular-nums">
          {formatInrFromPaise(row.totalPaise)}
        </span>
      ),
    },
  ];

  const lowStockColumns: readonly TableColumn<LowStockVariantAlertDTO>[] = [
    {
      key: "sku",
      header: "SKU",
      isRowHeader: true,
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-[#12372A]">{row.sku}</span>
      ),
    },
    {
      key: "product",
      header: "Product & Pack",
      render: (row) => (
        <div>
          <Link
            href={`/admin/products/${row.productId}/edit`}
            className="font-medium text-[#12372A] hover:underline"
          >
            {row.productTitle}
          </Link>
          <p className="text-xs text-[#525951]">{row.packLabel}</p>
        </div>
      ),
    },
    {
      key: "available",
      header: "Available",
      align: "right",
      render: (row) => (
        <Badge tone={row.availableStock <= 0 ? "danger" : "warning"}>
          {row.availableStock <= 0 ? "Out of stock" : `${row.availableStock} left`}
        </Badge>
      ),
    },
    {
      key: "threshold",
      header: "Alert At",
      align: "right",
      render: (row) => <span className="text-xs text-[#525951]">≤ {row.threshold}</span>,
    },
  ];

  const activityColumns: readonly TableColumn<AuditLogDTO>[] = [
    {
      key: "action",
      header: "Action",
      isRowHeader: true,
      render: (row) => (
        <span className="font-mono text-xs font-medium text-[#12372A]">{row.action}</span>
      ),
    },
    {
      key: "entity",
      header: "Resource",
      render: (row) => <span className="text-xs text-[#202820]">{row.entityType}</span>,
    },
    {
      key: "actor",
      header: "Operator",
      render: (row) => (
        <span className="text-xs text-[#525951]">{row.actorName || row.actorRole}</span>
      ),
    },
    {
      key: "time",
      header: "Timestamp",
      align: "right",
      render: (row) => (
        <span className="text-xs text-[#525951]">{formatAdminDateTime(row.createdAt)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Operations Overview"
        subtitle="Live database metrics across orders, revenue collection, fulfilment, catalogue, inventory, reviews, and customer support."
        actions={
          <>
            <ButtonLink href="/admin/orders" variant="primary" size="sm">
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              Manage Orders
            </ButtonLink>
            <ButtonLink href="/admin/reports" variant="secondary" size="sm">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              Sales Reports
            </ButtonLink>
          </>
        }
      />

      {data.commerce.needsReviewOrders > 0 && (
        <Alert variant="warning" title="Manual Order Reconciliation Required">
          {data.commerce.needsReviewOrders} order(s) require immediate manual review
          (for example, late payment captured after stock reservation expiry).{" "}
          <Link href="/admin/orders?reconciliationStatus=PAID_OUT_OF_STOCK_REVIEW" className="font-semibold underline">
            Inspect flagged orders
          </Link>
          .
        </Alert>
      )}

      {/* Commerce & Revenue KPIs (Real DB Aggregates Only) */}
      <section aria-label="Commerce and revenue metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Net Collected Revenue"
          value={formatInrFromPaise(data.commerce.netCollectedRevenuePaise)}
          note={`Online ${formatInrFromPaise(data.commerce.capturedOnlinePaise)} · COD collected ${formatInrFromPaise(data.commerce.collectedCodPaise)} · Refunds −${formatInrFromPaise(data.commerce.completedRefundsPaise)}`}
        />
        <AdminStatCard
          label="Total Orders"
          value={String(data.commerce.totalOrders)}
          note={`${data.commerce.confirmedOrdersToPack} to pack · ${data.commerce.shippedOrders} in transit · ${data.commerce.deliveredOrders} delivered`}
        />
        <AdminStatCard
          label="Pending COD Receivable"
          value={formatInrFromPaise(data.commerce.pendingCodPaise)}
          note={`${data.commerce.pendingPaymentOrders} unpaid online · ${data.commerce.openOrderRequests} open return/cancel requests`}
        />
        <AdminStatCard
          label="Pending Product Reviews"
          value={String(data.commerce.pendingReviews)}
          note="Verified-buyer reviews awaiting moderation"
        />
      </section>

      {/* Catalogue & Operations KPI Grid */}
      <section aria-label="Store catalogue and support metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Catalogue Products"
          value={String(data.products.total)}
          note={`${data.products.published} published · ${data.products.draft} draft · ${data.products.archived} archived`}
        />
        <AdminStatCard
          label="Stock Alerts"
          value={String(data.inventory.lowStockVariants + data.inventory.outOfStockVariants)}
          note={`${data.inventory.lowStockVariants} low stock · ${data.inventory.outOfStockVariants} out of stock (${data.inventory.activeVariants} active SKUs)`}
        />
        <AdminStatCard
          label="Registered Customers"
          value={String(data.customers.total)}
          note={`${data.customers.active} active · ${data.customers.suspended} suspended`}
        />
        <AdminStatCard
          label="Pending Enquiries"
          value={String(data.enquiries.pendingCount)}
          note={`${data.enquiries.newCount} new · ${data.enquiries.inProgressCount} in progress (${data.enquiries.total} total)`}
        />
      </section>

      {/* Quick Actions Bar */}
      <AdminPanel title="Quick Actions">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Link
            href="/admin/orders"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <ShoppingCart className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Orders Queue</span>
          </Link>
          <Link
            href="/admin/reports"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <BarChart3 className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Sales &amp; CSV</span>
          </Link>
          <Link
            href="/admin/reviews"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <Star className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Moderate Reviews</span>
          </Link>
          <Link
            href="/admin/products/new"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <PackagePlus className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Add Product</span>
          </Link>
          <Link
            href="/admin/coupons"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <Tag className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Coupons ({data.coupons.active})</span>
          </Link>
          <Link
            href="/admin/enquiries"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <Inbox className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Enquiries</span>
          </Link>
        </div>
      </AdminPanel>

      {/* Recent Orders */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#202820]">Recent Orders</h2>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#12372A] hover:underline"
          >
            View All Orders
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        <ResponsiveTable
          caption="Latest orders recorded in PostgreSQL"
          columns={recentOrderColumns}
          rows={data.commerce.recentOrders}
          rowKey={(r) => r.id}
          emptyMessage="No customer orders have been placed yet."
        />
      </div>

      {/* Low Stock Alerts & Recent Audit Activity */}
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#202820]">
              <AlertTriangle className="h-4 w-4 text-[#7A4107]" aria-hidden="true" />
              Low-Stock &amp; Out-of-Stock Variants
            </h2>
            <Link
              href="/admin/inventory"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#12372A] hover:underline"
            >
              Open Inventory
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <ResponsiveTable
            caption={`Variants at or below alert threshold (default ≤ ${data.inventory.defaultLowStockThreshold})`}
            columns={lowStockColumns}
            rows={data.inventory.lowStockAlerts}
            rowKey={(r) => r.variantId}
            emptyMessage="All active product variants are currently above their low-stock thresholds."
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#202820]">
              Recent Administrative Activity
            </h2>
            <Link
              href="/admin/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#12372A] hover:underline"
            >
              View Full Audit Log
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <ResponsiveTable
            caption="Latest recorded administrative mutations"
            columns={activityColumns}
            rows={data.recentActivity}
            rowKey={(r) => r.id}
            emptyMessage="No administrative actions recorded yet."
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-[#525951]">
        <Link href="/admin/categories" className="inline-flex items-center gap-1 hover:underline">
          <FolderPlus className="h-3.5 w-3.5" />
          Categories ({data.categories.active}/{data.categories.total})
        </Link>
        <span>·</span>
        <Link href="/admin/inventory" className="inline-flex items-center gap-1 hover:underline">
          <Boxes className="h-3.5 w-3.5" />
          Active SKUs ({data.inventory.activeVariants})
        </Link>
      </div>
    </div>
  );
}
