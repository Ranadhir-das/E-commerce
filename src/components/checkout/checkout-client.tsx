"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Truck,
  Wallet,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { INDIAN_STATES_AND_UTS } from "@/lib/india-states";
import { formatInrFromPaise } from "@/lib/money";
import type { CustomerAddressDTO } from "@/types/account";
import type { CheckoutQuoteDTO } from "@/types/commerce";

interface InitiatedPaymentState {
  orderId: string;
  orderNumber: string;
  paymentId: string;
  attemptNumber: number;
  keyId: string;
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  providerMode: "razorpay_test" | "razorpay_live" | "local_sandbox_mock";
  sandboxTestPayment?: {
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  };
}

interface CheckoutClientProps {
  initialQuote: CheckoutQuoteDTO;
  initialAddresses: CustomerAddressDTO[];
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `chk_${crypto.randomUUID()}`;
  }
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

async function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if ((window as unknown as { Razorpay?: unknown }).Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutClient({
  initialQuote,
  initialAddresses,
  customerName,
  customerEmail,
  customerPhone,
}: CheckoutClientProps) {
  const router = useRouter();
  const { refreshCart } = useStorefront();

  const [addresses, setAddresses] = useState<CustomerAddressDTO[]>(initialAddresses);
  const [quote, setQuote] = useState<CheckoutQuoteDTO>(initialQuote);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    initialQuote.addressId ?? initialAddresses[0]?.id ?? "",
  );
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
  const [billingAddressId, setBillingAddressId] = useState<string>(
    initialQuote.billingAddressId ?? initialAddresses[0]?.id ?? "",
  );
  const [paymentMethod, setPaymentMethod] = useState<"RAZORPAY" | "COD">(
    initialQuote.paymentMethod,
  );
  const [acceptPolicies, setAcceptPolicies] = useState(false);

  const [quoteLoading, setQuoteLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createIdempotencyKey(),
  );

  // New Address inline form state
  const [showAddAddress, setShowAddAddress] = useState(
    initialAddresses.length === 0,
  );
  const [addrBusy, setAddrBusy] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);
  const [addrForm, setAddrForm] = useState({
    recipientName: customerName,
    phone: customerPhone ?? "",
    line1: "",
    line2: "",
    landmark: "",
    city: "",
    state: "Madhya Pradesh",
    postalCode: "",
    label: "Home",
    isDefault: initialAddresses.length === 0,
  });

  // Active online payment attempt modal/panel
  const [pendingPayment, setPendingPayment] =
    useState<InitiatedPaymentState | null>(null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentFailedMsg, setPaymentFailedMsg] = useState<string | null>(null);

  const refreshQuote = useCallback(
    async (next: {
      addressId: string;
      billingAddressId?: string | null;
      paymentMethod: "RAZORPAY" | "COD";
    }) => {
      setQuoteLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/v1/checkout/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            addressId: next.addressId || null,
            billingAddressId: next.billingAddressId || null,
            paymentMethod: next.paymentMethod,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          setErrorMsg(
            json.error?.message ?? "Could not recalculate checkout summary.",
          );
          return;
        }
        setQuote(json.data);
        setIdempotencyKey(createIdempotencyKey());
      } catch {
        setErrorMsg("Network error while updating checkout totals.");
      } finally {
        setQuoteLoading(false);
      }
    },
    [],
  );

  async function handleSelectAddress(id: string) {
    setSelectedAddressId(id);
    const nextBilling = billingSameAsShipping ? id : billingAddressId || id;
    if (billingSameAsShipping) setBillingAddressId(id);
    await refreshQuote({
      addressId: id,
      billingAddressId: nextBilling,
      paymentMethod,
    });
  }

  async function handleSelectPaymentMethod(method: "RAZORPAY" | "COD") {
    setPaymentMethod(method);
    await refreshQuote({
      addressId: selectedAddressId,
      billingAddressId: billingSameAsShipping
        ? selectedAddressId
        : billingAddressId,
      paymentMethod: method,
    });
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    setAddrBusy(true);
    setAddrError(null);
    try {
      const res = await fetch("/api/v1/me/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientName: addrForm.recipientName,
          phone: addrForm.phone,
          line1: addrForm.line1,
          line2: addrForm.line2 || null,
          landmark: addrForm.landmark || null,
          city: addrForm.city,
          state: addrForm.state,
          postalCode: addrForm.postalCode,
          country: "IN",
          label: addrForm.label || "Home",
          isDefault: addrForm.isDefault,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const firstFieldErr = json.error?.fieldErrors
          ? Object.values(json.error.fieldErrors as Record<string, string[]>).flat()[0]
          : null;
        setAddrError(
          firstFieldErr ?? json.error?.message ?? "Could not save delivery address.",
        );
        return;
      }

      const created: CustomerAddressDTO = json.data.address;
      setAddresses((prev) => [created, ...prev]);
      setSelectedAddressId(created.id);
      if (billingSameAsShipping) setBillingAddressId(created.id);
      setShowAddAddress(false);
      setAddrForm({
        recipientName: customerName,
        phone: customerPhone ?? "",
        line1: "",
        line2: "",
        landmark: "",
        city: "",
        state: "Madhya Pradesh",
        postalCode: "",
        label: "Home",
        isDefault: false,
      });
      setStatusMsg("Delivery address saved and selected.");
      await refreshQuote({
        addressId: created.id,
        billingAddressId: billingSameAsShipping ? created.id : billingAddressId,
        paymentMethod,
      });
    } catch {
      setAddrError("Network error while saving address.");
    } finally {
      setAddrBusy(false);
    }
  }

  async function launchOnlinePaymentForOrder(
    orderId: string,
    orderNumber: string,
  ) {
    setPaymentBusy(true);
    setPaymentFailedMsg(null);
    try {
      const payRes = await fetch("/api/v1/payments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const payJson = await payRes.json();
      if (!payRes.ok || !payJson.success) {
        setErrorMsg(
          payJson.error?.message ?? "Unable to initialize online payment.",
        );
        return;
      }

      const data: InitiatedPaymentState = payJson.data;
      setPendingPayment(data);

      // If genuine Razorpay Test/Live key is configured, invoke official Razorpay Checkout modal
      if (data.providerMode !== "local_sandbox_mock") {
        const loaded = await loadRazorpayCheckoutScript();
        if (!loaded) {
          setPaymentFailedMsg(
            "Payment gateway script could not load. Please retry from this page or your order page.",
          );
          return;
        }
        const RazorpayCtor = (
          window as unknown as {
            Razorpay: new (opts: Record<string, unknown>) => { open(): void };
          }
        ).Razorpay;

        const rzp = new RazorpayCtor({
          key: data.keyId,
          amount: data.amountPaise,
          currency: data.currency,
          name: "SASA Ayurveda",
          description: `Order ${orderNumber}`,
          order_id: data.providerOrderId,
          prefill: {
            name: customerName,
            email: customerEmail,
            contact: customerPhone ?? "",
          },
          theme: { color: "#12372A" },
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            await verifyOnlinePayment({
              orderId: data.orderId,
              orderNumber: data.orderNumber,
              providerOrderId: resp.razorpay_order_id,
              providerPaymentId: resp.razorpay_payment_id,
              providerSignature: resp.razorpay_signature,
            });
          },
          modal: {
            ondismiss: async () => {
              await recordPaymentFailure(
                data.orderId,
                data.providerOrderId,
                "PAYMENT_DISMISSED",
                "Payment popup was closed before completing payment.",
              );
            },
          },
        });
        rzp.open();
      }
    } catch {
      setErrorMsg("Network error while starting online payment.");
    } finally {
      setPaymentBusy(false);
    }
  }

  async function verifyOnlinePayment(input: {
    orderId: string;
    orderNumber: string;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  }) {
    setPaymentBusy(true);
    setPaymentFailedMsg(null);
    try {
      const res = await fetch("/api/v1/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: input.orderId,
          providerOrderId: input.providerOrderId,
          providerPaymentId: input.providerPaymentId,
          providerSignature: input.providerSignature,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setPaymentFailedMsg(
          json.error?.message ?? "Payment verification could not be completed.",
        );
        return;
      }
      await refreshCart();
      router.push(
        `/order-confirmation/${encodeURIComponent(input.orderNumber)}`,
      );
      router.refresh();
    } catch {
      setPaymentFailedMsg("Network error during payment verification.");
    } finally {
      setPaymentBusy(false);
    }
  }

  async function recordPaymentFailure(
    orderId: string,
    providerOrderId: string,
    failureCode: string,
    failureReason: string,
  ) {
    setPaymentBusy(true);
    try {
      await fetch("/api/v1/payments/fail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          providerOrderId,
          failureCode,
          failureReason,
        }),
      });
      setPaymentFailedMsg(
        `${failureReason} Your order is saved while inventory remains reserved. You can retry payment now without creating a duplicate order.`,
      );
    } finally {
      setPaymentBusy(false);
    }
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (!selectedAddressId) {
      setErrorMsg("Please select or add a delivery address.");
      return;
    }
    if (!acceptPolicies) {
      setErrorMsg(
        "Please acknowledge the shipping, cancellation, and privacy policies to place your order.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          addressId: selectedAddressId,
          billingAddressId: billingSameAsShipping
            ? selectedAddressId
            : billingAddressId || selectedAddressId,
          paymentMethod,
          acceptPolicies: true,
          expectedTotalPaise: quote.totals.totalPaise,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        if (json.error?.code === "PRICE_OR_STOCK_CHANGED") {
          await refreshQuote({
            addressId: selectedAddressId,
            billingAddressId: billingSameAsShipping
              ? selectedAddressId
              : billingAddressId,
            paymentMethod,
          });
        }
        setErrorMsg(json.error?.message ?? "Unable to place your order.");
        return;
      }

      const created = json.data as {
        orderId: string;
        orderNumber: string;
        paymentMethod: "RAZORPAY" | "COD";
      };

      await refreshCart();

      if (created.paymentMethod === "COD") {
        router.push(
          `/order-confirmation/${encodeURIComponent(created.orderNumber)}`,
        );
        router.refresh();
        return;
      }

      // Online payment: initialize payment attempt for the created order
      await launchOnlinePaymentForOrder(created.orderId, created.orderNumber);
    } catch {
      setErrorMsg("Network error while submitting your order.");
    } finally {
      setSubmitting(false);
    }
  }

  // Active online payment handoff / sandbox test verification view
  if (pendingPayment) {
    return (
      <div
        className="mx-auto max-w-2xl rounded-[14px] border border-[#DFD5BC] bg-white p-6 sm:p-8 shadow-sm space-y-6"
        data-testid="checkout-payment-panel"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#EFE8D8] pb-4">
          <div>
            <Badge tone="gold">
              {pendingPayment.providerMode === "local_sandbox_mock"
                ? "Local Test Payment Mode"
                : "Razorpay Test Mode"}
            </Badge>
            <h2 className="mt-2 font-serif text-2xl font-semibold text-[#12372A]">
              Complete Payment for {pendingPayment.orderNumber}
            </h2>
            <p className="mt-1 text-sm text-[#4F584F]">
              Attempt #{pendingPayment.attemptNumber} · Amount payable:{" "}
              <strong className="text-[#12372A]">
                {formatInrFromPaise(pendingPayment.amountPaise)}
              </strong>
            </p>
          </div>
          <Lock className="h-6 w-6 shrink-0 text-[#426B45]" aria-hidden="true" />
        </div>

        {paymentFailedMsg && (
          <Alert variant="error" title="Payment not completed">
            {paymentFailedMsg}
          </Alert>
        )}

        {pendingPayment.providerMode === "local_sandbox_mock" &&
        pendingPayment.sandboxTestPayment ? (
          <div className="space-y-4">
            <div className="rounded-[10px] border border-[#C6A15B]/50 bg-[#FAF7EF] p-4 text-sm text-[#202820]">
              <p className="font-semibold text-[#12372A]">
                Local Sandbox Verification
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#4F584F]">
                Live Razorpay test keys are not active in this local environment.
                Choose an outcome below to exercise server-side HMAC-SHA256
                signature verification, inventory commit, invoice issuance, or
                payment failure retry without charging a card.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                variant="primary"
                size="lg"
                loading={paymentBusy}
                data-testid="sandbox-verify-payment-btn"
                onClick={() =>
                  verifyOnlinePayment({
                    orderId: pendingPayment.orderId,
                    orderNumber: pendingPayment.orderNumber,
                    providerOrderId:
                      pendingPayment.sandboxTestPayment!.providerOrderId,
                    providerPaymentId:
                      pendingPayment.sandboxTestPayment!.providerPaymentId,
                    providerSignature:
                      pendingPayment.sandboxTestPayment!.providerSignature,
                  })
                }
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Complete Verified Test Payment ·{" "}
                {formatInrFromPaise(pendingPayment.amountPaise)}
              </Button>

              <Button
                variant="secondary"
                size="lg"
                disabled={paymentBusy}
                data-testid="sandbox-fail-payment-btn"
                onClick={() =>
                  recordPaymentFailure(
                    pendingPayment.orderId,
                    pendingPayment.providerOrderId,
                    "SANDBOX_DECLINED",
                    "Test payment was simulated as declined.",
                  )
                }
              >
                Simulate Failed Payment
              </Button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE8D8] pt-4">
          <Button
            variant="ghost"
            size="sm"
            loading={paymentBusy}
            data-testid="retry-payment-btn"
            onClick={() =>
              launchOnlinePaymentForOrder(
                pendingPayment.orderId,
                pendingPayment.orderNumber,
              )
            }
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry With Fresh Payment Attempt
          </Button>
          <Link
            href={`/order-confirmation/${encodeURIComponent(pendingPayment.orderNumber)}`}
            className="text-sm font-medium text-[#12372A] underline underline-offset-4 hover:text-[#426B45]"
          >
            View Order Status Page
          </Link>
        </div>
      </div>
    );
  }

  if (quote.items.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-[14px] border border-[#E4DCC8] bg-white p-8 text-center">
        <h2 className="font-serif text-2xl font-semibold text-[#12372A]">
          Your Shopping Bag Is Empty
        </h2>
        <p className="mt-2 text-sm text-[#4F584F]">
          Add Ayurvedic formulations to your bag before proceeding to checkout.
        </p>
        <div className="mt-6">
          <ButtonLink href="/shop" variant="primary" size="lg">
            Browse Products
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left column: Delivery Address, Billing, Payment Method & Policy */}
      <div className="space-y-6 lg:col-span-7">
        <div aria-live="polite" className="space-y-3">
          {errorMsg && (
            <Alert variant="error" title="Action needed">
              {errorMsg}
            </Alert>
          )}
          {statusMsg && <Alert variant="success">{statusMsg}</Alert>}
          {!quote.commerceRulesVerified && (
            <Alert variant="info" title="Shipping & Tax Preview Notice">
              Delivery charges and GST breakdown reflect current store settings
              and will show final confirmed business tax details on publication.
            </Alert>
          )}
        </div>

        {/* Step 1: Delivery Address Selection */}
        <section className="rounded-[12px] border border-[#E4DCC8] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-[#12372A]">
              <MapPin className="h-5 w-5 text-[#426B45]" aria-hidden="true" />
              1. Delivery Address
            </h2>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowAddAddress((v) => !v)}
              data-testid="checkout-toggle-new-address"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {showAddAddress ? "Cancel" : "Add New Address"}
            </Button>
          </div>

          {addresses.length > 0 && (
            <fieldset className="mt-4 space-y-3">
              <legend className="visually-hidden">
                Select a saved delivery address
              </legend>
              {addresses.map((addr) => {
                const checked = selectedAddressId === addr.id;
                return (
                  <label
                    key={addr.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-[10px] border p-4 transition-colors ${
                      checked
                        ? "border-[#12372A] bg-[#FAF7EF]"
                        : "border-[#E4DCC8] bg-white hover:border-[#426B45]/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name="shippingAddressId"
                      value={addr.id}
                      checked={checked}
                      onChange={() => handleSelectAddress(addr.id)}
                      className="mt-1 h-4 w-4 accent-[#12372A]"
                    />
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#202820]">
                          {addr.recipientName}
                        </span>
                        {addr.label && <Badge tone="neutral">{addr.label}</Badge>}
                        {addr.isDefault && <Badge tone="herbal">Default</Badge>}
                      </div>
                      <p className="mt-1 text-[#4F584F]">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ""}
                        {addr.landmark ? ` (Near ${addr.landmark})` : ""}
                      </p>
                      <p className="text-[#4F584F]">
                        {addr.city}, {addr.state} — {addr.postalCode}
                      </p>
                      <p className="mt-0.5 text-xs text-[#525951]">
                        Phone: {addr.phone}
                      </p>
                    </div>
                  </label>
                );
              })}
            </fieldset>
          )}

          {/* Inline New Delivery Address Form (Modern Web Guidance autofill-address-form) */}
          {showAddAddress && (
            <form
              onSubmit={handleAddAddress}
              className="mt-5 space-y-4 rounded-[10px] border border-[#DFD5BC] bg-[#FAF7EF] p-4 sm:p-5"
              data-testid="checkout-new-address-form"
            >
              <h3 className="text-sm font-semibold text-[#12372A]">
                Add Delivery Address
              </h3>
              {addrError && <Alert variant="error">{addrError}</Alert>}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="chk-addr-name"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    Recipient Full Name *
                  </label>
                  <input
                    id="chk-addr-name"
                    name="name"
                    type="text"
                    required
                    autoComplete="shipping name"
                    value={addrForm.recipientName}
                    onChange={(e) =>
                      setAddrForm((f) => ({ ...f, recipientName: e.target.value }))
                    }
                    className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chk-addr-phone"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    Mobile Number *
                  </label>
                  <input
                    id="chk-addr-phone"
                    name="tel"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="shipping tel"
                    value={addrForm.phone}
                    onChange={(e) =>
                      setAddrForm((f) => ({ ...f, phone: e.target.value }))
                    }
                    placeholder="10-digit mobile number"
                    className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="chk-addr-line1"
                  className="block text-xs font-semibold text-[#202820]"
                >
                  Street Address / House No. *
                </label>
                <input
                  id="chk-addr-line1"
                  name="address-line1"
                  type="text"
                  required
                  autoComplete="shipping address-line1"
                  value={addrForm.line1}
                  onChange={(e) =>
                    setAddrForm((f) => ({ ...f, line1: e.target.value }))
                  }
                  className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="chk-addr-line2"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    Area / Colony (Optional)
                  </label>
                  <input
                    id="chk-addr-line2"
                    name="address-line2"
                    type="text"
                    autoComplete="shipping address-line2"
                    value={addrForm.line2}
                    onChange={(e) =>
                      setAddrForm((f) => ({ ...f, line2: e.target.value }))
                    }
                    className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chk-addr-landmark"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    Landmark (Optional)
                  </label>
                  <input
                    id="chk-addr-landmark"
                    type="text"
                    value={addrForm.landmark}
                    onChange={(e) =>
                      setAddrForm((f) => ({ ...f, landmark: e.target.value }))
                    }
                    className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="chk-addr-city"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    City / Town *
                  </label>
                  <input
                    id="chk-addr-city"
                    name="city"
                    type="text"
                    required
                    autoComplete="shipping address-level2"
                    value={addrForm.city}
                    onChange={(e) =>
                      setAddrForm((f) => ({ ...f, city: e.target.value }))
                    }
                    className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chk-addr-state"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    State *
                  </label>
                  <select
                    id="chk-addr-state"
                    name="state"
                    required
                    autoComplete="shipping address-level1"
                    value={addrForm.state}
                    onChange={(e) =>
                      setAddrForm((f) => ({ ...f, state: e.target.value }))
                    }
                    className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                  >
                    {INDIAN_STATES_AND_UTS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="chk-addr-pin"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    PIN Code *
                  </label>
                  <input
                    id="chk-addr-pin"
                    name="postal-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    autoComplete="shipping postal-code"
                    value={addrForm.postalCode}
                    onChange={(e) =>
                      setAddrForm((f) => ({
                        ...f,
                        postalCode: e.target.value.replace(/[^0-9]/g, "").slice(0, 6),
                      }))
                    }
                    placeholder="487221"
                    className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#202820]">
                  <input
                    type="checkbox"
                    checked={addrForm.isDefault}
                    onChange={(e) =>
                      setAddrForm((f) => ({ ...f, isDefault: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#12372A]"
                  />
                  Save as default delivery address
                </label>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={addrBusy}
                  data-testid="checkout-save-address-btn"
                >
                  Save &amp; Deliver Here
                </Button>
              </div>
            </form>
          )}

          {/* Billing address option */}
          {addresses.length > 1 && (
            <div className="mt-4 border-t border-[#EFE8D8] pt-4">
              <label className="inline-flex items-center gap-2 text-sm text-[#202820]">
                <input
                  type="checkbox"
                  checked={billingSameAsShipping}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setBillingSameAsShipping(checked);
                    if (checked) setBillingAddressId(selectedAddressId);
                  }}
                  className="h-4 w-4 accent-[#12372A]"
                />
                Billing address is the same as delivery address
              </label>

              {!billingSameAsShipping && (
                <div className="mt-3">
                  <label
                    htmlFor="chk-billing-select"
                    className="block text-xs font-semibold text-[#202820]"
                  >
                    Select Billing Address
                  </label>
                  <select
                    id="chk-billing-select"
                    value={billingAddressId}
                    onChange={(e) => setBillingAddressId(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
                  >
                    {addresses.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.recipientName} — {a.line1}, {a.city} ({a.postalCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Step 2: Payment Method & Confirmation */}
        <form
          onSubmit={handlePlaceOrder}
          className="rounded-[12px] border border-[#E4DCC8] bg-white p-5 sm:p-6 space-y-5"
        >
          <fieldset className="space-y-3">
            <legend className="flex items-center gap-2 font-serif text-xl font-semibold text-[#12372A]">
              <CreditCard className="h-5 w-5 text-[#426B45]" aria-hidden="true" />
              2. Payment Method
            </legend>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-[10px] border p-4 transition-colors ${
                paymentMethod === "RAZORPAY"
                  ? "border-[#12372A] bg-[#FAF7EF]"
                  : "border-[#E4DCC8] bg-white hover:border-[#426B45]/60"
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                value="RAZORPAY"
                checked={paymentMethod === "RAZORPAY"}
                onChange={() => handleSelectPaymentMethod("RAZORPAY")}
                data-testid="payment-method-razorpay"
                className="mt-1 h-4 w-4 accent-[#12372A]"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#202820]">
                    Online Payment (UPI / Cards / NetBanking)
                  </span>
                  <Badge tone="herbal">Instant Verification</Badge>
                </div>
                <p className="mt-1 text-xs text-[#4F584F]">
                  Processed securely via Razorpay. Your order is confirmed once
                  payment capture is verified server-side.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 rounded-[10px] border p-4 transition-colors ${
                !quote.codEligible
                  ? "cursor-not-allowed border-[#E4DCC8] bg-[#F7F5F0] opacity-65"
                  : paymentMethod === "COD"
                    ? "cursor-pointer border-[#12372A] bg-[#FAF7EF]"
                    : "cursor-pointer border-[#E4DCC8] bg-white hover:border-[#426B45]/60"
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                value="COD"
                disabled={!quote.codEligible}
                checked={paymentMethod === "COD"}
                onChange={() => handleSelectPaymentMethod("COD")}
                data-testid="payment-method-cod"
                className="mt-1 h-4 w-4 accent-[#12372A]"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-[#73571E]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[#202820]">
                    Cash on Delivery (COD)
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#4F584F]">
                  {quote.codEligible
                    ? "Pay in cash upon delivery. Order is confirmed immediately and prepared for dispatch."
                    : quote.codIneligibleReason}
                </p>
              </div>
            </label>
          </fieldset>

          {quote.blockingReasons.length > 0 && (
            <Alert variant="warning" title="Please resolve before placing order">
              <ul className="list-disc pl-4 space-y-1 text-xs">
                {quote.blockingReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </Alert>
          )}

          <div className="rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF] p-4">
            <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#202820]">
              <input
                type="checkbox"
                checked={acceptPolicies}
                onChange={(e) => setAcceptPolicies(e.target.checked)}
                data-testid="checkout-accept-policies"
                className="mt-0.5 h-4 w-4 accent-[#12372A]"
              />
              <span>
                I agree to SASA Ayurveda&apos;s{" "}
                <Link
                  href="/shipping-policy"
                  target="_blank"
                  className="font-semibold text-[#12372A] underline"
                >
                  Shipping Policy
                </Link>
                ,{" "}
                <Link
                  href="/cancellation-policy"
                  target="_blank"
                  className="font-semibold text-[#12372A] underline"
                >
                  Cancellation Policy
                </Link>
                , and{" "}
                <Link
                  href="/privacy-policy"
                  target="_blank"
                  className="font-semibold text-[#12372A] underline"
                >
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting || quoteLoading}
            disabled={!quote.canPlaceOrder || !acceptPolicies}
            data-testid="checkout-submit-order-btn"
            className="w-full"
          >
            {paymentMethod === "COD"
              ? `Place COD Order · ${formatInrFromPaise(quote.totals.totalPaise)}`
              : `Proceed to Pay · ${formatInrFromPaise(quote.totals.totalPaise)}`}
          </Button>

          <p className="flex items-center justify-center gap-1.5 text-xs text-[#4F584F]">
            <ShieldCheck className="h-4 w-4 text-[#426B45]" aria-hidden="true" />
            All prices, coupons, delivery charges, and taxes are verified on the
            server.
          </p>
        </form>
      </div>

      {/* Right column: Authoritative Order Summary */}
      <aside className="lg:col-span-5">
        <div
          className="sticky top-24 rounded-[12px] border border-[#E4DCC8] bg-white p-5 sm:p-6 space-y-5"
          data-testid="checkout-summary-card"
        >
          <div className="flex items-center justify-between border-b border-[#EFE8D8] pb-3">
            <h2 className="font-serif text-xl font-semibold text-[#12372A]">
              Order Summary
            </h2>
            <Link
              href="/cart"
              className="text-xs font-semibold text-[#426B45] hover:underline"
            >
              Edit Bag
            </Link>
          </div>

          <ul className="divide-y divide-[#EFE8D8]">
            {quote.items.map((item) => (
              <li key={item.cartItemId} className="flex gap-3 py-3 first:pt-0">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF]">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt={item.productTitle}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold text-[#202820] line-clamp-2">
                    {item.productTitle}
                  </p>
                  <p className="text-xs text-[#4F584F]">
                    {item.packLabel} × {item.quantity}
                  </p>
                </div>
                <div className="text-right text-sm font-semibold text-[#12372A] tabular-nums">
                  {formatInrFromPaise(item.lineSubtotalPaise)}
                </div>
              </li>
            ))}
          </ul>

          <dl className="space-y-2.5 border-t border-[#EFE8D8] pt-4 text-sm">
            <div className="flex justify-between text-[#4F584F]">
              <dt>Subtotal ({quote.itemCount} items)</dt>
              <dd className="tabular-nums">
                {formatInrFromPaise(quote.totals.subtotalPaise)}
              </dd>
            </div>
            {quote.totals.discountPaise > 0 && (
              <div className="flex justify-between text-[#1A5C38]">
                <dt>
                  Coupon Discount
                  {quote.appliedCoupon ? ` (${quote.appliedCoupon.code})` : ""}
                </dt>
                <dd className="tabular-nums">
                  −{formatInrFromPaise(quote.totals.discountPaise)}
                </dd>
              </div>
            )}
            <div className="flex justify-between text-[#4F584F]">
              <dt className="flex items-center gap-1">
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                Shipping
              </dt>
              <dd className="tabular-nums">
                {quote.totals.shippingPaise === 0
                  ? "Free"
                  : formatInrFromPaise(quote.totals.shippingPaise)}
              </dd>
            </div>
            {quote.totals.codFeePaise > 0 && (
              <div className="flex justify-between text-[#4F584F]">
                <dt>COD Handling Fee</dt>
                <dd className="tabular-nums">
                  {formatInrFromPaise(quote.totals.codFeePaise)}
                </dd>
              </div>
            )}
            <div className="flex justify-between text-xs text-[#525951]">
              <dt>
                Tax ({quote.totals.taxMode === "INCLUSIVE" ? "Included" : "GST"})
                {quote.totals.taxPaise > 0
                  ? quote.totals.isIntrastate
                    ? " · CGST + SGST"
                    : " · IGST"
                  : ""}
              </dt>
              <dd className="tabular-nums">
                {formatInrFromPaise(quote.totals.taxPaise)}
              </dd>
            </div>

            <div className="flex justify-between border-t border-[#E4DCC8] pt-3 text-base font-bold text-[#12372A]">
              <dt>Total Payable</dt>
              <dd className="tabular-nums" data-testid="checkout-total-payable">
                {formatInrFromPaise(quote.totals.totalPaise)}
              </dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>
  );
}
