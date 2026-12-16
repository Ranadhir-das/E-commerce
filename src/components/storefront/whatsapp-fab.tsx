"use client";

import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { buildWhatsAppUrl } from "@/config/site";

/**
 * Floating WhatsApp Click-to-Chat CTA.
 * Hidden automatically on cart and checkout routes so it NEVER overlaps
 * right-column order summary or checkout action controls.
 */
export function WhatsAppFloatingButton({
  whatsappBaseUrl,
}: {
  whatsappBaseUrl?: string;
} = {}) {
  const pathname = usePathname();
  if (pathname === "/cart" || pathname.startsWith("/checkout")) {
    return null;
  }

  const href = whatsappBaseUrl
    ? `${whatsappBaseUrl}?text=${encodeURIComponent("Hello SASA Ayurveda, I would like guidance on your products.")}`
    : buildWhatsAppUrl("Hello SASA Ayurveda, I would like guidance on your products.");

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with SASA Ayurveda on WhatsApp"
      data-testid="whatsapp-fab"
      className="fixed right-4 bottom-4 sm:right-5 sm:bottom-5 z-30 inline-flex min-h-11 items-center gap-2 rounded-full border border-[#C6A15B] bg-[#12372A] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#FAF7EF] shadow-[0_10px_24px_-6px_rgba(13,41,31,0.45)] transition-colors hover:bg-[#0D291F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A15B]"
    >
      <MessageCircle className="h-4 w-4 sm:h-5 sm:w-5 text-[#E8D09B]" aria-hidden="true" />
      <span className="hidden sm:inline">WhatsApp</span>
    </a>
  );
}
