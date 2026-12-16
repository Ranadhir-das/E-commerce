import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { PageContainer, SectionBand } from "@/components/ui/container";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Choose New Password — SASA Ayurveda",
  description: "Set a new password for your SASA Ayurveda account.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const initialToken = typeof params.token === "string" ? params.token.trim() : "";

  return (
    <SectionBand tone="ivory" className="py-12 sm:py-16">
      <PageContainer className="max-w-md">
        <ResetPasswordForm initialToken={initialToken} />
      </PageContainer>
    </SectionBand>
  );
}
