import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { CustomerOrderDetailClient } from "@/components/account/customer-order-detail-client";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { getServerEnv } from "@/config/env";
import { defaultSessionService } from "@/server/auth/session-service";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { DomainError } from "@/server/services/domain-errors";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order Details — SASA Ayurveda",
};

export default async function CustomerOrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  if (!isDatabaseConfigured()) {
    redirect(`/login?next=${encodeURIComponent(`/account/orders/${orderNumber}`)}`);
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
  const session = await defaultSessionService.validateSessionToken(token);
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(`/account/orders/${orderNumber}`)}`);
  }

  let order;
  try {
    order = await defaultOrderFulfilmentService.getCustomerOrderByNumber(
      session.user.id,
      orderNumber,
    );
  } catch (err) {
    if (
      err instanceof DomainError &&
      (err.statusCode === 404 || err.statusCode === 403)
    ) {
      notFound();
    }
    throw err;
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Account", href: "/account" },
          { label: "My Orders", href: "/account/orders" },
          { label: order.orderNumber },
        ]}
      />
      <CustomerOrderDetailClient order={order} />
    </div>
  );
}
