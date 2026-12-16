"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Printer,
  RotateCcw,
  Truck,
  Wallet,
  XCircle,
} from "lucide-react";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/money";
import {
  FULFILMENT_ALLOWED_NEXT,
  canAdminCancelOrder,
} from "@/server/services/order-state";
import type { OrderDetailDTO } from "@/types/commerce";

interface OrderDetailManagerProps {
  initialOrder: OrderDetailDTO;
}

export function OrderDetailManager({ initialOrder }: OrderDetailManagerProps) {
  const router = useRouter();
  const [order, setOrder] = useState(initialOrder);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const allowedForward = FULFILMENT_ALLOWED_NEXT[order.fulfilmentStatus].filter(
    (s) => s !== "CANCELLED" && s !== "RETURNED",
  );

  // Fulfilment form state
  const [targetStatus, setTargetStatus] = useState<string>(
    allowedForward[0] ?? "",
  );
  const [courierName, setCourierName] = useState(order.courierName ?? "");
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? "");
  const [trackingUrl, setTrackingUrl] = useState(order.trackingUrl ?? "");
  const [shipmentNotes] = useState(order.shipmentNotes ?? "");
  const [statusNote, setStatusNote] = useState("");

  // COD collection state
  const [codNote, setCodNote] = useState("");

  // Cancel state
  const [cancelReason, setCancelReason] = useState("");

  // Refund state
  const refundablePayments = order.payments.filter(
    (p) => p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED",
  );
  const [refundPaymentId, setRefundPaymentId] = useState(
    refundablePayments[0]?.id ?? "",
  );
  const [refundRupees, setRefundRupees] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundStatus, setRefundStatus] = useState<"COMPLETED" | "REQUESTED" | "PROCESSING">(
    "COMPLETED",
  );
  const [providerRefundId, setProviderRefundId] = useState("");

  async function reloadOrder() {
    const res = await adminFetch<{ order: OrderDetailDTO }>(
      `/api/v1/admin/orders/${encodeURIComponent(order.id)}`,
    );
    setOrder(res.order);
    const nextForward = FULFILMENT_ALLOWED_NEXT[res.order.fulfilmentStatus].filter(
      (s) => s !== "CANCELLED" && s !== "RETURNED",
    );
    setTargetStatus(nextForward[0] ?? "");
    router.refresh();
  }

  async function handleAdvanceFulfilment(e: React.FormEvent) {
    e.preventDefault();
    if (!targetStatus) return;
    setBusy(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/orders/${encodeURIComponent(order.id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          fulfilmentStatus: targetStatus,
          courierName: courierName.trim() || null,
          trackingNumber: trackingNumber.trim() || null,
          trackingUrl: trackingUrl.trim() || null,
          shipmentNotes: shipmentNotes.trim() || null,
          note: statusNote.trim() || null,
        }),
      });
      setStatusNote("");
      await reloadOrder();
      setFeedback({
        type: "success",
        text: `Order transitioned to ${targetStatus}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof AdminApiError
            ? err.message
            : "Could not update fulfilment status.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCodPayment(paymentStatus: "CAPTURED" | "COD_FAILED") {
    setBusy(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/orders/${encodeURIComponent(order.id)}/payment`, {
        method: "PATCH",
        body: JSON.stringify({
          paymentStatus,
          note: codNote.trim() || null,
        }),
      });
      setCodNote("");
      await reloadOrder();
      setFeedback({
        type: "success",
        text: `COD payment status updated to ${paymentStatus}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof AdminApiError
            ? err.message
            : "Failed to record COD payment status.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminCancel(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: cancelReason }),
      });
      setCancelReason("");
      await reloadOrder();
      setFeedback({ type: "success", text: "Order cancelled and unshipped stock released." });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Could not cancel order.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordRefund(e: React.FormEvent) {
    e.preventDefault();
    const paise = Math.round(Number.parseFloat(refundRupees || "0") * 100);
    if (!refundPaymentId || paise <= 0) {
      setFeedback({ type: "error", text: "Enter a valid positive refund amount." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const idempotencyKey = `ref_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      await adminFetch(`/api/v1/admin/orders/${encodeURIComponent(order.id)}/refund`, {
        method: "POST",
        body: JSON.stringify({
          paymentId: refundPaymentId,
          amountPaise: paise,
          reason: refundReason,
          status: refundStatus,
          providerRefundId: providerRefundId.trim() || null,
          idempotencyKey,
        }),
      });
      setRefundRupees("");
      setRefundReason("");
      setProviderRefundId("");
      await reloadOrder();
      setFeedback({ type: "success", text: "Refund recorded in payment ledger." });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to record refund.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewRequest(
    requestId: string,
    status: "APPROVED" | "REJECTED",
    restockApproved: boolean,
  ) {
    setBusy(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/requests/${encodeURIComponent(requestId)}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          adminDecisionNote:
            status === "APPROVED"
              ? restockApproved
                ? "Approved by admin with verified inventory restock."
                : "Approved by admin without inventory restock."
              : "Rejected by admin after order inspection.",
          restockApproved,
        }),
      });
      await reloadOrder();
      setFeedback({ type: "success", text: `Customer request marked ${status}.` });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to update request.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6" data-testid="admin-order-detail">
      {feedback && <Alert variant={feedback.type}>{feedback.text}</Alert>}

      {order.reconciliationStatus !== "NORMAL" && (
        <Alert variant="error" title={`Reconciliation Hold: ${order.reconciliationStatus}`}>
          This order was flagged because payment capture arrived after stock
          reservation expiry and stock was unavailable. Fulfilment is locked
          until inventory is restocked or a refund is issued.
        </Alert>
      )}

      {/* Top Meta & Invoice Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-[#E4DCC8] bg-white p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-lg font-bold text-[#12372A]">
              {order.orderNumber}
            </span>
            <Badge tone="forest">{order.fulfilmentStatus}</Badge>
            <Badge tone={order.paymentStatus === "CAPTURED" ? "herbal" : "gold"}>
              {order.paymentMethod} · {order.paymentStatus}
            </Badge>
          </div>
          <p className="text-xs text-[#525951]">
            Customer: <strong>{order.customerName}</strong> ({order.customerEmail}
            {order.customerPhone ? ` · ${order.customerPhone}` : ""}) · Placed{" "}
            {formatAdminDateTime(order.placedAt)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {order.invoice && (
            <>
              <ButtonLink
                href={`/api/v1/admin/orders/${encodeURIComponent(order.id)}/invoice?format=pdf`}
                variant="primary"
                size="sm"
                data-testid="admin-download-invoice-pdf"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                Invoice PDF ({order.invoice.invoiceNumber})
              </ButtonLink>
              <ButtonLink
                href={`/api/v1/admin/orders/${encodeURIComponent(order.id)}/invoice?format=html`}
                external
                variant="secondary"
                size="sm"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                HTML View
              </ButtonLink>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left 7 cols: Immutable Snapshots, Payments, Requests, Timeline */}
        <div className="space-y-6 xl:col-span-7">
          <AdminPanel title="Immutable Order Items & Pricing Snapshot">
            <ul className="divide-y divide-[#EFE8D8]">
              {order.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#202820]">
                      {item.productTitleSnapshot}
                    </p>
                    <p className="text-xs text-[#525951]">
                      {item.packLabelSnapshot} · SKU {item.skuSnapshot} · HSN{" "}
                      {item.hsnCodeSnapshot || "N/A"} · Qty {item.quantity} ×{" "}
                      {formatInrFromPaise(item.unitPricePaiseSnapshot)}
                    </p>
                    <p className="text-[11px] text-[#525951]">
                      Taxable: {formatInrFromPaise(item.taxablePaise)} · Tax:{" "}
                      {formatInrFromPaise(item.taxPaise)} (
                      {(item.gstRateBpsSnapshot / 100).toFixed(2)}%)
                    </p>
                  </div>
                  <span className="font-bold text-[#12372A] tabular-nums">
                    {formatInrFromPaise(item.lineTotalPaise)}
                  </span>
                </li>
              ))}
            </ul>

            <dl className="mt-4 space-y-1.5 border-t border-[#EFE8D8] pt-3 text-sm">
              <div className="flex justify-between text-[#525951]">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatInrFromPaise(order.subtotalPaise)}</dd>
              </div>
              {order.discountPaise > 0 && (
                <div className="flex justify-between text-[#1A5C38]">
                  <dt>Coupon Discount ({order.couponCodeSnapshot})</dt>
                  <dd className="tabular-nums">−{formatInrFromPaise(order.discountPaise)}</dd>
                </div>
              )}
              <div className="flex justify-between text-[#525951]">
                <dt>Shipping</dt>
                <dd className="tabular-nums">{formatInrFromPaise(order.shippingPaise)}</dd>
              </div>
              {order.codFeePaise > 0 && (
                <div className="flex justify-between text-[#525951]">
                  <dt>COD Fee</dt>
                  <dd className="tabular-nums">{formatInrFromPaise(order.codFeePaise)}</dd>
                </div>
              )}
              <div className="flex justify-between text-xs text-[#525951]">
                <dt>
                  GST ({order.taxMode}) · CGST {formatInrFromPaise(order.cgstPaise)} / SGST{" "}
                  {formatInrFromPaise(order.sgstPaise)} / IGST {formatInrFromPaise(order.igstPaise)}
                </dt>
                <dd className="tabular-nums">{formatInrFromPaise(order.taxPaise)}</dd>
              </div>
              <div className="flex justify-between border-t border-[#E4DCC8] pt-2 text-base font-bold text-[#12372A]">
                <dt>Order Total</dt>
                <dd className="tabular-nums">{formatInrFromPaise(order.totalPaise)}</dd>
              </div>
            </dl>
          </AdminPanel>

          <AdminPanel title="Shipping & Billing Snapshots">
            <div className="grid gap-4 sm:grid-cols-2 text-sm">
              <div className="rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF] p-3.5">
                <p className="text-xs font-bold uppercase text-[#426B45]">Ship To</p>
                <p className="mt-1 font-semibold">{order.shippingAddress.recipientName}</p>
                <p className="text-xs text-[#4F584F]">
                  {order.shippingAddress.line1}
                  {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ""}
                </p>
                <p className="text-xs text-[#4F584F]">
                  {order.shippingAddress.city}, {order.shippingAddress.state} —{" "}
                  {order.shippingAddress.postalCode}
                </p>
                <p className="text-xs text-[#525951]">Ph: {order.shippingAddress.phone}</p>
              </div>

              <div className="rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF] p-3.5">
                <p className="text-xs font-bold uppercase text-[#426B45]">Bill To</p>
                <p className="mt-1 font-semibold">{order.billingAddress.recipientName}</p>
                <p className="text-xs text-[#4F584F]">
                  {order.billingAddress.line1}
                  {order.billingAddress.line2 ? `, ${order.billingAddress.line2}` : ""}
                </p>
                <p className="text-xs text-[#4F584F]">
                  {order.billingAddress.city}, {order.billingAddress.state} —{" "}
                  {order.billingAddress.postalCode}
                </p>
                <p className="text-xs text-[#525951]">Ph: {order.billingAddress.phone}</p>
              </div>
            </div>
          </AdminPanel>

          {/* Customer Requests (Cancellation / Return) */}
          {order.requests.length > 0 && (
            <AdminPanel title="Customer Cancellation & Return Requests">
              <ul className="space-y-3">
                {order.requests.map((req) => (
                  <li
                    key={req.id}
                    className="rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF] p-4 space-y-2 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="gold">{req.requestType}</Badge>
                      <Badge tone={req.status === "APPROVED" ? "herbal" : "neutral"}>
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-[#202820]">{req.reason}</p>
                    {req.adminDecisionNote && (
                      <p className="text-xs text-[#525951]">
                        Decision: {req.adminDecisionNote}
                      </p>
                    )}
                    {(req.status === "PENDING" || req.status === "UNDER_REVIEW") && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={busy}
                          onClick={() => handleReviewRequest(req.id, "APPROVED", false)}
                        >
                          Approve (No Restock)
                        </Button>
                        {req.requestType === "RETURN" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => handleReviewRequest(req.id, "APPROVED", true)}
                          >
                            Approve &amp; Verified Restock
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy}
                          onClick={() => handleReviewRequest(req.id, "REJECTED", false)}
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </AdminPanel>
          )}

          {/* Payments & Refunds Ledger */}
          <AdminPanel title="Payment Attempts & Refunds Ledger">
            <div className="space-y-4 text-xs">
              <div>
                <p className="mb-2 font-semibold uppercase tracking-wider text-[#426B45]">
                  Payment Attempts ({order.payments.length})
                </p>
                {order.payments.length === 0 ? (
                  <p className="text-[#525951]">No payment attempts recorded yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {order.payments.map((p) => (
                      <li
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#E4DCC8] p-3"
                      >
                        <div>
                          <span className="font-semibold text-[#202820]">
                            Attempt #{p.attemptNumber} ({p.provider})
                          </span>
                          {p.providerOrderId && (
                            <p className="font-mono text-[11px] text-[#525951]">
                              Order: {p.providerOrderId}
                            </p>
                          )}
                          {p.providerPaymentId && (
                            <p className="font-mono text-[11px] text-[#525951]">
                              Payment: {p.providerPaymentId}
                            </p>
                          )}
                          {p.failureReason && (
                            <p className="text-[#8F1919]">{p.failureReason}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <Badge tone={p.status === "CAPTURED" ? "herbal" : "gold"}>
                            {p.status}
                          </Badge>
                          <p className="mt-1 font-bold text-[#12372A]">
                            {formatInrFromPaise(p.amountPaise)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {order.refunds.length > 0 && (
                <div className="border-t border-[#EFE8D8] pt-3">
                  <p className="mb-2 font-semibold uppercase tracking-wider text-[#426B45]">
                    Recorded Refunds ({order.refunds.length})
                  </p>
                  <ul className="space-y-2">
                    {order.refunds.map((r) => (
                      <li
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-3"
                      >
                        <div>
                          <p className="font-semibold text-[#202820]">
                            {formatInrFromPaise(r.amountPaise)} — {r.reason}
                          </p>
                          <p className="text-[11px] text-[#525951]">
                            {r.providerRefundId ? `Ref: ${r.providerRefundId} · ` : ""}
                            {formatAdminDateTime(r.requestedAt)}
                          </p>
                        </div>
                        <Badge tone={r.status === "COMPLETED" ? "warning" : "neutral"}>
                          {r.status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </AdminPanel>

          {/* Status History */}
          <AdminPanel title="Chronological Status Audit Trail">
            <ol className="space-y-2 text-xs">
              {order.statusHistory.map((h) => (
                <li
                  key={h.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFE8D8] pb-2 last:border-b-0"
                >
                  <div>
                    <span className="font-mono font-bold text-[#12372A]">
                      {h.fromStatus ? `${h.fromStatus} → ` : ""}
                      {h.toStatus}
                    </span>
                    <span className="ml-2 text-[#525951]">[{h.actorType}]</span>
                    {h.note && <p className="mt-0.5 text-[#202820]">{h.note}</p>}
                  </div>
                  <span className="text-[#525951]">
                    {formatAdminDateTime(h.createdAt)}
                  </span>
                </li>
              ))}
            </ol>
          </AdminPanel>
        </div>

        {/* Right 5 cols: Controlled Action Panels */}
        <div className="space-y-6 xl:col-span-5">
          {/* 1. Fulfilment Transition & Courier Tracking */}
          <AdminPanel title="Advance Fulfilment & Shipment Tracking">
            {allowedForward.length === 0 ? (
              <p className="text-sm text-[#525951]">
                No further forward fulfilment transitions are available from{" "}
                <strong>{order.fulfilmentStatus}</strong>.
              </p>
            ) : (
              <form
                onSubmit={handleAdvanceFulfilment}
                className="space-y-3"
                data-testid="admin-fulfilment-form"
              >
                <div>
                  <label
                    htmlFor="admin-next-status"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    Next Allowed Stage
                  </label>
                  <select
                    id="admin-next-status"
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                  >
                    {allowedForward.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="admin-courier"
                      className="block text-xs font-semibold text-[#202820]"
                    >
                      Courier Partner
                    </label>
                    <input
                      id="admin-courier"
                      type="text"
                      value={courierName}
                      onChange={(e) => setCourierName(e.target.value)}
                      placeholder="e.g. Delhivery / India Post"
                      className="mt-1 min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-tracking-no"
                      className="block text-xs font-semibold text-[#202820]"
                    >
                      Tracking Number
                    </label>
                    <input
                      id="admin-tracking-no"
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="AWB / Consignment #"
                      className="mt-1 min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-tracking-url"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    Courier Tracking URL (https:// only)
                  </label>
                  <input
                    id="admin-tracking-url"
                    type="url"
                    value={trackingUrl}
                    onChange={(e) => setTrackingUrl(e.target.value)}
                    placeholder="https://www.delhivery.com/track/package/..."
                    className="mt-1 min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-shipment-notes"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    Transition Note (Optional)
                  </label>
                  <input
                    id="admin-shipment-notes"
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Dispatch / delivery note"
                    className="mt-1 min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={busy}
                  data-testid="admin-advance-fulfilment-btn"
                  className="w-full"
                >
                  <Truck className="h-4 w-4" aria-hidden="true" />
                  Update Status to {targetStatus}
                </Button>
              </form>
            )}
          </AdminPanel>

          {/* 2. Independent COD Collection Recorder */}
          {order.paymentMethod === "COD" && (
            <AdminPanel title="Cash on Delivery Collection">
              <div className="space-y-3 text-sm">
                <p className="text-xs text-[#525951]">
                  Delivery status does not automatically mark COD as paid. Record
                  cash settlement independently below.
                </p>
                {order.codCollectedAt && (
                  <Alert variant="success">
                    COD collected on {formatAdminDateTime(order.codCollectedAt)}.
                  </Alert>
                )}
                <input
                  type="text"
                  value={codNote}
                  onChange={(e) => setCodNote(e.target.value)}
                  placeholder="Optional settlement reference / receipt note"
                  className="min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={busy || order.paymentStatus === "CAPTURED"}
                    onClick={() => handleCodPayment("CAPTURED")}
                    data-testid="admin-mark-cod-captured-btn"
                  >
                    <Wallet className="h-4 w-4" aria-hidden="true" />
                    Record COD Collected (CAPTURED)
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    disabled={busy || order.paymentStatus === "COD_FAILED"}
                    onClick={() => handleCodPayment("COD_FAILED")}
                  >
                    Mark COD Failed
                  </Button>
                </div>
              </div>
            </AdminPanel>
          )}

          {/* 3. Record Refund */}
          {refundablePayments.length > 0 && (
            <AdminPanel title="Record Manual Refund">
              <form onSubmit={handleRecordRefund} className="space-y-3">
                <p className="text-xs text-[#525951]">
                  Refunds never exceed captured amounts and do not auto-restock
                  shipped inventory.
                </p>
                <select
                  aria-label="Select captured payment"
                  value={refundPaymentId}
                  onChange={(e) => setRefundPaymentId(e.target.value)}
                  className="min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-xs"
                >
                  {refundablePayments.map((p) => (
                    <option key={p.id} value={p.id}>
                      Attempt #{p.attemptNumber} ({p.provider}) —{" "}
                      {formatInrFromPaise(p.amountPaise)}
                    </option>
                  ))}
                </select>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={refundRupees}
                    onChange={(e) => setRefundRupees(e.target.value)}
                    placeholder="Amount (INR)"
                    className="min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                  />
                  <select
                    aria-label="Refund status"
                    value={refundStatus}
                    onChange={(e) =>
                      setRefundStatus(
                        e.target.value as "COMPLETED" | "REQUESTED" | "PROCESSING",
                      )
                    }
                    className="min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-xs"
                  >
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="PROCESSING">PROCESSING</option>
                    <option value="REQUESTED">REQUESTED</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={providerRefundId}
                  onChange={(e) => setProviderRefundId(e.target.value)}
                  placeholder="Optional Razorpay / bank refund ref ID"
                  className="min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                />
                <input
                  type="text"
                  required
                  minLength={5}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Refund reason (required)"
                  className="min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  loading={busy}
                  data-testid="admin-record-refund-btn"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Record Refund
                </Button>
              </form>
            </AdminPanel>
          )}

          {/* 4. Pre-shipment Admin Cancellation */}
          {canAdminCancelOrder(order) && (
            <AdminPanel title="Cancel Pre-Shipment Order">
              <form onSubmit={handleAdminCancel} className="space-y-3">
                <input
                  type="text"
                  required
                  minLength={5}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Cancellation reason (required)"
                  className="min-h-10 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
                />
                <Button
                  type="submit"
                  variant="danger"
                  size="sm"
                  loading={busy}
                  data-testid="admin-cancel-order-btn"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Cancel Order &amp; Release Stock
                </Button>
              </form>
            </AdminPanel>
          )}
        </div>
      </div>
    </div>
  );
}
