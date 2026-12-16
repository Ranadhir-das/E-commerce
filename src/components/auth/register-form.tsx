"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/form-controls";

export function RegisterForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const { refreshAll } = useStorefront();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptPolicies, setAcceptPolicies] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          mobile,
          password,
          confirmPassword,
          acceptPolicies,
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        error?: { message?: string; fieldErrors?: Record<string, string[]> };
      };

      if (res.ok && json.success) {
        await refreshAll();
        router.push(nextPath);
        router.refresh();
        return;
      }

      setErrorMessage(
        json.error?.message ?? "Registration could not be completed. Please review your details.",
      );
      if (json.error?.fieldErrors) {
        setFieldErrors(json.error.fieldErrors);
      }
    } catch {
      setErrorMessage("A network error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 shadow-[0_6px_24px_rgba(18,55,42,0.06)] sm:p-8">
      <div className="mb-6 space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
          Join SASA Ayurveda
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#12372A]">
          Create Account
        </h1>
        <p className="text-sm text-[#4F584F]">
          Save delivery addresses, keep your wishlist synced, and preserve your shopping bag.
        </p>
      </div>

      {errorMessage && (
        <Alert variant="error" className="mb-5">
          {errorMessage}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <TextInput
          label="Full Name"
          name="name"
          autoComplete="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your full name"
          error={fieldErrors.name?.[0]}
        />

        <TextInput
          label="Email Address"
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          error={fieldErrors.email?.[0]}
        />

        <TextInput
          label="Mobile Number"
          name="mobile"
          type="tel"
          autoComplete="tel"
          required
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          placeholder="+91 9876543210"
          hint="10-digit Indian mobile number"
          error={fieldErrors.mobile?.[0]}
        />

        <PasswordInput
          label="Password"
          name="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Create a strong password"
          hint="At least 8 characters with both letters and numbers (max 72 UTF-8 bytes)."
          error={fieldErrors.password?.[0]}
        />

        <PasswordInput
          label="Confirm Password"
          name="confirmPassword"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Re-enter your password"
          error={fieldErrors.confirmPassword?.[0]}
        />

        <div className="space-y-1 pt-1">
          <label className="flex items-start gap-2.5 text-sm text-[#2F372F] cursor-pointer">
            <input
              type="checkbox"
              name="acceptPolicies"
              checked={acceptPolicies}
              onChange={(e) => setAcceptPolicies(e.target.checked)}
              required
              className="mt-1 h-4 w-4 rounded border-[#7E857D] accent-[#12372A]"
            />
            <span>
              I acknowledge SASA Ayurveda&apos;s{" "}
              <Link
                href="/privacy-policy"
                className="font-medium text-[#12372A] underline decoration-[#C6A15B] underline-offset-4"
              >
                Privacy Policy
              </Link>{" "}
              and{" "}
              <Link
                href="/terms"
                className="font-medium text-[#12372A] underline decoration-[#C6A15B] underline-offset-4"
              >
                Terms &amp; Conditions
              </Link>
              .
            </span>
          </label>
          {fieldErrors.acceptPolicies?.[0] && (
            <p role="alert" className="text-xs font-medium text-[#8F1919]">
              {fieldErrors.acceptPolicies[0]}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          className="w-full"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Create Account
        </Button>
      </form>

      <div className="mt-6 border-t border-[#EFE8D8] pt-5 text-center text-sm text-[#4F584F]">
        Already have an account?{" "}
        <Link
          href={nextPath !== "/account" ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"}
          className="font-semibold text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#426B45]"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
