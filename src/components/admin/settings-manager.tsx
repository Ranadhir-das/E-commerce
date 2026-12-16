"use client";

import { useState, type FormEvent } from "react";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextInput } from "@/components/ui/form-controls";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";
import type { AdminStoreSettingsDTO } from "@/server/services/store-settings.service";

export function SettingsManager({
  initialSettings,
}: {
  initialSettings: AdminStoreSettingsDTO;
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

  // Gate F Commerce, Shipping, COD & Tax settings (strictly non-secret)
  const [sellerStateCode, setSellerStateCode] = useState(
    initialSettings.sellerStateCode ?? "23",
  );
  const [gstin, setGstin] = useState(initialSettings.gstin ?? "");
  const [taxMode, setTaxMode] = useState<"INCLUSIVE" | "EXCLUSIVE">(
    initialSettings.taxMode,
  );
  const [defaultGstRateBps, setDefaultGstRateBps] = useState(
    String(initialSettings.defaultGstRateBps),
  );
  const [invoicePrefix, setInvoicePrefix] = useState(initialSettings.invoicePrefix);
  const [flatShippingRupees, setFlatShippingRupees] = useState(
    (initialSettings.flatShippingPaise / 100).toFixed(2),
  );
  const [freeShippingThresholdRupees, setFreeShippingThresholdRupees] = useState(
    (initialSettings.freeShippingThresholdPaise / 100).toFixed(2),
  );
  const [codEnabled, setCodEnabled] = useState(initialSettings.codEnabled);
  const [codMinRupees, setCodMinRupees] = useState(
    (initialSettings.codMinOrderPaise / 100).toFixed(2),
  );
  const [codMaxRupees, setCodMaxRupees] = useState(
    initialSettings.codMaxOrderPaise !== null
      ? (initialSettings.codMaxOrderPaise / 100).toFixed(2)
      : "",
  );
  const [codFeeRupees, setCodFeeRupees] = useState(
    (initialSettings.codFeePaise / 100).toFixed(2),
  );
  const [serviceableStatesText, setServiceableStatesText] = useState(
    initialSettings.serviceableStates.join(", "),
  );
  const [serviceablePinPrefixesText, setServiceablePinPrefixesText] = useState(
    initialSettings.serviceablePinPrefixes.join(", "),
  );
  const [cancellationWindowHours, setCancellationWindowHours] = useState(
    String(initialSettings.cancellationWindowHours),
  );
  const [returnWindowDays, setReturnWindowDays] = useState(
    String(initialSettings.returnWindowDays),
  );
  const [commerceRulesVerified, setCommerceRulesVerified] = useState(
    initialSettings.commerceRulesVerified,
  );
  const [updatedAt, setUpdatedAt] = useState(initialSettings.updatedAt);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  function rupeesToPaise(val: string): number {
    const num = Number.parseFloat(val || "0");
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.round(num * 100);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const statesList = serviceableStatesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const pinList = serviceablePinPrefixesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await adminFetch<{ settings: AdminStoreSettingsDTO }>(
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
            sellerStateCode: sellerStateCode.trim() || null,
            gstin: gstin.trim().toUpperCase() || null,
            taxMode,
            defaultGstRateBps:
              Number.parseInt(defaultGstRateBps || "0", 10) || 0,
            invoicePrefix: invoicePrefix.trim().toUpperCase() || "SASA",
            flatShippingPaise: rupeesToPaise(flatShippingRupees),
            freeShippingThresholdPaise: rupeesToPaise(freeShippingThresholdRupees),
            codEnabled,
            codMinOrderPaise: rupeesToPaise(codMinRupees),
            codMaxOrderPaise: codMaxRupees.trim()
              ? rupeesToPaise(codMaxRupees)
              : null,
            codFeePaise: rupeesToPaise(codFeeRupees),
            serviceableStates: statesList,
            serviceablePinPrefixes: pinList,
            cancellationWindowHours:
              Number.parseInt(cancellationWindowHours || "24", 10) || 0,
            returnWindowDays:
              Number.parseInt(returnWindowDays || "7", 10) || 0,
            commerceRulesVerified,
          }),
        },
      );
      setUpdatedAt(res.settings.updatedAt);
      setFeedback({
        type: "success",
        text: "Store settings saved successfully (business profile and commerce rules updated).",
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
        <form onSubmit={handleSubmit} className="space-y-6" data-testid="settings-form">
          {feedback && (
            <Alert variant={feedback.type}>{feedback.text}</Alert>
          )}

          <AdminPanel title="Business Profile, Contact & Operational Defaults">
            <div className="space-y-5">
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
            </div>
          </AdminPanel>

          <AdminPanel title="Shipping, COD, GST & Order Policies (Non-Secret)">
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <TextInput
                  label="Seller State Code (GST)"
                  hint="e.g. 23 for Madhya Pradesh"
                  value={sellerStateCode}
                  onChange={(e) => setSellerStateCode(e.target.value)}
                />
                <TextInput
                  label="GSTIN (leave blank until verified)"
                  placeholder="15-char GSTIN"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                />
                <TextInput
                  label="Invoice Prefix"
                  required
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="settings-tax-mode"
                    className="block text-sm font-medium text-[#202820]"
                  >
                    Tax Mode
                  </label>
                  <select
                    id="settings-tax-mode"
                    value={taxMode}
                    onChange={(e) =>
                      setTaxMode(e.target.value as "INCLUSIVE" | "EXCLUSIVE")
                    }
                    className="mt-1.5 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                  >
                    <option value="INCLUSIVE">GST Inclusive (MRP includes tax)</option>
                    <option value="EXCLUSIVE">GST Exclusive (added at checkout)</option>
                  </select>
                </div>
                <TextInput
                  label="Default GST Rate (basis points)"
                  type="number"
                  min="0"
                  max="2800"
                  hint="e.g. 0 = 0%, 500 = 5%, 1200 = 12%, 1800 = 18%"
                  value={defaultGstRateBps}
                  onChange={(e) => setDefaultGstRateBps(e.target.value)}
                />
              </div>

              <div className="grid gap-4 border-t border-[#EFE8D7] pt-4 sm:grid-cols-2">
                <TextInput
                  label="Flat Shipping Charge (INR)"
                  type="number"
                  step="0.01"
                  min="0"
                  value={flatShippingRupees}
                  onChange={(e) => setFlatShippingRupees(e.target.value)}
                />
                <TextInput
                  label="Free Shipping Threshold (INR, 0 = disabled)"
                  type="number"
                  step="0.01"
                  min="0"
                  value={freeShippingThresholdRupees}
                  onChange={(e) => setFreeShippingThresholdRupees(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput
                  label="Serviceable States (comma-separated, blank = all India)"
                  placeholder="Madhya Pradesh, Maharashtra, Delhi"
                  value={serviceableStatesText}
                  onChange={(e) => setServiceableStatesText(e.target.value)}
                />
                <TextInput
                  label="Serviceable PIN Prefixes (comma-separated, blank = all)"
                  placeholder="487, 462, 452"
                  value={serviceablePinPrefixesText}
                  onChange={(e) => setServiceablePinPrefixesText(e.target.value)}
                />
              </div>

              <div className="space-y-3 border-t border-[#EFE8D7] pt-4">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-[#202820]">
                  <input
                    type="checkbox"
                    checked={codEnabled}
                    onChange={(e) => setCodEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#12372A]"
                  />
                  Enable Cash on Delivery (COD) at Checkout
                </label>

                <div className="grid gap-4 sm:grid-cols-3">
                  <TextInput
                    label="COD Min Order (INR)"
                    type="number"
                    step="0.01"
                    min="0"
                    value={codMinRupees}
                    onChange={(e) => setCodMinRupees(e.target.value)}
                  />
                  <TextInput
                    label="COD Max Order (INR, blank = no cap)"
                    type="number"
                    step="0.01"
                    min="0"
                    value={codMaxRupees}
                    onChange={(e) => setCodMaxRupees(e.target.value)}
                  />
                  <TextInput
                    label="COD Handling Fee (INR)"
                    type="number"
                    step="0.01"
                    min="0"
                    value={codFeeRupees}
                    onChange={(e) => setCodFeeRupees(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 border-t border-[#EFE8D7] pt-4 sm:grid-cols-2">
                <TextInput
                  label="Customer Cancellation Window (hours)"
                  type="number"
                  min="0"
                  max="720"
                  value={cancellationWindowHours}
                  onChange={(e) => setCancellationWindowHours(e.target.value)}
                />
                <TextInput
                  label="Delivered Return Window (days)"
                  type="number"
                  min="0"
                  max="90"
                  value={returnWindowDays}
                  onChange={(e) => setReturnWindowDays(e.target.value)}
                />
              </div>

              <div className="rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF] p-3.5">
                <label className="flex items-start gap-2.5 text-xs text-[#202820]">
                  <input
                    type="checkbox"
                    checked={commerceRulesVerified}
                    onChange={(e) => setCommerceRulesVerified(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#12372A]"
                  />
                  <span>
                    <strong>Client-Approved Legal, GST &amp; Shipping Sign-off:</strong>{" "}
                    Keep unchecked during local testing so invoices display the
                    mandatory Test Preview notice until legal GSTIN and shipping
                    slabs are formally approved.
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs text-[#525951]">
                  Last updated: {formatAdminDateTime(updatedAt)}
                </span>
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                  data-testid="save-settings-btn"
                >
                  Save Store Settings
                </Button>
              </div>
            </div>
          </AdminPanel>
        </form>
      </div>

      <div className="space-y-4 xl:col-span-4">
        <AdminPanel title="Security & Configuration Boundaries">
          <div className="space-y-3 text-sm text-[#4F584F]">
            <Alert variant="info" title="Credentials Stay Server-Side">
              Razorpay API keys, webhook signing secrets, SMTP passwords, internal job
              tokens, and database credentials are managed strictly through server
              environment variables and are rejected by the settings API.
            </Alert>
            <Alert variant="warning" title="Invoice Statutory Status">
              Generated invoices remain marked as Local Test Previews unless both a
              verified 15-character GSTIN and client sign-off are recorded.
            </Alert>
          </div>
        </AdminPanel>
      </div>
    </div>
  );
}
