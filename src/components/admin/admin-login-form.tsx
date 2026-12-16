"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/form-controls";
import { AdminApiError, adminFetch } from "@/lib/admin-api";

export function AdminLoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      await adminFetch("/api/v1/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const safeTarget =
        nextPath.startsWith("/admin") && !nextPath.startsWith("/admin/login")
          ? nextPath
          : "/admin";
      router.replace(safeTarget);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof AdminApiError
          ? err.message
          : "Unable to sign in right now. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-[12px] border border-[#DFD5BC] bg-white p-6 shadow-[0_20px_50px_-24px_rgba(18,55,42,0.28)] sm:p-8">
      <div className="mb-6 flex items-center gap-3 border-b border-[#EFE8D7] pb-5">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] bg-[#12372A] text-[#E6CB8E]">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#73571E]">
            SASA Ayurveda
          </p>
          <h1 className="font-serif text-2xl font-semibold text-[#12372A]">
            Administrator Sign In
          </h1>
        </div>
      </div>

      {errorMessage && (
        <Alert variant="error" className="mb-5">
          {errorMessage}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <TextInput
          label="Administrator Email"
          type="email"
          name="email"
          autoComplete="username"
          required
          placeholder="admin@sasaayurveda.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <PasswordInput
          label="Password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          className="mt-2 w-full"
          data-testid="admin-login-submit"
        >
          {submitting ? "Verifying credentials…" : "Sign In to Console"}
        </Button>
      </form>

      <div className="mt-6 flex items-center justify-between border-t border-[#EFE8D7] pt-4 text-xs text-[#525951]">
        <span>Authorized store staff only</span>
        <Link href="/" className="font-medium text-[#12372A] hover:underline">
          Return to Storefront
        </Link>
      </div>
    </div>
  );
}
