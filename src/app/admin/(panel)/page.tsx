import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  FolderPlus,
  Inbox,
  PackagePlus,
  Sparkles,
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
import {
  defaultAdminDashboardService,
  type LowStockVariantAlertDTO,
} from "@/server/services/admin-dashboard.service";
import type { AuditLogDTO } from "@/server/services/audit.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function AdminDashboardPage() {
  const data = await defaultAdminDashboardService.getDashboardMetrics();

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
      render: (row) => (
        <span className="text-xs text-[#202820]">{row.entityType}</span>
      ),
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
        subtitle="Live database metrics across catalogue, inventory, promotions, customer accounts, website content, and business enquiries."
        actions={
          <>
            <ButtonLink href="/admin/products/new" variant="primary" size="sm">
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
              Add Product
            </ButtonLink>
            <ButtonLink href="/admin/inventory" variant="secondary" size="sm">
              <Boxes className="h-4 w-4" aria-hidden="true" />
              Adjust Inventory
            </ButtonLink>
          </>
        }
      />

      {/* Primary KPI Grid */}
      <section aria-label="Key store metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Catalogue Products"
          value={String(data.products.total)}
          note={`${data.products.published} published · ${data.products.draft} draft · ${data.products.archived} archived`}
        />
        <AdminStatCard
          label="Active Categories"
          value={String(data.categories.active)}
          note={`${data.categories.total} total categories configured`}
        />
        <AdminStatCard
          label="Stock Alerts"
          value={String(data.inventory.lowStockVariants + data.inventory.outOfStockVariants)}
          note={`${data.inventory.lowStockVariants} low stock · ${data.inventory.outOfStockVariants} out of stock (${data.inventory.activeVariants} active SKUs)`}
        />
        <AdminStatCard
          label="Pending Enquiries"
          value={String(data.enquiries.pendingCount)}
          note={`${data.enquiries.newCount} new · ${data.enquiries.inProgressCount} in progress (${data.enquiries.total} total)`}
        />
        <AdminStatCard
          label="Registered Customers"
          value={String(data.customers.total)}
          note={`${data.customers.active} active · ${data.customers.suspended} suspended`}
        />
        <AdminStatCard
          label="Active Coupons"
          value={String(data.coupons.active)}
          note={`${data.coupons.total} total promotions`}
        />
        <AdminStatCard
          label="Published Content"
          value={String(
            data.content.publishedPages +
              data.content.publishedBlogPosts +
              data.content.publishedFaqs,
          )}
          note={`${data.content.publishedPages} pages · ${data.content.publishedBlogPosts} articles · ${data.content.publishedFaqs} FAQs`}
        />
        <AdminStatCard
          label="Active Banners & Testimonials"
          value={String(data.content.activeBanners)}
          note={`${data.content.verifiedTestimonials} verified testimonials · ${data.content.draftPolicies} policy drafts`}
        />
      </section>

      {/* Quick Actions Bar */}
      <AdminPanel title="Quick Actions">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Link
            href="/admin/products/new"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <PackagePlus className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Add Product</span>
          </Link>
          <Link
            href="/admin/categories"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <FolderPlus className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Add Category</span>
          </Link>
          <Link
            href="/admin/inventory"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <Boxes className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Adjust Stock</span>
          </Link>
          <Link
            href="/admin/coupons"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <Tag className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Create Coupon</span>
          </Link>
          <Link
            href="/admin/cms/banners"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Manage Banners</span>
          </Link>
          <Link
            href="/admin/enquiries"
            className="flex items-center gap-2.5 rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] px-3.5 py-3 text-sm font-medium text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0]"
          >
            <Inbox className="h-4 w-4 shrink-0 text-[#426B45]" aria-hidden="true" />
            <span>Review Enquiries</span>
          </Link>
        </div>
      </AdminPanel>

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

      {/* Transparent Commerce Readiness Notice (No Fabricated Revenue/Sales Data) */}
      <Alert variant="info" title="Order & Revenue Reporting">
        Sales totals, payment reconciliation, fulfilment workflows, and GST invoice exports
        are not yet active and will appear here automatically once Checkout &amp; Order
        Management are enabled. No simulated sales or order figures are displayed.
      </Alert>
    </div>
  );
}
