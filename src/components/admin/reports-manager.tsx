"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { AdminPanel, AdminStatCard } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/money";
import type { SalesReportDTO } from "@/types/commerce";

interface ReportsManagerProps {
  initialReport: SalesReportDTO;
}

export function ReportsManager({ initialReport }: ReportsManagerProps) {
  const [report, setReport] = useState(initialReport);
  const [fromDate, setFromDate] = useState(initialReport.range.from.slice(0, 10));
  const [toDate, setToDate] = useState(initialReport.range.to.slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshReport(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set("from", `${fromDate}T00:00:00.000Z`);
      if (toDate) params.set("to", `${toDate}T23:59:59.999Z`);
      const data = await adminFetch<{ report: SalesReportDTO }>(
        `/api/v1/admin/reports?${params.toString()}`,
      );
      setReport(data.report);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  const topColumns: readonly TableColumn<SalesReportDTO["topProducts"][number]>[] = [
    {
      key: "title",
      header: "Product",
      isRowHeader: true,
      render: (r) => <span className="font-medium text-[#12372A]">{r.productTitle}</span>,
    },
    {
      key: "units",
      header: "Units Sold",
      align: "right",
      render: (r) => <span className="tabular-nums font-semibold">{r.unitsSold}</span>,
    },
    {
      key: "gross",
      header: "Gross Line Revenue",
      align: "right",
      render: (r) => (
        <span className="tabular-nums font-semibold text-[#12372A]">
          {formatInrFromPaise(r.grossRevenuePaise)}
        </span>
      ),
    },
  ];

  const ordersExportHref = `/api/v1/admin/exports/orders?from=${encodeURIComponent(
    `${fromDate}T00:00:00.000Z`,
  )}&to=${encodeURIComponent(`${toDate}T23:59:59.999Z`)}`;

  return (
    <div className="space-y-6" data-testid="admin-reports-manager">
      <AdminPanel title="Date Range & Audit-Logged CSV Exports">
        <form
          onSubmit={refreshReport}
          className="flex flex-wrap items-end justify-between gap-4"
        >
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="report-from"
                className="block text-xs font-semibold text-[#202820]"
              >
                From (UTC Date)
              </label>
              <input
                id="report-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="mt-1 min-h-10 rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="report-to"
                className="block text-xs font-semibold text-[#202820]"
              >
                To (UTC Date)
              </label>
              <input
                id="report-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1 min-h-10 rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
              />
            </div>
            <Button type="submit" variant="primary" size="md" loading={loading}>
              Refresh Report
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            <ButtonLink
              href={ordersExportHref}
              variant="secondary"
              size="sm"
              data-testid="export-orders-csv-btn"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export Orders CSV
            </ButtonLink>
            <ButtonLink
              href="/api/v1/admin/exports/customers"
              variant="secondary"
              size="sm"
              data-testid="export-customers-csv-btn"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export Customers CSV
            </ButtonLink>
          </div>
        </form>
      </AdminPanel>

      {error && <Alert variant="error">{error}</Alert>}

      {/* Accountant-grade financial KPIs */}
      <section aria-label="Revenue accounting breakdown" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AdminStatCard
          label="Net Collected Revenue"
          value={formatInrFromPaise(report.kpis.netCollectedRevenuePaise)}
          note="Captured Online + Collected COD − Completed Refunds"
        />
        <AdminStatCard
          label="Captured Online Payments"
          value={formatInrFromPaise(report.kpis.capturedOnlinePaise)}
          note={`Excludes ${report.kpis.pendingPaymentOrders} unpaid/pending online order(s)`}
        />
        <AdminStatCard
          label="COD Collected vs Pending"
          value={formatInrFromPaise(report.kpis.collectedCodPaise)}
          note={`Pending COD receivable: ${formatInrFromPaise(report.kpis.pendingCodPaise)}`}
        />
        <AdminStatCard
          label="Gross Confirmed Order Value"
          value={formatInrFromPaise(report.kpis.grossOrderValuePaise)}
          note={`${report.kpis.confirmedOrders} confirmed/fulfilled orders · ${report.kpis.deliveredOrders} delivered`}
        />
        <AdminStatCard
          label="Completed Refunds"
          value={formatInrFromPaise(report.kpis.completedRefundsPaise)}
          note={`${report.kpis.cancelledOrders} cancelled · ${report.kpis.returnedOrders} returned`}
        />
        <AdminStatCard
          label="Stock Health Snapshot"
          value={`${report.lowStockCount} low / ${report.outOfStockCount} out`}
          note={`Store display timezone: ${report.range.timezone}`}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <AdminPanel title="Fulfilment Status Breakdown">
          {report.statusBreakdown.length === 0 ? (
            <p className="text-sm text-[#525951]">No orders in selected period.</p>
          ) : (
            <ul className="divide-y divide-[#EFE8D8] text-sm">
              {report.statusBreakdown.map((row) => (
                <li
                  key={row.fulfilmentStatus}
                  className="flex items-center justify-between py-2.5"
                >
                  <span className="font-mono text-xs font-semibold text-[#12372A]">
                    {row.fulfilmentStatus}
                  </span>
                  <span className="text-xs text-[#525951]">
                    {row.orderCount} order(s) ·{" "}
                    <strong className="text-[#202820] tabular-nums">
                      {formatInrFromPaise(row.grossPaise)}
                    </strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AdminPanel>

        <AdminPanel title="Payment Method & Status Breakdown">
          {report.paymentBreakdown.length === 0 ? (
            <p className="text-sm text-[#525951]">No payment records in selected period.</p>
          ) : (
            <ul className="divide-y divide-[#EFE8D8] text-sm">
              {report.paymentBreakdown.map((row) => (
                <li
                  key={`${row.paymentMethod}-${row.paymentStatus}`}
                  className="flex items-center justify-between py-2.5"
                >
                  <span className="font-mono text-xs font-semibold text-[#12372A]">
                    {row.paymentMethod} · {row.paymentStatus}
                  </span>
                  <span className="text-xs text-[#525951]">
                    {row.orderCount} order(s) ·{" "}
                    <strong className="text-[#202820] tabular-nums">
                      {formatInrFromPaise(row.grossPaise)}
                    </strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AdminPanel>
      </div>

      <ResponsiveTable
        caption="Top-selling products in selected period (excluding cancelled/returned orders)"
        columns={topColumns}
        rows={report.topProducts}
        rowKey={(r) => r.productId}
        emptyMessage="No confirmed product sales recorded in this date range."
      />
    </div>
  );
}
