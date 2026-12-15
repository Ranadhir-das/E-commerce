import type { Metadata } from "next";
import { PageContainer } from "@/components/ui/container";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { WishlistPageClient } from "@/components/storefront/wishlist-page-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Saved Wishlist — SASA Ayurveda",
  description: "View your saved SASA Ayurveda formulations and move favourites directly to your shopping bag.",
  robots: { index: false, follow: false },
};

export default function WishlistPage() {
  return (
    <div className="bg-[#FAF7EF] py-8 sm:py-12">
      <PageContainer>
        <Breadcrumbs
          items={[{ label: "Home", href: "/" }, { label: "Wishlist" }]}
        />

        <div className="mt-4 border-b border-[#E4DCC8] pb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
            Saved Formulations
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#202820] sm:text-4xl">
            Wishlist
          </h1>
        </div>

        <div className="mt-8">
          <WishlistPageClient />
        </div>
      </PageContainer>
    </div>
  );
}
