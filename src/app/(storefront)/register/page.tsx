import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/register-form";
import { PageContainer, SectionBand } from "@/components/ui/container";
import { getServerEnv } from "@/config/env";
import { sanitizeSafeRedirectPath } from "@/lib/safe-redirect";
import { defaultSessionService } from "@/server/auth/session-service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create Account — SASA Ayurveda",
  description: "Register for a SASA Ayurveda customer account.",
  robots: { index: false, follow: false },
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const safeNext = sanitizeSafeRedirectPath(params.next, "/account");

  try {
    const cookieStore = await cookies();
    if (isDatabaseConfigured()) {
      const token = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
      if (token) {
        const session = await defaultSessionService.validateSessionToken(token);
        if (session) {
          redirect(safeNext);
        }
      }
    }
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "digest" in err &&
      String((err as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
    ) {
      throw err;
    }
  }

  return (
    <SectionBand tone="ivory" className="py-12 sm:py-16">
      <PageContainer className="max-w-md">
        <RegisterForm nextPath={safeNext} />
      </PageContainer>
    </SectionBand>
  );
}
