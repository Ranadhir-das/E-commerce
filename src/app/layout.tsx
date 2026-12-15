import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/inter";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/500.css";
import "@fontsource/noto-sans-devanagari/600.css";
import "@fontsource/noto-sans-devanagari/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SASA Ayurveda — Ayurvedic Wellness Store (Gate B Preview)",
    template: "%s | SASA Ayurveda",
  },
  description:
    "SASA Ayurveda e-commerce redesign preview — natural Ayurvedic formulations, transparent product documentation, and responsive shopping.",
  robots: {
    // Development & Gate B preview must not be indexed by search engines
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased bg-[#FBF9F4] text-[#292D28]">
        {children}
      </body>
    </html>
  );
}
