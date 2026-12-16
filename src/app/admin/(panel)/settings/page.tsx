import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { SettingsManager } from "@/components/admin/settings-manager";
import { defaultStoreSettingsService } from "@/server/services/store-settings.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Store Settings",
};

export default async function AdminSettingsPage() {
  const settings = await defaultStoreSettingsService.getAdminStoreSettings();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Store Settings"
        subtitle="Update non-secret storefront contact details, social links, business hours, display timezone, and default low-stock threshold."
      />
      <SettingsManager initialSettings={settings} />
    </div>
  );
}
