import type { Metadata } from "next";
import { PolicyPageView } from "@/components/cms/policy-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cancellation Policy — SASA Ayurveda",
  description:
    "Official SASA Ayurveda policy regarding order cancellation requests before and after dispatch.",
};

export default function CancellationPolicyPage() {
  return (
    <PolicyPageView
      slug="cancellation-policy"
      fallbackTitle="Cancellation Policy"
      fallbackTitleHi="रद्दीकरण नीति"
      fallbackSummary="Guidance on when and how customer orders may be cancelled with SASA Ayurveda."
    />
  );
}
