"use client";

import { useState, type FormEvent } from "react";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextInput } from "@/components/ui/form-controls";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";
import type { PublicStoreSettingsDTO } from "@/server/services/store-settings.service";

export function SettingsManager({
  initialSettings,
}: {
  initialSettings: PublicStoreSettingsDTO;
}) {
  const [storeName, setStoreName] = useState(initialSettings.storeName);
  const [legalEntityName, setLegalEntityName] = useState(initialSettings.legalEntityName);
  const [contactPhone, setContactPhone] = useState(initialSettings.contactPhone);
  const [whatsappNumber, setWhatsappNumber] = useState(initialSettings.whatsappNumber);
  const [contactEmail, setContactEmail] = useState(initialSettings.contactEmail);
  const [contactAddress, setContactAddress] = useState(initialSettings.contactAddress);
  const [businessHours, setBusinessHours] = useState(initialSettings.businessHours ?? "");
  const [instagramUrl, setInstagramUrl] = useState(initialSettings.instagramUrl ?? "");
  const [facebookUrl, setFacebookUrl] = useState(initialSettings.facebookUrl ?? "");
  const [displayTimezone, setDisplayTimezone] = useState(initialSettings.displayTimezone);
  const [defaultLowStockThreshold, setDefaultLowStockThreshold] = useState(
    String(initialSettings.defaultLowStockThreshold),
  );
  const [updatedAt, setUpdatedAt] = useState(initialSettings.updatedAt);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const res = await adminFetch<{ settings: PublicStoreSettingsDTO }>(
        "/api/v1/admin/settings",
        {
          method: "PATCH",
          body: JSON.stringify({
            storeName: storeName.trim(),
            legalEntityName: legalEntityName.trim(),
            contactPhone: contactPhone.trim(),
            whatsappNumber: whatsappNumber.trim(),
            contactEmail: contactEmail.trim(),
            contactAddress: contactAddress.trim(),
            businessHours: businessHours.trim() || null,
            instagramUrl: instagramUrl.trim() || null,
            facebookUrl: facebookUrl.trim() || null,
            displayTimezone: displayTimezone.trim(),
            defaultLowStockThreshold:
              Number.parseInt(defaultLowStockThreshold || "5", 10) || 0,
          }),
        },
      );
      setUpdatedAt(res.settings.updatedAt);
      setFeedback({
        type: "success",
        text: "Store settings saved and propagated to the storefront footer, contact page, and WhatsApp button.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save store settings.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      <div className="xl:col-span-8">
        <AdminPanel title="Business Profile, Contact & Operational Defaults">
          {feedback && (
            <Alert variant={feedback.type} className="mb-4">
              {feedback.text}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" data-testid="settings-form">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                label="Store Brand Name"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
              />
              <TextInput
                label="Registered Legal Entity Name"
                required
                value={legalEntityName}
                onChange={(e) => setLegalEntityName(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <TextInput
                label="Support Phone"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
              <TextInput
                label="WhatsApp Digits (with country code)"
                required
                hint="Digits only, e.g. 919685662123"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
              />
              <TextInput
                label="Support Email"
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
            </div>

            <TextAreaField
              label="Registered Office / Store Address"
              required
              rows={3}
              value={contactAddress}
              onChange={(e) => setContactAddress(e.target.value)}
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <TextInput
                label="Business Hours"
                placeholder="Mon–Sat, 10:00 AM – 6:30 PM IST"
                value={businessHours}
                onChange={(e) => setBusinessHours(e.target.value)}
              />
              <TextInput
                label="Display Timezone (IANA)"
                required
                value={displayTimezone}
                onChange={(e) => setDisplayTimezone(e.target.value)}
              />
              <TextInput
                label="Default Low-Stock Alert Threshold"
                type="number"
                min="0"
                max="1000"
                required
                value={defaultLowStockThreshold}
                onChange={(e) => setDefaultLowStockThreshold(e.target.value)}
              />
            </div>

            <div className="grid gap-4 border-t border-[#EFE8D7] pt-4 sm:grid-cols-2">
              <TextInput
                label="Instagram URL (https://)"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
              />
              <TextInput
                label="Facebook URL (https://)"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-[#525951]">
                Last updated: {formatAdminDateTime(updatedAt)}
              </span>
              <Button type="submit" variant="primary" loading={saving} data-testid="save-settings-btn">
                Save Store Settings
              </Button>
            </div>
          </form>
        </AdminPanel>
      </div>

      <div className="space-y-4 xl:col-span-4">
        <AdminPanel title="Security & Configuration Boundaries">
          <div className="space-y-3 text-sm text-[#4F584F]">
            <Alert variant="info" title="Credentials Stay Server-Side">
              Payment gateway secret keys, webhook signing secrets, SMTP credentials, and
              database passwords are managed strictly through server environment variables and
              are never editable or viewable inside the browser administration panel.
            </Alert>
            <Alert variant="warning" title="Tax, Shipping & COD Rules">
              GST invoicing configuration, delivery fee slabs, and Cash on Delivery limits
              remain locked until verified merchant confirmation and Checkout activation.
            </Alert>
          </div>
        </AdminPanel>
      </div>
    </div>
  );
}
