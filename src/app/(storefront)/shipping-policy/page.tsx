import type { Metadata } from "next";
import { PolicyPageView } from "@/components/cms/policy-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shipping Policy — SASA Ayurveda",
  description:
    "Official SASA Ayurveda shipping, dispatch, and delivery guidance across India.",
};

export default function ShippingPolicyPage() {
  return (
    <PolicyPageView
      slug="shipping-policy"
      fallbackTitle="Shipping Policy"
      fallbackTitleHi="शिपिंग नीति"
      fallbackSummary="Information regarding dispatch, delivery coverage, and shipping terms for SASA Ayurveda orders."
    />
  );
}
