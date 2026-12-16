import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { PageContainer, SectionBand } from "@/components/ui/container";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Forgot Password — SASA Ayurveda",
  description: "Request a password reset link for your SASA Ayurveda account.",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <SectionBand tone="ivory" className="py-12 sm:py-16">
      <PageContainer className="max-w-md">
        <ForgotPasswordForm />
      </PageContainer>
    </SectionBand>
  );
}
