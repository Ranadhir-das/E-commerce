"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CreditCard, RefreshCw } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatInrFromPaise } from "@/lib/money";

interface OrderPaymentRetryBoxProps {
  orderId: string;
  orderNumber: string;
  totalPaise: number;
}

export function OrderPaymentRetryBox({
  orderId,
  orderNumber,
  totalPaise,
}: OrderPaymentRetryBoxProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<{
    providerOrderId: string;
    providerMode: string;
    sandboxTestPayment?: {
      providerOrderId: string;
      providerPaymentId: string;
      providerSignature: string;
    };
  } | null>(null);

  async function handleStartRetry() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/payments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? "Unable to start a new payment attempt.");
        return;
      }
      setAttempt(json.data);
    } catch {
      setError("Network error while initializing payment retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSandboxConfirm() {
    if (!attempt?.sandboxTestPayment) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          providerOrderId: attempt.sandboxTestPayment.providerOrderId,
          providerPaymentId: attempt.sandboxTestPayment.providerPaymentId,
          providerSignature: attempt.sandboxTestPayment.providerSignature,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? "Payment verification failed.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error while verifying payment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="rounded-[10px] border border-[#C6A15B]/60 bg-[#FAF7EF] p-5 space-y-3"
      data-testid="order-retry-payment-box"
    >
      <div className="flex items-start gap-3">
        <CreditCard className="mt-0.5 h-5 w-5 text-[#73571E]" aria-hidden="true" />
        <div>
          <h3 className="font-semibold text-[#12372A]">
            Online Payment Pending for {orderNumber}
          </h3>
          <p className="mt-0.5 text-xs text-[#4F584F]">
            Complete your payment of {formatInrFromPaise(totalPaise)} before your
            inventory reservation expires. Retrying reuses this exact order
            without duplicates.
          </p>
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {!attempt ? (
        <Button
          type="button"
          variant="primary"
          size="md"
          loading={busy}
          onClick={handleStartRetry}
          data-testid="order-start-retry-payment-btn"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry Online Payment · {formatInrFromPaise(totalPaise)}
        </Button>
      ) : attempt.sandboxTestPayment ? (
        <Button
          type="button"
          variant="primary"
          size="md"
          loading={busy}
          onClick={handleSandboxConfirm}
          data-testid="order-confirm-sandbox-retry-btn"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Complete Verified Test Payment · {formatInrFromPaise(totalPaise)}
        </Button>
      ) : (
        <p className="text-xs text-[#4F584F]">
          Payment order initialized ({attempt.providerOrderId}). Complete checkout
          in the Razorpay window.
        </p>
      )}
    </div>
  );
}
