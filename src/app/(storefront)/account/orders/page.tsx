import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FileText, Package, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { getServerEnv } from "@/config/env";
import { formatInrFromPaise } from "@/lib/money";
import { defaultSessionService } from "@/server/auth/session-service";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";
import {
  formatFulfilmentLabel,
  formatPaymentStatusLabel,
} from "@/server/services/order-state";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Orders — SASA Ayurveda",
};

export default async function CustomerOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  if (!isDatabaseConfigured()) {
    redirect("/login?next=/account/orders");
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
  const session = await defaultSessionService.validateSessionToken(token);
  if (!session) {
    redirect("/login?next=/account/orders");
  }

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const { items, pagination } =
    await defaultOrderFulfilmentService.listCustomerOrders(session.user.id, {
      page,
      limit: 10,
    });

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Account", href: "/account" },
          { label: "My Orders" },
        ]}
      />

      <div>
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#12372A]">
          My Orders
        </h2>
        <p className="mt-1 text-sm text-[#4F584F]">
          Track shipment status, download invoices, manage cancellations or
          returns, and share verified product reviews.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-10 text-center">
          <Package
            className="mx-auto h-10 w-10 text-[#8A6A28]"
            aria-hidden="true"
          />
          <h3 className="mt-3 font-serif text-xl font-semibold text-[#12372A]">
            No orders yet
          </h3>
          <p className="mt-1 text-sm text-[#4F584F]">
            Once you place an order, it will appear here with live tracking and
            invoice downloads.
          </p>
          <div className="mt-5">
            <ButtonLink href="/shop" variant="primary" size="md">
              Explore Ayurvedic Products
            </ButtonLink>
          </div>
        </div>
      ) : (
        <ul className="space-y-4" data-testid="customer-orders-list">
          {items.map((order) => (
            <li
              key={order.id}
              className="rounded-[12px] border border-[#E4DCC8] bg-white p-5 transition-shadow hover:shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFE8D8] pb-3">
                <div>
                  <Link
                    href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                    className="font-mono text-base font-bold text-[#12372A] hover:underline"
                  >
                    {order.orderNumber}
                  </Link>
                  <p className="mt-0.5 text-xs text-[#4F584F]">
                    Placed on{" "}
                    {new Date(order.placedAt).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      timeZone: "Asia/Kolkata",
                    })}{" "}
                    · {order.itemCount} {order.itemCount === 1 ? "item" : "items"} ·{" "}
                    {order.paymentMethod}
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

              <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#202820]">
                    {order.firstItemTitle}
                    {order.itemCount > 1 ? ` (+${order.itemCount - 1} more)` : ""}
                  </p>
                  <p className="mt-0.5 text-base font-bold text-[#12372A] tabular-nums">
                    {formatInrFromPaise(order.totalPaise)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {order.hasInvoice && (
                    <ButtonLink
                      href={`/api/v1/me/orders/${encodeURIComponent(order.orderNumber)}/invoice?format=pdf`}
                      variant="secondary"
                      size="sm"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      Invoice PDF
                    </ButtonLink>
                  )}
                  <ButtonLink
                    href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                    variant="primary"
                    size="sm"
                  >
                    View Details
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </ButtonLink>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[#E4DCC8] pt-4 text-sm">
          <span className="text-[#4F584F]">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total}{" "}
            orders)
          </span>
          <div className="flex gap-2">
            {pagination.page > 1 && (
              <ButtonLink
                href={`/account/orders?page=${pagination.page - 1}`}
                variant="secondary"
                size="sm"
              >
                Previous
              </ButtonLink>
            )}
            {pagination.page < pagination.totalPages && (
              <ButtonLink
                href={`/account/orders?page=${pagination.page + 1}`}
                variant="secondary"
                size="sm"
              >
                Next
              </ButtonLink>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
