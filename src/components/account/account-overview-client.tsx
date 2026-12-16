"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Heart, KeyRound, MapPin, Save, ShieldCheck } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/form-controls";
import type { CustomerProfileDTO } from "@/types/account";

export function AccountOverviewClient({
  initialProfile,
}: {
  initialProfile: CustomerProfileDTO;
}) {
  const { refreshAll } = useStorefront();
  const [profile, setProfile] = useState(initialProfile);

  // Profile form state
  const [name, setName] = useState(initialProfile.name);
  const [mobile, setMobile] = useState(initialProfile.mobile);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileFieldErrors, setProfileFieldErrors] = useState<
    Record<string, string[]>
  >({});

  // Password form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwFieldErrors, setPwFieldErrors] = useState<Record<string, string[]>>({});

  async function handleProfileSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileError(null);
    setProfileMessage(null);
    setProfileFieldErrors({});
    setProfileSaving(true);

    try {
      const res = await fetch("/api/v1/me", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, mobile }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        data?: { profile?: CustomerProfileDTO };
        error?: { message?: string; fieldErrors?: Record<string, string[]> };
      };

      if (res.ok && json.success && json.data?.profile) {
        setProfile(json.data.profile);
        setName(json.data.profile.name);
        setMobile(json.data.profile.mobile);
        setProfileMessage("Your personal details have been updated.");
        await refreshAll();
        return;
      }

      setProfileError(
        json.error?.message ?? "Unable to update profile. Please check your entries.",
      );
      if (json.error?.fieldErrors) {
        setProfileFieldErrors(json.error.fieldErrors);
      }
    } catch {
      setProfileError("A network error occurred. Please try again.");
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPwError(null);
    setPwMessage(null);
    setPwFieldErrors({});
    setPwSaving(true);

    try {
      const res = await fetch("/api/v1/me/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        data?: { message?: string };
        error?: { message?: string; fieldErrors?: Record<string, string[]> };
      };

      if (res.ok && json.success) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setPwMessage(
          json.data?.message ??
            "Password updated. Your session has been refreshed and other sessions signed out.",
        );
        return;
      }

      setPwError(
        json.error?.message ?? "Unable to update password. Please check your entries.",
      );
      if (json.error?.fieldErrors) {
        setPwFieldErrors(json.error.fieldErrors);
      }
    } catch {
      setPwError("A network error occurred. Please try again.");
    } finally {
      setPwSaving(false);
    }
  }

  const memberSince = new Date(profile.createdAt).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-8">
      {/* Real DB-backed Account Summary Tiles */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/account/addresses"
          className="rounded-[10px] border border-[#E4DCC8] bg-white p-5 transition-colors hover:border-[#12372A]"
        >
          <div className="flex items-center justify-between text-[#12372A]">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#73571E]">
              Saved Addresses
            </span>
            <MapPin className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-[#202820]">
            {profile.addressCount}
          </p>
          <p className="mt-0.5 text-xs text-[#4F584F]">Manage delivery destinations</p>
        </Link>

        <Link
          href="/wishlist"
          className="rounded-[10px] border border-[#E4DCC8] bg-white p-5 transition-colors hover:border-[#12372A]"
        >
          <div className="flex items-center justify-between text-[#12372A]">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#73571E]">
              Saved Wishlist
            </span>
            <Heart className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-[#202820]">
            {profile.wishlistCount}
          </p>
          <p className="mt-0.5 text-xs text-[#4F584F]">Favourites synced to your account</p>
        </Link>

        <div className="rounded-[10px] border border-[#E4DCC8] bg-white p-5">
          <div className="flex items-center justify-between text-[#12372A]">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#73571E]">
              Member Since
            </span>
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-[#202820]">
            {memberSince}
          </p>
          <p className="mt-0.5 text-xs text-[#4F584F]">Active verified session</p>
        </div>
      </div>

      {/* Personal Information Form */}
      <section className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-8">
        <div className="mb-5 space-y-1">
          <h2 className="font-serif text-2xl font-semibold text-[#12372A]">
            Personal Information
          </h2>
          <p className="text-sm text-[#4F584F]">
            Keep your contact name and mobile number up to date for delivery coordination.
          </p>
        </div>

        {profileMessage && (
          <Alert variant="success" className="mb-5">
            {profileMessage}
          </Alert>
        )}
        {profileError && (
          <Alert variant="error" className="mb-5">
            {profileError}
          </Alert>
        )}

        <form onSubmit={handleProfileSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="Full Name"
              name="name"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={profileFieldErrors.name?.[0]}
            />
            <TextInput
              label="Mobile Number"
              name="mobile"
              type="tel"
              autoComplete="tel"
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              error={profileFieldErrors.mobile?.[0]}
            />
          </div>

          <TextInput
            label="Email Address"
            name="email"
            type="email"
            value={profile.email}
            readOnly
            disabled
            hint="Email address is read-only for account security. Contact customer support if you need assistance updating your registered email."
          />

          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={profileSaving}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            Save Profile Changes
          </Button>
        </form>
      </section>

      {/* Change Password Form */}
      <section className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-8">
        <div className="mb-5 space-y-1">
          <h2 className="font-serif text-2xl font-semibold text-[#12372A]">
            Change Password
          </h2>
          <p className="text-sm text-[#4F584F]">
            Updating your password refreshes your current session and signs out any other active
            devices.
          </p>
        </div>

        {pwMessage && (
          <Alert variant="success" className="mb-5">
            {pwMessage}
          </Alert>
        )}
        {pwError && (
          <Alert variant="error" className="mb-5">
            {pwError}
          </Alert>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-lg" noValidate>
          <PasswordInput
            label="Current Password"
            name="currentPassword"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            error={pwFieldErrors.currentPassword?.[0]}
          />

          <PasswordInput
            label="New Password"
            name="newPassword"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            hint="At least 8 characters with letters and numbers (max 72 UTF-8 bytes)."
            error={pwFieldErrors.newPassword?.[0]}
          />

          <PasswordInput
            label="Confirm New Password"
            name="confirmPassword"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={pwFieldErrors.confirmPassword?.[0]}
          />

          <Button type="submit" variant="secondary" size="md" loading={pwSaving}>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Update Password
          </Button>
        </form>
      </section>
    </div>
  );
}
