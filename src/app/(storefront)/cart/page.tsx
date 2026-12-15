import type { Metadata } from "next";
import { PageContainer } from "@/components/ui/container";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { CartPageClient } from "@/components/storefront/cart-page-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shopping Bag — SASA Ayurveda",
  description: "Review your selected Ayurvedic formulations, pack quantities, and coupon savings.",
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return (
    <div className="bg-[#FAF7EF] py-8 sm:py-12">
      <PageContainer>
        <Breadcrumbs
          items={[{ label: "Home", href: "/" }, { label: "Shopping Bag" }]}
        />

        <div className="mt-4 border-b border-[#E4DCC8] pb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
            Your Selection
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#202820] sm:text-4xl">
            Shopping Bag
          </h1>
        </div>

        <div className="mt-8">
          <CartPageClient />
        </div>
      </PageContainer>
    </div>
  );
}
