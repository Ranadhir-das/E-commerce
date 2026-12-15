import { MessageCircle } from "lucide-react";
import { buildWhatsAppUrl } from "@/config/site";

/**
 * Floating WhatsApp Click-to-Chat CTA.
 * Positioned at bottom-right with generous clearance and footer safe-padding
 * so it NEVER overlaps sticky navigation, product controls, or future mobile cart bars.
 */
export function WhatsAppFloatingButton() {
  return (
    <a
      href={buildWhatsAppUrl("Hello SASA Ayurveda, I would like guidance on your products.")}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with SASA Ayurveda on WhatsApp"
      data-testid="whatsapp-fab"
      className="fixed right-4 bottom-4 sm:right-6 sm:bottom-6 z-30 inline-flex min-h-12 items-center gap-2 rounded-full border border-[#C4A05D] bg-[#204A35] px-4 py-2.5 text-sm font-medium text-[#FBF9F4] shadow-[0_10px_24px_-6px_rgba(23,56,39,0.45)] transition-colors hover:bg-[#173827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C4A05D]"
    >
      <MessageCircle className="h-5 w-5 text-[#E6CB8E]" aria-hidden="true" />
      <span className="hidden sm:inline">WhatsApp Enquiry</span>
    </a>
  );
}
