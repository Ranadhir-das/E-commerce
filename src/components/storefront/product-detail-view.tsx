"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Heart,
  MessageCircle,
  Minus,
  Package,
  Plus,
  ShieldAlert,
  ShoppingBag,
} from "lucide-react";
import { ProductMediaGallery } from "@/components/storefront/product-media-gallery";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { ProductCard } from "@/components/ui/product-card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { formatInrFromPaise } from "@/lib/money";
import { buildWhatsAppUrl } from "@/config/site";
import { MAX_CART_ITEM_QUANTITY } from "@/server/validation/storefront";
import type { ProductDetailDTO, ProductVariantDTO } from "@/types/storefront";

export function ProductDetailView({ product }: { product: ProductDetailDTO }) {
  const router = useRouter();
  const { addToCart, isWishlisted, toggleWishlist } = useStorefront();

  const initialVariant: ProductVariantDTO | undefined =
    product.variants.find((v) => v.inStock) ?? product.variants[0];

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    initialVariant?.id ?? "",
  );
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [wishlistMsg, setWishlistMsg] = useState<string | null>(null);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ??
    product.variants[0]!;

  const maxOrderable = selectedVariant.inStock
    ? Math.min(MAX_CART_ITEM_QUANTITY, selectedVariant.availableStock)
    : 0;
  const effectiveQty =
    maxOrderable > 0 ? Math.min(Math.max(1, quantity), maxOrderable) : 0;

  const saved = isWishlisted(product.id);

  function handleSelectVariant(variant: ProductVariantDTO) {
    setSelectedVariantId(variant.id);
    setQuantity(1);
    setActionError(null);
    setAddedFeedback(false);
  }

  async function handleAddToCart() {
    if (!selectedVariant.inStock || effectiveQty < 1) return;
    setAdding(true);
    setActionError(null);
    const res = await addToCart(selectedVariant.id, effectiveQty, {
      openDrawer: true,
    });
    setAdding(false);
    if (res.ok) {
      setAddedFeedback(true);
      setTimeout(() => setAddedFeedback(false), 2000);
    } else {
      setActionError(res.error ?? "Unable to add item to bag.");
    }
  }

  async function handleWishlistToggle() {
    setWishlistBusy(true);
    setWishlistMsg(null);
    const res = await toggleWishlist(product.id, selectedVariant.id);
    setWishlistBusy(false);
    if (res.requiresAuth) {
      router.push("/wishlist");
      return;
    }
    if (res.ok) {
      setWishlistMsg(
        res.wishlisted
          ? "Saved to your wishlist."
          : "Removed from your wishlist.",
      );
    } else if (res.error) {
      setActionError(res.error);
    }
  }

  const savingsPaise = Math.max(
    0,
    selectedVariant.mrpPaise - selectedVariant.pricePaise,
  );

  const infoSections: Array<{
    title: string;
    content: string;
    defaultOpen?: boolean;
  }> = [
    {
      title: "Product Description",
      content: product.description,
      defaultOpen: true,
    },
    {
      title: "Ingredients",
      content:
        product.ingredients ??
        "Complete ingredient composition will be published directly from verified product packaging.",
    },
    {
      title: "Benefits & Routine Role",
      content:
        product.benefits ??
        "Verified formulation overview will be published upon final packaging approval.",
    },
    {
      title: "Directions for Use",
      content:
        product.directionsForUse ??
        "Follow printed label directions or consult a qualified Ayurvedic practitioner for personalized routine guidance.",
    },
    {
      title: "Precautions",
      content:
        product.precautions ??
        "Store in a cool, dry place away from direct sunlight. Consult a qualified physician before use if pregnant, nursing, taking medication, or managing a health condition.",
    },
    {
      title: "Licence & Manufacturer Information",
      content:
        [product.licenceInfo, product.manufacturerDetails]
          .filter(Boolean)
          .join("\n\n") ||
        "Applicable AYUSH/FSSAI licence and manufacturer batch details will be displayed once verified from official packaging.",
    },
  ];

  return (
    <div className="space-y-14">
      {/* Main 2-Column Product Showcase */}
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left: Modular Media Gallery */}
        <div className="lg:col-span-6">
          <ProductMediaGallery title={product.title} images={product.images} />
        </div>

        {/* Right: Title, Pricing, Variant Selector, Cart & Specs */}
        <div className="space-y-6 lg:col-span-6">
          {/* Category & Merchandising Badges */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/categories/${product.category.slug}`}
              className="text-xs font-semibold uppercase tracking-[0.16em] text-[#355838] hover:underline"
            >
              {product.category.name}
            </Link>
            {selectedVariant.isCombo && <Badge tone="gold">Value Combo Pack</Badge>}
            {product.isSyntheticDemo && (
              <Badge tone="neutral">Sample Catalogue Item</Badge>
            )}
          </div>

          <div>
            <h1 className="font-serif text-3xl font-semibold text-[#202820] sm:text-4xl">
              {product.title}
            </h1>
            {product.titleHi && (
              <p lang="hi" className="mt-1 text-base font-medium text-[#4F584F]">
                {product.titleHi}
              </p>
            )}
            {product.shortDescription && (
              <p className="mt-3 text-sm leading-relaxed text-[#4F584F] sm:text-base">
                {product.shortDescription}
              </p>
            )}
          </div>

          {/* Authoritative Live Variant Pricing */}
          <div
            className="rounded-[10px] border border-[#E4DCC8] bg-white p-5"
            data-testid="pdp-price-panel"
          >
            <div className="flex flex-wrap items-baseline gap-3">
              <span
                data-testid="pdp-selling-price"
                className="font-serif text-3xl font-semibold text-[#12372A]"
              >
                {formatInrFromPaise(selectedVariant.pricePaise)}
              </span>
              {selectedVariant.mrpPaise > selectedVariant.pricePaise && (
                <>
                  <span
                    data-testid="pdp-mrp-price"
                    className="text-base text-[#5F685F] line-through"
                  >
                    MRP {formatInrFromPaise(selectedVariant.mrpPaise)}
                  </span>
                  <Badge tone="forest">
                    Save {selectedVariant.discountPercent}% (
                    {formatInrFromPaise(savingsPaise)})
                  </Badge>
                </>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4F584F]">
              <span>
                SKU:{" "}
                <strong className="font-mono text-[#202820]" data-testid="pdp-sku">
                  {selectedVariant.sku}
                </strong>
              </span>
              {selectedVariant.weightGrams && (
                <span>Net approx. {selectedVariant.weightGrams}g</span>
              )}
              <span
                data-testid="pdp-stock-status"
                className={`font-semibold ${
                  !selectedVariant.inStock
                    ? "text-[#8F1919]"
                    : selectedVariant.lowStock
                      ? "text-[#7A4107]"
                      : "text-[#1A5C38]"
                }`}
              >
                {!selectedVariant.inStock
                  ? "Out of Stock"
                  : selectedVariant.lowStock
                    ? `Low Stock — Only ${selectedVariant.availableStock} left`
                    : `In Stock (${selectedVariant.availableStock} available)`}
              </span>
            </div>
          </div>

          {/* Pack Size & Combo Variant Selector */}
          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold uppercase tracking-[0.16em] text-[#73571E]">
              Select Pack Size / Combo
            </legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {product.variants.map((variant) => {
                const isSelected = variant.id === selectedVariant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    data-testid={`variant-option-${variant.sku}`}
                    onClick={() => handleSelectVariant(variant)}
                    aria-pressed={isSelected}
                    className={`flex flex-col items-start rounded-[8px] border-2 p-3.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[#12372A] bg-[#F2ECE0]"
                        : "border-[#E4DCC8] bg-white hover:border-[#C6A15B]"
                    } ${!variant.inStock ? "opacity-75" : ""}`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#202820]">
                        {variant.packLabel}
                      </span>
                      {variant.isCombo && <Badge tone="gold">Combo</Badge>}
                    </div>
                    <div className="mt-1.5 flex w-full items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-[#12372A]">
                        {formatInrFromPaise(variant.pricePaise)}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          variant.inStock ? "text-[#1A5C38]" : "text-[#8F1919]"
                        }`}
                      >
                        {variant.inStock ? "Available" : "Out of Stock"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Quantity Selector + Purchase CTAs */}
          <div className="space-y-3">
            {actionError && (
              <Alert variant="error" title="Could not update bag">
                {actionError}
              </Alert>
            )}
            {wishlistMsg && (
              <Alert variant="info">{wishlistMsg}</Alert>
            )}

            <div className="flex flex-wrap items-center gap-3">
              {/* Quantity Stepper */}
              <div className="inline-flex items-center rounded-[6px] border border-[#6F776E] bg-white">
                <button
                  type="button"
                  disabled={!selectedVariant.inStock || effectiveQty <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="inline-flex h-12 w-11 items-center justify-center text-[#202820] hover:bg-[#F2ECE0] disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span
                  data-testid="pdp-quantity-value"
                  className="w-10 text-center text-sm font-semibold tabular-nums"
                >
                  {effectiveQty}
                </span>
                <button
                  type="button"
                  disabled={!selectedVariant.inStock || effectiveQty >= maxOrderable}
                  onClick={() =>
                    setQuantity((q) => Math.min(maxOrderable, q + 1))
                  }
                  aria-label="Increase quantity"
                  className="inline-flex h-12 w-11 items-center justify-center text-[#202820] hover:bg-[#F2ECE0] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Add to Bag CTA */}
              <Button
                variant="primary"
                size="lg"
                loading={adding}
                disabled={!selectedVariant.inStock}
                onClick={handleAddToCart}
                data-testid="pdp-add-to-cart"
                className="flex-1 min-w-[12rem]"
              >
                {!selectedVariant.inStock ? (
                  "Currently Out of Stock"
                ) : addedFeedback ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Added to Bag
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    Add to Bag · {formatInrFromPaise(selectedVariant.pricePaise * effectiveQty)}
                  </>
                )}
              </Button>

              {/* Wishlist CTA */}
              <Button
                variant={saved ? "secondary" : "gold"}
                size="lg"
                loading={wishlistBusy}
                onClick={handleWishlistToggle}
                data-testid="pdp-wishlist-toggle"
                aria-pressed={saved}
                aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
              >
                <Heart
                  className="h-4 w-4"
                  fill={saved ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {saved ? "Saved" : "Wishlist"}
                </span>
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#4F584F]">
              <span className="inline-flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-[#426B45]" aria-hidden="true" />
                Items in your bag are not reserved until order placement.
              </span>
              <ButtonLink
                href={buildWhatsAppUrl(
                  `Hello SASA Ayurveda, I have a question about ${product.title} (${selectedVariant.packLabel}).`,
                )}
                external
                variant="ghost"
                size="sm"
                className="px-2 text-xs text-[#12372A]"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Ask on WhatsApp
              </ButtonLink>
            </div>
          </div>

          {/* Native <details> Product Details & Ayurvedic Disclosures */}
          <section
            aria-label="Product specifications and disclosures"
            className="sasa-accordion border-t border-[#E4DCC8]"
          >
            {infoSections.map((sec) => (
              <details key={sec.title} open={sec.defaultOpen}>
                <summary>{sec.title}</summary>
                <div className="pb-4 text-sm leading-relaxed text-[#4F584F] whitespace-pre-line">
                  {sec.content}
                </div>
              </details>
            ))}
          </section>

          {/* Standard Disclaimer */}
          <div className="flex items-start gap-3 rounded-[8px] border border-[#E4DCC8] bg-[#F2ECE0]/70 p-4 text-xs leading-relaxed text-[#4F584F]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#73571E]" aria-hidden="true" />
            <p>
              <strong className="font-semibold text-[#202820]">Disclaimer:</strong>{" "}
              {product.disclaimer ??
                "Ayurvedic wellness products are not intended to diagnose, treat, cure, or prevent any disease. Individual results vary. Consult a qualified physician prior to use."}
            </p>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {product.relatedProducts.length > 0 && (
        <section
          aria-labelledby="related-heading"
          className="border-t border-[#E4DCC8] pt-12"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
            Complementary Care
          </p>
          <h2
            id="related-heading"
            className="mt-1.5 font-serif text-2xl font-semibold text-[#202820] sm:text-3xl"
          >
            Related Formulations
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {product.relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
