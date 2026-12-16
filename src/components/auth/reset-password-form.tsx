"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";

export function ResetPasswordForm({ initialToken }: { initialToken: string }) {
  const [token] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [completed, setCompleted] = useState(false);

  // Immediately strip the sensitive reset token from the browser URL/history
  // so it cannot leak through Referer headers, screenshots, or bookmarks.
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("token=")) {
      window.history.replaceState(null, "", "/reset-password");
    }
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token,
          newPassword,
          confirmPassword,
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        error?: { message?: string; fieldErrors?: Record<string, string[]> };
      };

      if (res.ok && json.success) {
        setCompleted(true);
        return;
      }

      setErrorMessage(
        json.error?.message ??
          "This password reset link is invalid, expired, or has already been used.",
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
          Account Security
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#12372A]">
          Choose a New Password
        </h1>
        <p className="text-sm text-[#4F584F]">
          Setting a new password will sign out all existing sessions on other devices.
        </p>
      </div>

      {completed ? (
        <div className="space-y-5" data-testid="reset-password-success">
          <Alert variant="success" title="Password updated">
            Your password has been changed and previous sessions have been signed out. You can
            now sign in with your new password.
          </Alert>
          <ButtonLink href="/login" variant="primary" size="lg" className="w-full">
            Continue to Sign In
          </ButtonLink>
        </div>
      ) : !token ? (
        <div className="space-y-4">
          <Alert variant="warning" title="Reset link required">
            This page requires a valid single-use reset link from your password recovery email.
          </Alert>
          <ButtonLink href="/forgot-password" variant="primary" size="md" className="w-full">
            Request a New Reset Link
          </ButtonLink>
        </div>
      ) : (
        <>
          {errorMessage && (
            <Alert variant="error" className="mb-5">
              {errorMessage}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <PasswordInput
              label="New Password"
              name="newPassword"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Create a new password"
              hint="At least 8 characters with letters and numbers (max 72 UTF-8 bytes)."
              error={fieldErrors.newPassword?.[0]}
            />

            <PasswordInput
              label="Confirm New Password"
              name="confirmPassword"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
              error={fieldErrors.confirmPassword?.[0]}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              className="w-full"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Update Password
            </Button>
          </form>

          <div className="mt-6 border-t border-[#EFE8D8] pt-5 text-center text-sm text-[#4F584F]">
            Need a fresh link?{" "}
            <Link
              href="/forgot-password"
              className="font-semibold text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#426B45]"
            >
              Request another reset email
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
