import type { Metadata } from "next";
import { PolicyPageView } from "@/components/cms/policy-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy Policy — SASA Ayurveda",
  description:
    "How SASA Ayurveda collects, safeguards, and handles customer account and enquiry information.",
};

export default function PrivacyPolicyPage() {
  return (
    <PolicyPageView
      slug="privacy-policy"
      fallbackTitle="Privacy Policy"
      fallbackTitleHi="गोपनीयता नीति"
      fallbackSummary="Information on how SASA Ayurveda protects customer account, address, and enquiry information."
    />
  );
}
