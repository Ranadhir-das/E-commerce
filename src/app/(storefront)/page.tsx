import type { Metadata } from "next";
import { HomepagePreview } from "@/components/storefront/homepage-preview";

export const metadata: Metadata = {
  title: "SASA Ayurveda — Authentic Ayurvedic Wellness (Gate B Design Preview)",
  description:
    "Homepage visual foundation preview for the SASA Ayurveda e-commerce storefront.",
};

export default function HomePage() {
  return <HomepagePreview />;
}
