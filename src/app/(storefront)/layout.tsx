import type { ReactNode } from "react";
import { StorefrontHeader } from "@/components/storefront/storefront-header";
import { StorefrontFooter } from "@/components/storefront/storefront-footer";
import { WhatsAppFloatingButton } from "@/components/storefront/whatsapp-fab";

export default function StorefrontLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>
      <StorefrontHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <StorefrontFooter />
      <WhatsAppFloatingButton />
    </div>
  );
}
