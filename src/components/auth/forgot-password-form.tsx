"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/form-controls";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/v1/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        data?: { message?: string };
        error?: { message?: string };
      };

      if (res.ok && json.success) {
        setSubmittedMessage(
          json.data?.message ??
            "If an account exists for that email address, we have sent password reset instructions.",
        );
        return;
      }

      setErrorMessage(
        json.error?.message ?? "Please enter a valid email address and try again.",
      );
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
          Account Recovery
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#12372A]">
          Reset Password
        </h1>
        <p className="text-sm text-[#4F584F]">
          Enter your registered email address and we will send you a single-use password reset link.
        </p>
      </div>

      {submittedMessage ? (
        <div className="space-y-5" data-testid="forgot-password-submitted">
          <Alert variant="success" title="Check your inbox">
            {submittedMessage}
          </Alert>
          <p className="text-xs leading-relaxed text-[#4F584F]">
            For your security, reset links expire automatically and can only be used once. If you
            do not see an email within a few minutes, check your spam folder or try again later.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#426B45]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return to Sign In
          </Link>
        </div>
      ) : (
        <>
          {errorMessage && (
            <Alert variant="error" className="mb-5">
              {errorMessage}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              className="w-full"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              Send Reset Instructions
            </Button>
          </form>

          <div className="mt-6 border-t border-[#EFE8D8] pt-5 text-center text-sm text-[#4F584F]">
            Remembered your password?{" "}
            <Link
              href="/login"
              className="font-semibold text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#426B45]"
            >
              Sign in
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
