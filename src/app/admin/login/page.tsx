import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { sanitizeSafeRedirectPath } from "@/lib/safe-redirect";
import { getAdminPageSessionOrNull } from "@/server/auth/admin-guard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Administrator Sign In — SASA Ayurveda",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const existingSession = await getAdminPageSessionOrNull();
  const params = await searchParams;
  const safeNext = sanitizeSafeRedirectPath(params.next, "/admin");
  const adminTarget = safeNext.startsWith("/admin") && !safeNext.startsWith("/admin/login")
    ? safeNext
    : "/admin";

  if (existingSession) {
    redirect(adminTarget);
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#12372A] px-4 py-12">
      <div className="mb-6 text-center text-[#FAF7EF]">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E6CB8E]">
          Store Operations
        </p>
        <p lang="hi" className="mt-1 text-sm text-[#D6E1DB]">
          सासा आयुर्वेद — प्रशासन पैनल
        </p>
      </div>
      <AdminLoginForm nextPath={adminTarget} />
    </main>
  );
}
