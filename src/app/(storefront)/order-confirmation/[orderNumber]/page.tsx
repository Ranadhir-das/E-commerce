import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  FileText,
  Package,
  Truck,
} from "lucide-react";
import { OrderPaymentRetryBox } from "@/components/checkout/order-payment-retry-box";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PageContainer } from "@/components/ui/container";
import { getServerEnv } from "@/config/env";
import { formatInrFromPaise } from "@/lib/money";
import { defaultSessionService } from "@/server/auth/session-service";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { DomainError } from "@/server/services/domain-errors";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";
import {
  formatFulfilmentLabel,
  formatPaymentStatusLabel,
} from "@/server/services/order-state";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order Confirmation — SASA Ayurveda",
};

export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  if (!isDatabaseConfigured()) {
    redirect(`/login?next=${encodeURIComponent(`/order-confirmation/${orderNumber}`)}`);
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
  const session = await defaultSessionService.validateSessionToken(token);
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(`/order-confirmation/${orderNumber}`)}`);
  }

  let order;
  try {
    order = await defaultOrderFulfilmentService.getCustomerOrderByNumber(
      session.user.id,
      orderNumber,
    );
  } catch (err) {
    if (err instanceof DomainError && (err.statusCode === 404 || err.statusCode === 403)) {
      notFound();
    }
    throw err;
  }

  const isConfirmed =
    order.paymentMethod === "COD"
      ? order.fulfilmentStatus !== "CANCELLED"
      : order.paymentStatus === "CAPTURED" ||
        order.paymentStatus === "PARTIALLY_REFUNDED";

  return (
    <div className="bg-[#FAF7EF] py-10 sm:py-14">
      <PageContainer>
        <div
          className="mx-auto max-w-3xl rounded-[14px] border border-[#E4DCC8] bg-white p-6 sm:p-8 shadow-sm space-y-6"
          data-testid="order-confirmation-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFE8D8] pb-5">
            <div className="flex items-start gap-3">
              {isConfirmed ? (
                <CheckCircle2
                  className="mt-1 h-8 w-8 shrink-0 text-[#1A5C38]"
                  aria-hidden="true"
                />
              ) : (
                <Clock
                  className="mt-1 h-8 w-8 shrink-0 text-[#8A6A28]"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#426B45]">
                  {isConfirmed ? "Order Confirmed" : "Payment Pending"}
                </p>
                <h1 className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#12372A]">
                  {isConfirmed
                    ? `Thank you, ${order.customerName}!`
                    : `Order ${order.orderNumber} Saved`}
                </h1>
                <p className="mt-1 text-sm text-[#4F584F]">
                  Order Reference:{" "}
                  <strong className="font-mono text-[#202820]">
                    {order.orderNumber}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge tone={isConfirmed ? "herbal" : "warning"}>
                {formatFulfilmentLabel(order.fulfilmentStatus)}
              </Badge>
              <Badge tone={order.paymentStatus === "CAPTURED" ? "herbal" : "gold"}>
                {formatPaymentStatusLabel(order.paymentStatus)}
              </Badge>
            </div>
          </div>

          {order.canRetryPayment && (
            <OrderPaymentRetryBox
              orderId={order.id}
              orderNumber={order.orderNumber}
              totalPaise={order.totalPaise}
            />
          )}

          {/* Items */}
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[#12372A]">
              <Package className="h-4 w-4 text-[#426B45]" aria-hidden="true" />
              Items Ordered
            </h2>
            <ul className="mt-3 divide-y divide-[#EFE8D8] rounded-[10px] border border-[#E4DCC8] px-4">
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
                      {item.packLabelSnapshot} · SKU {item.skuSnapshot} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-semibold text-[#12372A] tabular-nums">
                    {formatInrFromPaise(item.lineTotalPaise)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Delivery & Totals */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="rounded-[10px] border border-[#E4DCC8] bg-[#FAF7EF] p-4 text-sm">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#426B45]">
                <Truck className="h-4 w-4" aria-hidden="true" />
                Delivery Address
              </p>
              <p className="mt-2 font-semibold text-[#202820]">
                {order.shippingAddress.recipientName}
              </p>
              <p className="text-[#4F584F]">
                {order.shippingAddress.line1}
                {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ""}
              </p>
              <p className="text-[#4F584F]">
                {order.shippingAddress.city}, {order.shippingAddress.state} —{" "}
                {order.shippingAddress.postalCode}
              </p>
              <p className="mt-1 text-xs text-[#525951]">
                Phone: {order.shippingAddress.phone}
              </p>
            </div>

            <div className="rounded-[10px] border border-[#E4DCC8] bg-[#FAF7EF] p-4 text-sm space-y-1.5">
              <div className="flex justify-between text-[#4F584F]">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatInrFromPaise(order.subtotalPaise)}
                </span>
              </div>
              {order.discountPaise > 0 && (
                <div className="flex justify-between text-[#1A5C38]">
                  <span>Discount</span>
                  <span className="tabular-nums">
                    −{formatInrFromPaise(order.discountPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#4F584F]">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {order.shippingPaise === 0
                    ? "Free"
                    : formatInrFromPaise(order.shippingPaise)}
                </span>
              </div>
              {order.codFeePaise > 0 && (
                <div className="flex justify-between text-[#4F584F]">
                  <span>COD Fee</span>
                  <span className="tabular-nums">
                    {formatInrFromPaise(order.codFeePaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#DFD5BC] pt-2 text-base font-bold text-[#12372A]">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatInrFromPaise(order.totalPaise)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <ButtonLink
              href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
              variant="primary"
              size="md"
            >
              Track &amp; Manage Order
            </ButtonLink>
            {order.invoice && (
              <ButtonLink
                href={`/api/v1/me/orders/${encodeURIComponent(order.orderNumber)}/invoice?format=pdf`}
                variant="secondary"
                size="md"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                Download Invoice PDF
              </ButtonLink>
            )}
            <ButtonLink href="/shop" variant="ghost" size="md">
              Continue Shopping
            </ButtonLink>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}
