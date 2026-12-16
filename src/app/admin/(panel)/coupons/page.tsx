import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { CouponsManager } from "@/components/admin/coupons-manager";
import { defaultAdminCouponsService } from "@/server/services/admin-coupons.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Coupons",
};

export default async function AdminCouponsPage() {
  const result = await defaultAdminCouponsService.listCoupons({ page: 1, limit: 50 });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Coupon & Promotion Management"
        subtitle="Configure percentage or fixed discounts with validity windows, usage caps, and live storefront cart re-evaluation."
      />
      <CouponsManager initialCoupons={result.items} />
    </div>
  );
}
