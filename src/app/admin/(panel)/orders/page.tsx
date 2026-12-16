import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { OrdersManager } from "@/components/admin/orders-manager";
import { defaultOrderFulfilmentService } from "@/server/services/order-fulfilment.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Orders",
};

export default async function AdminOrdersPage() {
  const initial = await defaultOrderFulfilmentService.listAdminOrders({
    page: 1,
    limit: 20,
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Orders & Fulfilment"
        subtitle="Manage customer orders, payment status, courier dispatch tracking, cancellations, returns, and refunds."
      />
      <OrdersManager
        initialItems={initial.items}
        initialPagination={initial.pagination}
      />
    </div>
  );
}
