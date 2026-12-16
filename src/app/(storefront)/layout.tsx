import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { getServerEnv } from "@/config/env";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { defaultSessionService } from "@/server/auth/session-service";
import { defaultStoreSettingsService } from "@/server/services/store-settings.service";
import { StorefrontProvider } from "@/components/storefront/storefront-provider";
import { StorefrontHeader } from "@/components/storefront/storefront-header";
import { StorefrontFooter } from "@/components/storefront/storefront-footer";
import { CartDrawer } from "@/components/storefront/cart-drawer";
import { WhatsAppFloatingButton } from "@/components/storefront/whatsapp-fab";
import type { PublicUser } from "@/types/auth";

export const dynamic = "force-dynamic";

async function resolveInitialUser(): Promise<PublicUser | null> {
  try {
    const cookieStore = await cookies();
    if (!isDatabaseConfigured()) {
      return null;
    }
    const rawToken = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
    if (!rawToken) {
      return null;
    }
    const session = await defaultSessionService.validateSessionToken(rawToken);
    return session?.user ?? null;
  } catch {
    return null;
  }
}

export default async function StorefrontLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [initialUser, storeSettings] = await Promise.all([
    resolveInitialUser(),
    defaultStoreSettingsService.getPublicStoreSettings(),
  ]);

  return (
    <StorefrontProvider initialUser={initialUser}>
      <div className="flex min-h-screen flex-col">
        <a href="#main-content" className="skip-link visually-hidden">
          Skip to main content
        </a>
        <StorefrontHeader />
        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <StorefrontFooter
          contactPhone={storeSettings.contactPhone}
          phoneHref={storeSettings.phoneHref}
          whatsappBaseUrl={storeSettings.whatsappBaseUrl}
          contactEmail={storeSettings.contactEmail}
          contactAddress={storeSettings.contactAddress}
          businessHours={storeSettings.businessHours}
          instagramUrl={storeSettings.instagramUrl}
          facebookUrl={storeSettings.facebookUrl}
          legalEntityName={storeSettings.legalEntityName}
        />
        <CartDrawer />
        <WhatsAppFloatingButton whatsappBaseUrl={storeSettings.whatsappBaseUrl} />
      </div>
    </StorefrontProvider>
  );
}
