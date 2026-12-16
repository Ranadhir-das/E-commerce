import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { InventoryManager } from "@/components/admin/inventory-manager";
import { defaultAdminInventoryService } from "@/server/services/admin-inventory.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Inventory Management",
};

export default async function AdminInventoryPage() {
  const [inv, mov] = await Promise.all([
    defaultAdminInventoryService.listInventory({ page: 1, limit: 50 }),
    defaultAdminInventoryService.listMovements({ page: 1, limit: 30 }),
  ]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Inventory Management"
        subtitle="Track on-hand, reserved, and available variant stock with atomic row-locked adjustments and an immutable movement ledger."
      />
      <InventoryManager
        initialItems={inv.items}
        initialMovements={mov.items}
        defaultThreshold={inv.defaultThreshold}
      />
    </div>
  );
}
