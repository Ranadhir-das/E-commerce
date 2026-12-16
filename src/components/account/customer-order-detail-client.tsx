"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ExternalLink,
  FileText,
  Printer,
  RotateCcw,
  Star,
  Truck,
  XCircle,
} from "lucide-react";
import { OrderPaymentRetryBox } from "@/components/checkout/order-payment-retry-box";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { formatInrFromPaise } from "@/lib/money";
import {
  FULFILMENT_STAGE_ORDER,
  formatFulfilmentLabel,
  formatPaymentStatusLabel,
} from "@/server/services/order-state";
import type { OrderDetailDTO } from "@/types/commerce";

interface CustomerOrderDetailClientProps {
  order: OrderDetailDTO;
}

export function CustomerOrderDetailClient({
  order,
}: CustomerOrderDetailClientProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Cancellation state
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);

  // Return request state
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [returnBusy, setReturnBusy] = useState(false);

  // Verified review state
  const [reviewProductId, setReviewProductId] = useState<string>(
    order.eligibleReviewProductIds[0] ?? "",
  );
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewBody, setReviewBody] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  const stageIndex = FULFILMENT_STAGE_ORDER.indexOf(order.fulfilmentStatus);

  async function handleCancelOrder(e: React.FormEvent) {
    e.preventDefault();
    setCancelBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error?.message ?? "Could not cancel this order.",
        });
        return;
      }
      setShowCancelForm(false);
      setCancelReason("");
      setFeedback({ type: "success", text: "Your order has been cancelled." });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error while cancelling order." });
    } finally {
      setCancelBusy(false);
    }
  }

  async function handleSubmitReturn(e: React.FormEvent) {
    e.preventDefault();
    setReturnBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/orders/${encodeURIComponent(order.id)}/requests`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ requestType: "RETURN", reason: returnReason }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error?.message ?? "Could not submit return request.",
        });
        return;
      }
      setShowReturnForm(false);
      setReturnReason("");
      setFeedback({
        type: "success",
        text: "Your return request has been logged for review by our team.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while submitting return request.",
      });
    } finally {
      setReturnBusy(false);
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewProductId) return;
    setReviewBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/products/${encodeURIComponent(reviewProductId)}/reviews`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: order.id,
            rating: reviewRating,
            title: reviewTitle || null,
            body: reviewBody,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error?.message ?? "Could not submit product review.",
        });
        return;
      }
      setReviewTitle("");
      setReviewBody("");
      setFeedback({
        type: "success",
        text:
          json.data?.message ??
          "Thank you! Your verified review has been submitted for moderation.",
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error while submitting review." });
    } finally {
      setReviewBusy(false);
    }
  }

  const eligibleProducts = order.items.filter((item) =>
    order.eligibleReviewProductIds.includes(item.productId),
  );
  const uniqueEligibleProducts = Array.from(
    new Map(eligibleProducts.map((i) => [i.productId, i])).values(),
  );

  return (
    <div className="space-y-6" data-testid="customer-order-detail">
      {/* Header & Badges */}
      <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#426B45]">
              Order Reference
            </p>
            <h1 className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#12372A]">
              {order.orderNumber}
            </h1>
            <p className="mt-1 text-xs text-[#4F584F]">
              Placed{" "}
              {new Date(order.placedAt).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Kolkata",
              })}{" "}
              · {order.paymentMethod}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={
                order.fulfilmentStatus === "DELIVERED"
                  ? "herbal"
                  : order.fulfilmentStatus === "CANCELLED"
                    ? "danger"
                    : "neutral"
              }
            >
              {formatFulfilmentLabel(order.fulfilmentStatus)}
            </Badge>
            <Badge
              tone={
                order.paymentStatus === "CAPTURED"
                  ? "herbal"
                  : order.paymentStatus === "FAILED"
                    ? "danger"
                    : "gold"
              }
            >
              {formatPaymentStatusLabel(order.paymentStatus)}
            </Badge>
          </div>
        </div>

        {/* Invoice Downloads */}
        {order.invoice && (
          <div className="flex flex-wrap items-center gap-3 border-t border-[#EFE8D8] pt-4">
            <ButtonLink
              href={`/api/v1/me/orders/${encodeURIComponent(order.orderNumber)}/invoice?format=pdf`}
              variant="primary"
              size="sm"
              data-testid="download-invoice-pdf"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Download Invoice PDF ({order.invoice.invoiceNumber})
            </ButtonLink>
            <ButtonLink
              href={`/api/v1/me/orders/${encodeURIComponent(order.orderNumber)}/invoice?format=html`}
              external
              variant="secondary"
              size="sm"
              data-testid="view-invoice-html"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Printable HTML Invoice
            </ButtonLink>
          </div>
        )}
      </div>

      {feedback && (
        <Alert variant={feedback.type === "error" ? "error" : "success"}>
          {feedback.text}
        </Alert>
      )}

      {order.canRetryPayment && (
        <OrderPaymentRetryBox
          orderId={order.id}
          orderNumber={order.orderNumber}
          totalPaise={order.totalPaise}
        />
      )}

      {/* 6-Stage Order Fulfilment Tracker */}
      <section className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 space-y-5">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-[#12372A]">
          <Truck className="h-5 w-5 text-[#426B45]" aria-hidden="true" />
          Order Tracking
        </h2>

        {order.fulfilmentStatus === "CANCELLED" ||
        order.fulfilmentStatus === "RETURNED" ? (
          <Alert
            variant={order.fulfilmentStatus === "CANCELLED" ? "warning" : "info"}
            title={
              order.fulfilmentStatus === "CANCELLED"
                ? "Order Cancelled"
                : "Order Returned"
            }
          >
            {order.cancellationReason ||
              "This order has completed its cancellation or return workflow."}
          </Alert>
        ) : (
          <ol
            className="grid grid-cols-2 gap-3 sm:grid-cols-6"
            aria-label="Order fulfilment progress"
          >
            {FULFILMENT_STAGE_ORDER.map((stage, idx) => {
              const reached = stageIndex >= idx;
              return (
                <li
                  key={stage}
                  className={`rounded-[8px] border p-3 text-center ${
                    reached
                      ? "border-[#12372A] bg-[#FAF7EF]"
                      : "border-[#EFE8D8] bg-white opacity-60"
                  }`}
                >
                  <div
                    className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      reached
                        ? "bg-[#12372A] text-[#FAF7EF]"
                        : "bg-[#EFE8D8] text-[#525951]"
                    }`}
                  >
                    {reached ? <Check className="h-4 w-4" /> : idx + 1}
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#202820]">
                    {formatFulfilmentLabel(stage)}
                  </p>
                </li>
              );
            })}
          </ol>
        )}

        {(order.courierName || order.trackingNumber || order.trackingUrl) && (
          <div className="rounded-[10px] border border-[#DFD5BC] bg-[#FAF7EF] p-4 text-sm space-y-1">
            <p className="font-semibold text-[#12372A]">Shipment Details</p>
            {order.courierName && (
              <p className="text-[#4F584F]">Courier: {order.courierName}</p>
            )}
            {order.trackingNumber && (
              <p className="font-mono text-xs text-[#202820]">
                Tracking No: {order.trackingNumber}
              </p>
            )}
            {order.trackingUrl && (
              <p className="pt-1">
                <a
                  href={order.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#12372A] underline"
                >
                  Track Shipment on Courier Website
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </p>
            )}
          </div>
        )}
      </section>

      {/* Items & Totals */}
      <section className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 space-y-4">
        <h2 className="font-serif text-xl font-semibold text-[#12372A]">
          Items &amp; Summary
        </h2>
        <ul className="divide-y divide-[#EFE8D8]">
          {order.items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-4 py-3 text-sm"
            >
              <div>
                <p className="font-semibold text-[#202820]">
                  {item.productTitleSnapshot}
                </p>
                <p className="text-xs text-[#4F584F]">
                  {item.packLabelSnapshot} · SKU {item.skuSnapshot} × {item.quantity}{" "}
                  @ {formatInrFromPaise(item.unitPricePaiseSnapshot)}
                </p>
              </div>
              <span className="font-semibold text-[#12372A] tabular-nums">
                {formatInrFromPaise(item.lineTotalPaise)}
              </span>
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-1 gap-5 border-t border-[#EFE8D8] pt-4 sm:grid-cols-2">
          <div className="text-sm text-[#4F584F]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#426B45]">
              Shipping Address
            </p>
            <p className="mt-1 font-semibold text-[#202820]">
              {order.shippingAddress.recipientName}
            </p>
            <p>
              {order.shippingAddress.line1}
              {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ""}
            </p>
            <p>
              {order.shippingAddress.city}, {order.shippingAddress.state} —{" "}
              {order.shippingAddress.postalCode}
            </p>
            <p className="text-xs">Phone: {order.shippingAddress.phone}</p>
          </div>

          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between text-[#4F584F]">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatInrFromPaise(order.subtotalPaise)}</dd>
            </div>
            {order.discountPaise > 0 && (
              <div className="flex justify-between text-[#1A5C38]">
                <dt>
                  Discount{order.couponCodeSnapshot ? ` (${order.couponCodeSnapshot})` : ""}
                </dt>
                <dd className="tabular-nums">−{formatInrFromPaise(order.discountPaise)}</dd>
              </div>
            )}
            <div className="flex justify-between text-[#4F584F]">
              <dt>Shipping</dt>
              <dd className="tabular-nums">
                {order.shippingPaise === 0 ? "Free" : formatInrFromPaise(order.shippingPaise)}
              </dd>
            </div>
            {order.codFeePaise > 0 && (
              <div className="flex justify-between text-[#4F584F]">
                <dt>COD Fee</dt>
                <dd className="tabular-nums">{formatInrFromPaise(order.codFeePaise)}</dd>
              </div>
            )}
            <div className="flex justify-between text-xs text-[#525951]">
              <dt>Tax ({order.taxMode})</dt>
              <dd className="tabular-nums">{formatInrFromPaise(order.taxPaise)}</dd>
            </div>
            <div className="flex justify-between border-t border-[#E4DCC8] pt-2 text-base font-bold text-[#12372A]">
              <dt>Grand Total</dt>
              <dd className="tabular-nums">{formatInrFromPaise(order.totalPaise)}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Customer Actions: Cancel / Request Return */}
      {(order.canCustomerCancel || order.canCustomerRequestReturn) && (
        <section className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[#12372A]">
            Order Actions
          </h2>

          <div className="flex flex-wrap gap-3">
            {order.canCustomerCancel && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowCancelForm((v) => !v)}
                data-testid="toggle-cancel-order-btn"
              >
                <XCircle className="h-4 w-4 text-[#8F1919]" aria-hidden="true" />
                Cancel Order
              </Button>
            )}
            {order.canCustomerRequestReturn && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowReturnForm((v) => !v)}
                data-testid="toggle-return-request-btn"
              >
                <RotateCcw className="h-4 w-4 text-[#73571E]" aria-hidden="true" />
                Request Return
              </Button>
            )}
          </div>

          {showCancelForm && (
            <form onSubmit={handleCancelOrder} className="space-y-3 pt-2">
              <label
                htmlFor="customer-cancel-reason"
                className="block text-xs font-semibold text-[#202820]"
              >
                Reason for Cancellation *
              </label>
              <textarea
                id="customer-cancel-reason"
                required
                minLength={5}
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Tell us why you would like to cancel this order"
                className="w-full rounded-[6px] border border-[#6F776E] bg-white p-3 text-sm"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={cancelBusy}
                data-testid="confirm-cancel-order-btn"
              >
                Confirm Cancellation
              </Button>
            </form>
          )}

          {showReturnForm && (
            <form onSubmit={handleSubmitReturn} className="space-y-3 pt-2">
              <label
                htmlFor="customer-return-reason"
                className="block text-xs font-semibold text-[#202820]"
              >
                Reason for Return Request *
              </label>
              <textarea
                id="customer-return-reason"
                required
                minLength={10}
                rows={3}
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Describe the issue with the delivered items"
                className="w-full rounded-[6px] border border-[#6F776E] bg-white p-3 text-sm"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={returnBusy}
                data-testid="confirm-return-request-btn"
              >
                Submit Return Request
              </Button>
            </form>
          )}
        </section>
      )}

      {/* Verified-Purchase Review Submission (Delivered Orders Only) */}
      {uniqueEligibleProducts.length > 0 && (
        <section
          className="rounded-[12px] border border-[#C6A15B]/60 bg-white p-6 space-y-4"
          data-testid="verified-review-section"
        >
          <div>
            <Badge tone="gold">Verified Purchase</Badge>
            <h2 className="mt-2 font-serif text-xl font-semibold text-[#12372A]">
              Share Your Product Review
            </h2>
            <p className="text-xs text-[#4F584F]">
              Reviews appear on the product page after moderation approval.
            </p>
          </div>

          <form onSubmit={handleSubmitReview} className="space-y-4">
            <div>
              <label
                htmlFor="review-product-select"
                className="block text-xs font-semibold text-[#202820]"
              >
                Product
              </label>
              <select
                id="review-product-select"
                value={reviewProductId}
                onChange={(e) => setReviewProductId(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
              >
                {uniqueEligibleProducts.map((item) => (
                  <option key={item.productId} value={item.productId}>
                    {item.productTitleSnapshot} ({item.packLabelSnapshot})
                  </option>
                ))}
              </select>
            </div>

            <fieldset>
              <legend className="text-xs font-semibold text-[#202820]">
                Rating *
              </legend>
              <div className="mt-1.5 flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    aria-label={`Rate ${star} out of 5 stars`}
                    aria-pressed={reviewRating === star}
                    data-testid={`review-star-${star}`}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-[6px] border cursor-pointer ${
                      star <= reviewRating
                        ? "border-[#C6A15B] bg-[#FAF7EF] text-[#8A6A28]"
                        : "border-[#E4DCC8] text-[#9A9F99]"
                    }`}
                  >
                    <Star
                      className="h-5 w-5"
                      fill={star <= reviewRating ? "currentColor" : "none"}
                    />
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="review-title"
                className="block text-xs font-semibold text-[#202820]"
              >
                Review Headline (Optional)
              </label>
              <input
                id="review-title"
                type="text"
                maxLength={160}
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Brief summary of your experience"
                className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="review-body"
                className="block text-xs font-semibold text-[#202820]"
              >
                Your Review *
              </label>
              <textarea
                id="review-body"
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={reviewBody}
                onChange={(e) => setReviewBody(e.target.value)}
                placeholder="Share what you liked about the packaging, quality, or routine..."
                className="mt-1 w-full rounded-[6px] border border-[#6F776E] bg-white p-3 text-sm"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={reviewBusy}
              data-testid="submit-verified-review-btn"
            >
              Submit Verified Review
            </Button>
          </form>
        </section>
      )}

      {/* Activity Timeline */}
      {order.statusHistory.length > 0 && (
        <section className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 space-y-3">
          <h2 className="font-serif text-lg font-semibold text-[#12372A]">
            Status History
          </h2>
          <ol className="space-y-2.5 text-sm">
            {order.statusHistory.map((h) => (
              <li
                key={h.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFE8D8] pb-2 last:border-b-0"
              >
                <div>
                  <span className="font-semibold text-[#202820]">{h.toStatus}</span>
                  {h.note && (
                    <span className="ml-2 text-xs text-[#4F584F]">{h.note}</span>
                  )}
                </div>
                <span className="text-xs text-[#525951]">
                  {new Date(h.createdAt).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Kolkata",
                  })}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
