import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { OrderDetailManager } from "@/components/admin/order-detail-manager";
import { ButtonLink } from "@/components/ui/button";
import { DomainError } from "@/server/services/domain-errors";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order Detail",
};

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let order;
  try {
    order = await defaultOrderFulfilmentService.getAdminOrderById(id);
  } catch (err) {
    if (err instanceof DomainError && err.statusCode === 404) {
      notFound();
    }
    throw err;
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`Order ${order.orderNumber}`}
        subtitle="Inspect immutable order snapshots, advance fulfilment, update courier tracking, and manage COD collection or refunds."
        actions={
          <ButtonLink href="/admin/orders" variant="secondary" size="sm">
            Back to Orders
          </ButtonLink>
        }
      />
      <OrderDetailManager initialOrder={order} />
    </div>
  );
}
