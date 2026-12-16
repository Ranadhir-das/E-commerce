"use client";

import { useState, type FormEvent } from "react";
import { Check, MapPin, Pencil, Plus, Trash2, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextInput } from "@/components/ui/form-controls";
import { INDIAN_STATES_AND_UTS } from "@/lib/india-states";
import type { CustomerAddressDTO } from "@/types/account";

interface AddressFormValues {
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
}

const EMPTY_FORM: AddressFormValues = {
  label: "Home",
  recipientName: "",
  phone: "",
  line1: "",
  line2: "",
  landmark: "",
  city: "",
  state: "Madhya Pradesh",
  postalCode: "",
  isDefault: false,
};

export function AddressesClient({
  initialAddresses,
}: {
  initialAddresses: CustomerAddressDTO[];
}) {
  const [addresses, setAddresses] = useState<CustomerAddressDTO[]>(initialAddresses);
  const [formOpen, setFormOpen] = useState(initialAddresses.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AddressFormValues>(EMPTY_FORM);

  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function reloadAddresses() {
    const res = await fetch("/api/v1/me/addresses", { cache: "no-store" });
    const json = (await res.json()) as {
      success?: boolean;
      data?: { addresses?: CustomerAddressDTO[] };
    };
    if (res.ok && json.success && json.data?.addresses) {
      setAddresses(json.data.addresses);
    }
  }

  function openNewForm() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, isDefault: addresses.length === 0 });
    setErrorMessage(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEditForm(addr: CustomerAddressDTO) {
    setEditingId(addr.id);
    setForm({
      label: addr.label ?? "",
      recipientName: addr.recipientName,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2 ?? "",
      landmark: addr.landmark ?? "",
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      isDefault: addr.isDefault,
    });
    setErrorMessage(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setFieldErrors({});
    setSaving(true);

    try {
      const endpoint = editingId
        ? `/api/v1/me/addresses/${editingId}`
        : "/api/v1/me/addresses";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          label: form.label.trim() || null,
          recipientName: form.recipientName,
          phone: form.phone,
          line1: form.line1,
          line2: form.line2.trim() || null,
          landmark: form.landmark.trim() || null,
          city: form.city,
          state: form.state,
          postalCode: form.postalCode,
          country: "IN",
          isDefault: form.isDefault,
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        error?: { message?: string; fieldErrors?: Record<string, string[]> };
      };

      if (res.ok && json.success) {
        await reloadAddresses();
        setFormOpen(false);
        setEditingId(null);
        setForm(EMPTY_FORM);
        setStatusMessage(
          editingId
            ? "Delivery address updated."
            : "Delivery address added to your account.",
        );
        return;
      }

      setErrorMessage(
        json.error?.message ?? "Unable to save address. Please review the highlighted fields.",
      );
      if (json.error?.fieldErrors) {
        setFieldErrors(json.error.fieldErrors);
      }
    } catch {
      setErrorMessage("A network error occurred. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSetDefault(id: string) {
    setBusyId(id);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/v1/me/addresses/${id}/default`, {
        method: "POST",
      });
      if (res.ok) {
        await reloadAddresses();
        setStatusMessage("Default delivery address updated.");
      } else {
        setErrorMessage("Could not update default address.");
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/v1/me/addresses/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await reloadAddresses();
        setStatusMessage("Address removed from your account.");
      } else {
        setErrorMessage("Could not remove address.");
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#12372A]">
            Saved Delivery Addresses
          </h2>
          <p className="mt-1 text-sm text-[#4F584F]">
            Save Indian delivery addresses for faster checkout. Final delivery serviceability is
            confirmed during checkout.
          </p>
        </div>

        {!formOpen && (
          <Button type="button" variant="primary" size="md" onClick={openNewForm}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add New Address
          </Button>
        )}
      </div>

      {statusMessage && <Alert variant="success">{statusMessage}</Alert>}
      {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

      {/* Add / Edit Form */}
      {formOpen && (
        <section className="rounded-[12px] border border-[#C6A15B]/60 bg-white p-6 sm:p-8">
          <div className="mb-5 flex items-center justify-between gap-2">
            <h3 className="font-serif text-xl font-semibold text-[#12372A]">
              {editingId ? "Edit Delivery Address" : "Add a Delivery Address"}
            </h3>
            {addresses.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingId(null);
                }}
                aria-label="Close address form"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-[#4F584F] hover:bg-[#F2ECE0] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <form onSubmit={handleSave} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-3">
              <TextInput
                label="Address Label"
                name="label"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="Home, Office, Family"
                error={fieldErrors.label?.[0]}
              />
              <TextInput
                label="Recipient Full Name"
                name="recipientName"
                autoComplete="name"
                required
                value={form.recipientName}
                onChange={(e) =>
                  setForm({ ...form, recipientName: e.target.value })
                }
                placeholder="Full name"
                error={fieldErrors.recipientName?.[0]}
              />
              <TextInput
                label="Mobile Number"
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 9876543210"
                error={fieldErrors.phone?.[0]}
              />
            </div>

            <TextInput
              label="Address Line 1"
              name="line1"
              autoComplete="address-line1"
              required
              value={form.line1}
              onChange={(e) => setForm({ ...form, line1: e.target.value })}
              placeholder="House / flat number, building, street"
              error={fieldErrors.line1?.[0]}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                label="Address Line 2 (optional)"
                name="line2"
                autoComplete="address-line2"
                value={form.line2}
                onChange={(e) => setForm({ ...form, line2: e.target.value })}
                placeholder="Area, colony, or sector"
                error={fieldErrors.line2?.[0]}
              />
              <TextInput
                label="Landmark (optional)"
                name="landmark"
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                placeholder="Near temple, market, or highway"
                error={fieldErrors.landmark?.[0]}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <TextInput
                label="City / Town"
                name="city"
                autoComplete="address-level2"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="e.g., Kareli"
                error={fieldErrors.city?.[0]}
              />
              <SelectField
                label="State / Union Territory"
                name="state"
                autoComplete="address-level1"
                required
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                error={fieldErrors.state?.[0]}
              >
                {INDIAN_STATES_AND_UTS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </SelectField>
              <TextInput
                label="PIN Code"
                name="postalCode"
                inputMode="numeric"
                autoComplete="postal-code"
                required
                maxLength={6}
                value={form.postalCode}
                onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                placeholder="487221"
                hint="6-digit Indian PIN code"
                error={fieldErrors.postalCode?.[0]}
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#2F372F] cursor-pointer">
              <input
                type="checkbox"
                name="isDefault"
                checked={form.isDefault}
                onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                className="h-4 w-4 rounded border-[#7E857D] accent-[#12372A]"
              />
              <span>Set as my default delivery address</span>
            </label>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button type="submit" variant="primary" size="md" loading={saving}>
                <Check className="h-4 w-4" aria-hidden="true" />
                {editingId ? "Save Address Changes" : "Save Address"}
              </Button>
              {addresses.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  onClick={() => {
                    setFormOpen(false);
                    setEditingId(null);
                  }}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Address Cards */}
      {addresses.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[#D8CEB6] bg-white p-8 text-center">
          <MapPin className="mx-auto h-8 w-8 text-[#8A6A28]" aria-hidden="true" />
          <p className="mt-3 font-serif text-lg font-semibold text-[#202820]">
            No delivery addresses saved yet
          </p>
          <p className="mt-1 text-sm text-[#4F584F]">
            Add your primary Indian delivery address above to keep it ready for checkout.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {addresses.map((addr) => (
            <article
              key={addr.id}
              data-testid={`address-card-${addr.postalCode}`}
              className={`flex flex-col justify-between rounded-[12px] border bg-white p-5 ${
                addr.isDefault ? "border-[#12372A] shadow-[0_2px_10px_rgba(18,55,42,0.08)]" : "border-[#E4DCC8]"
              }`}
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {addr.label && <Badge tone="cream">{addr.label}</Badge>}
                  {addr.isDefault && <Badge tone="forest">Default</Badge>}
                </div>
                <p className="font-semibold text-[#202820]">{addr.recipientName}</p>
                <p className="text-sm leading-relaxed text-[#4F584F]">
                  {addr.line1}
                  {addr.line2 ? `, ${addr.line2}` : ""}
                  {addr.landmark ? ` (Near ${addr.landmark})` : ""}
                  <br />
                  {addr.city}, {addr.state} — {addr.postalCode}
                  <br />
                  India
                </p>
                <p className="text-xs font-medium text-[#2F372F]">Mobile: {addr.phone}</p>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#EFE8D8] pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openEditForm(addr)}
                  disabled={busyId === addr.id}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Button>
                {!addr.isDefault && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleSetDefault(addr.id)}
                    loading={busyId === addr.id}
                  >
                    Set as Default
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDelete(addr.id)}
                  disabled={busyId === addr.id}
                  className="ml-auto text-[#8F1919] hover:bg-[#FDF0F0] hover:text-[#751313]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
