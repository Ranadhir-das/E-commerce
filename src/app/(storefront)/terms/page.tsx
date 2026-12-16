import type { Metadata } from "next";
import { PolicyPageView } from "@/components/cms/policy-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms & Conditions — SASA Ayurveda",
  description:
    "Terms governing use of the SASA Ayurveda website, customer accounts, and product listings.",
};

export default function TermsPage() {
  return (
    <PolicyPageView
      slug="terms"
      fallbackTitle="Terms & Conditions"
      fallbackTitleHi="नियम एवं शर्तें"
      fallbackSummary="Terms and conditions governing use of SASA Ayurveda's online store and services."
    />
  );
}
