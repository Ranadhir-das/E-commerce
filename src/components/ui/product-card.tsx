"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Check, Heart, ShoppingBag } from "lucide-react";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { formatInrFromPaise } from "@/lib/money";
import { FALLBACK_PRODUCT_IMAGE_URL } from "@/lib/media-url";
import type { ProductCardSummaryDTO } from "@/types/storefront";

export function ProductCard({
  product,
  priorityImage = false,
}: {
  product: ProductCardSummaryDTO;
  priorityImage?: boolean;
}) {
  const router = useRouter();
  const { addToCart, isWishlisted, toggleWishlist } = useStorefront();
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [wishlistBusy, setWishlistBusy] = useState(false);

  const saved = isWishlisted(product.id);
  const imageUrl = product.primaryImage?.url ?? FALLBACK_PRODUCT_IMAGE_URL;
  const imageAlt = product.primaryImage?.altText ?? product.title;

  async function handleQuickAdd() {
    if (!product.defaultVariantId || !product.inStock) return;
    setAdding(true);
    setFeedback(null);
    const res = await addToCart(product.defaultVariantId, 1, { openDrawer: true });
    setAdding(false);
    if (res.ok) {
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 1800);
    } else if (res.error) {
      setFeedback(res.error);
    }
  }

  async function handleWishlistClick() {
    setWishlistBusy(true);
    setFeedback(null);
    const res = await toggleWishlist(product.id, product.defaultVariantId);
    setWishlistBusy(false);
    if (res.requiresAuth) {
      router.push("/wishlist");
      return;
    }
    if (!res.ok && res.error) {
      setFeedback(res.error);
    }
  }

  return (
    <article
      data-testid="product-card"
      data-product-slug={product.slug}
      className="sasa-product-card group flex flex-col overflow-hidden rounded-[10px] border border-[#E4DCC8] bg-white shadow-[0_1px_2px_rgba(18,55,42,0.04)]"
    >
      {/* Product Visual Frame */}
      <div className="relative aspect-square overflow-hidden border-b border-[#EFE8D8] bg-[#F2ECE0]">
        <Link
          href={`/products/${product.slug}`}
          className="block h-full w-full"
          aria-label={`View ${product.title}`}
        >
          <Image
            src={imageUrl}
            alt={imageAlt}
            width={800}
            height={800}
            unoptimized={imageUrl.endsWith(".svg")}
            priority={priorityImage}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="sasa-product-img h-full w-full object-cover"
          />
        </Link>

        {/* Top-Left Merchandising Badges (kept strictly clear of top-right wishlist button) */}
        <div className="pointer-events-none absolute top-3 left-3 right-14 flex flex-wrap gap-1.5">
          {!product.inStock ? (
            <Badge tone="danger">Out of Stock</Badge>
          ) : (
            <>
              {product.maxDiscountPercent > 0 && (
                <Badge tone="forest">{product.maxDiscountPercent}% OFF</Badge>
              )}
              {product.hasCombo && <Badge tone="gold">Combo Available</Badge>}
              {product.badges.includes("NEW") && <Badge tone="herbal">New</Badge>}
            </>
          )}
          {product.isSyntheticDemo && <Badge tone="neutral">Sample</Badge>}
        </div>

        {/* Top-Right Wishlist Button */}
        <button
          type="button"
          disabled={wishlistBusy}
          onClick={handleWishlistClick}
          aria-label={
            saved
              ? `Remove ${product.title} from wishlist`
              : `Save ${product.title} to wishlist`
          }
          aria-pressed={saved}
          className={`absolute top-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors cursor-pointer ${
            saved
              ? "border-[#12372A] bg-[#12372A] text-[#FAF7EF]"
              : "border-[#E4DCC8] bg-white/95 text-[#202820] hover:border-[#12372A] hover:text-[#12372A]"
          }`}
        >
          <Heart
            className="h-4 w-4"
            fill={saved ? "currentColor" : "none"}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Product Metadata */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <Link
            href={`/categories/${product.category.slug}`}
            className="font-medium uppercase tracking-[0.12em] text-[#355838] hover:underline"
          >
            {product.category.name}
          </Link>
          {product.variantCount > 1 && (
            <span className="text-[#4F584F]">
              {product.variantCount} packs
            </span>
          )}
        </div>

        <h3 className="mt-1.5 font-serif text-lg font-semibold leading-snug text-[#202820]">
          <Link
            href={`/products/${product.slug}`}
            className="hover:text-[#12372A]"
          >
            {product.title}
          </Link>
        </h3>

        {product.titleHi && (
          <p lang="hi" className="mt-0.5 text-xs text-[#4F584F]">
            {product.titleHi}
          </p>
        )}

        {product.shortDescription && (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#4F584F]">
            {product.shortDescription}
          </p>
        )}

        {feedback && (
          <p role="alert" className="mt-2 text-xs font-medium text-[#8F1919]">
            {feedback}
          </p>
        )}

        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[#EFE8D8] pt-3.5">
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-semibold text-[#12372A]">
                {product.variantCount > 1 ? "From " : ""}
                {formatInrFromPaise(product.minPricePaise)}
              </span>
              {product.matchedMrpPaise > product.minPricePaise && (
                <span className="text-xs text-[#5F685F] line-through">
                  {formatInrFromPaise(product.matchedMrpPaise)}
                </span>
              )}
            </div>
            <span
              className={`text-xs font-medium ${
                product.inStock ? "text-[#1A5C38]" : "text-[#8F1919]"
              }`}
            >
              {product.inStock
                ? product.totalAvailableStock <= 5
                  ? `Only ${product.totalAvailableStock} left`
                  : "In Stock"
                : "Out of Stock"}
            </span>
          </div>

          <div className="mt-3.5 flex gap-2">
            {!product.inStock ? (
              <ButtonLink
                href={`/products/${product.slug}`}
                variant="gold"
                size="sm"
                className="w-full"
              >
                View Details
              </ButtonLink>
            ) : product.variantCount > 1 ? (
              <ButtonLink
                href={`/products/${product.slug}`}
                variant="primary"
                size="sm"
                className="w-full"
              >
                Select Pack
              </ButtonLink>
            ) : (
              <Button
                variant="primary"
                size="sm"
                loading={adding}
                onClick={handleQuickAdd}
                className="w-full"
              >
                {justAdded ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Added to Bag
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    Add to Bag
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
