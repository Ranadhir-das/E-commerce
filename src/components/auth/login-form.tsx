"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LogIn } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/form-controls";

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const { signInWithPassword } = useStorefront();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const result = await signInWithPassword(email.trim(), password);
      if (result.ok) {
        router.push(nextPath);
        router.refresh();
        return;
      }
      setErrorMessage(
        result.error ?? "Invalid email address or password. Please try again.",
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
          Customer Account
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#12372A]">
          Sign In
        </h1>
        <p className="text-sm text-[#4F584F]">
          Access your saved delivery addresses, wishlist, and shopping bag.
        </p>
      </div>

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

        <div className="space-y-1">
          <PasswordInput
            label="Password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
          />
          <div className="flex justify-end pt-1">
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#426B45]"
            >
              Forgot your password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          className="w-full"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          Sign In
        </Button>
      </form>

      <div className="mt-6 border-t border-[#EFE8D8] pt-5 text-center text-sm text-[#4F584F]">
        New to SASA Ayurveda?{" "}
        <Link
          href={nextPath !== "/account" ? `/register?next=${encodeURIComponent(nextPath)}` : "/register"}
          className="inline-flex items-center gap-1 font-semibold text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#426B45]"
        >
          Create an account
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
