import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageContainer } from "@/components/ui/container";
import { CheckoutClient } from "@/components/checkout/checkout-client";
import { getServerEnv } from "@/config/env";
import { defaultSessionService } from "@/server/auth/session-service";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { defaultAddressService } from "@/server/services/address.service";
import { defaultCheckoutService } from "@/server/services/checkout.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout — SASA Ayurveda",
  description: "Complete your SASA Ayurveda order securely.",
};

export default async function CheckoutPage() {
  if (!isDatabaseConfigured()) {
    redirect("/login?next=/checkout");
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
  const session = await defaultSessionService.validateSessionToken(token);
  if (!session) {
    redirect("/login?next=/checkout");
  }

  const [addresses, initialQuote] = await Promise.all([
    defaultAddressService.listAddresses(session.user.id),
    defaultCheckoutService.getCheckoutQuote(session.user.id, {
      paymentMethod: "RAZORPAY",
    }),
  ]);

  return (
    <div className="bg-[#FAF7EF] py-8 sm:py-12">
      <PageContainer>
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Shopping Bag", href: "/cart" },
            { label: "Checkout" },
          ]}
          className="mb-6"
        />
        <div className="mb-8">
          <h1 className="font-serif text-3xl font-semibold text-[#12372A]">
            Secure Checkout
          </h1>
          <p className="mt-1 text-sm text-[#4F584F]">
            Review your delivery address, payment mode, and verified order total.
          </p>
        </div>

        <CheckoutClient
          initialQuote={initialQuote}
          initialAddresses={addresses}
          customerName={session.user.name}
          customerEmail={session.user.email}
          customerPhone={session.user.mobile}
        />
      </PageContainer>
    </div>
  );
}
