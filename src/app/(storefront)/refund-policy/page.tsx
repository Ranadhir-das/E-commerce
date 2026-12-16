import type { Metadata } from "next";
import { PolicyPageView } from "@/components/cms/policy-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Refund & Return Policy — SASA Ayurveda",
  description:
    "Official SASA Ayurveda policy covering product return eligibility, inspection, and refund handling.",
};

export default function RefundPolicyPage() {
  return (
    <PolicyPageView
      slug="refund-policy"
      fallbackTitle="Refund & Return Policy"
      fallbackTitleHi="रिफंड एवं रिटर्न नीति"
      fallbackSummary="Official terms governing return eligibility and refunds for SASA Ayurveda orders."
    />
  );
}
