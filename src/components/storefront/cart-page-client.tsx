"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from "lucide-react";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState, LoadingIndicator } from "@/components/ui/feedback";
import { formatInrFromPaise } from "@/lib/money";

export function CartPageClient() {
  const {
    cart,
    cartLoading,
    updateCartItem,
    removeCartItem,
    applyCoupon,
  } = useStorefront();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [itemError, setItemError] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  if (cartLoading) {
    return (
      <div className="py-12">
        <LoadingIndicator label="Loading your shopping bag…" />
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="py-6" data-testid="empty-cart-state">
        <EmptyState
          title="Your shopping bag is currently empty"
          description="Browse authentic Ayurvedic formulations, compare pack sizes, and add items to your bag to review server-calculated pricing and coupons."
          action={
            <ButtonLink href="/shop" variant="primary" size="md">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Explore Catalogue
            </ButtonLink>
          }
        />
      </div>
    );
  }

  async function handleQuantity(itemId: string, nextQty: number) {
    setBusyId(itemId);
    setItemError(null);
    const res =
      nextQty <= 0
        ? await removeCartItem(itemId)
        : await updateCartItem(itemId, nextQty);
    if (!res.ok) {
      setItemError(res.error ?? "Unable to update quantity.");
    }
    setBusyId(null);
  }

  async function handleApplyCoupon(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = couponCode.trim().toUpperCase();
    if (!cleaned) return;
    setCouponBusy(true);
    setCouponFeedback(null);
    const res = await applyCoupon(cleaned);
    setCouponBusy(false);
    if (res.ok) {
      setCouponCode("");
      setCouponFeedback({
        type: "success",
        text: `Coupon "${cleaned}" applied to your bag estimate.`,
      });
    } else {
      setCouponFeedback({
        type: "error",
        text: res.error ?? "Could not apply coupon code.",
      });
    }
  }

  async function handleRemoveCoupon() {
    setCouponBusy(true);
    setCouponFeedback(null);
    await applyCoupon(null);
    setCouponBusy(false);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12" data-testid="cart-populated">
      {/* Left: Line Items */}
      <div className="space-y-4 lg:col-span-8">
        {cart.hasUnavailableItems && (
          <Alert variant="warning" title="Some items need attention">
            One or more items in your bag are out of stock or exceed current available
            inventory. Adjust quantities or remove unavailable items to keep your estimate
            accurate.
          </Alert>
        )}

        {itemError && (
          <Alert variant="error" title="Cart update notice">
            {itemError}
          </Alert>
        )}

        <ul className="space-y-4">
          {cart.items.map((item) => (
            <li
              key={item.id}
              data-testid={`cart-item-${item.sku}`}
              className="flex flex-col gap-4 rounded-[10px] border border-[#E4DCC8] bg-white p-4 sm:flex-row sm:items-center sm:p-5"
            >
              <Link
                href={`/products/${item.productSlug}`}
                className="h-24 w-24 shrink-0 overflow-hidden rounded-[8px] border border-[#E4DCC8] bg-[#F2ECE0]"
              >
                {item.imageUrl && (
                  <Image
                    src={item.imageUrl}
                    alt={item.imageAlt}
                    width={96}
                    height={96}
                    unoptimized={item.imageUrl.endsWith(".svg")}
                    className="h-full w-full object-cover"
                  />
                )}
              </Link>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/products/${item.productSlug}`}
                    className="font-serif text-lg font-semibold text-[#202820] hover:text-[#12372A]"
                  >
                    {item.productTitle}
                  </Link>
                  {item.isCombo && <Badge tone="gold">Combo</Badge>}
                </div>
                <p className="text-xs text-[#4F584F]">
                  {item.packLabel} · SKU <span className="font-mono">{item.sku}</span>
                </p>

                <div className="flex flex-wrap items-baseline gap-2 pt-1">
                  <span className="text-sm font-semibold text-[#12372A]">
                    {formatInrFromPaise(item.unitPricePaise)} each
                  </span>
                  {item.mrpPaise > item.unitPricePaise && (
                    <span className="text-xs text-[#5F685F] line-through">
                      MRP {formatInrFromPaise(item.mrpPaise)}
                    </span>
                  )}
                </div>

                {!item.isAvailable && item.availabilityMessage && (
                  <p className="pt-1 text-xs font-semibold text-[#8F1919]">
                    {item.availabilityMessage}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-[#EFE8D8] pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                <span className="font-serif text-lg font-semibold text-[#12372A]">
                  {formatInrFromPaise(item.lineSubtotalPaise)}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleQuantity(item.id, item.quantity - 1)}
                    aria-label={`Decrease quantity for ${item.productTitle}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#C8BEA4] bg-[#FAF7EF] text-[#202820] hover:bg-[#F2ECE0] disabled:opacity-50 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span
                    data-testid={`cart-qty-${item.sku}`}
                    className="w-8 text-center text-sm font-semibold tabular-nums"
                  >
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    disabled={
                      busyId === item.id ||
                      !item.isAvailable ||
                      item.quantity >= item.maxOrderableQuantity
                    }
                    onClick={() => handleQuantity(item.id, item.quantity + 1)}
                    aria-label={`Increase quantity for ${item.productTitle}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#C8BEA4] bg-[#FAF7EF] text-[#202820] hover:bg-[#F2ECE0] disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleQuantity(item.id, 0)}
                    aria-label={`Remove ${item.productTitle}`}
                    className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-[#8F1919] hover:bg-[#FDF0F0] disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Right: Coupon & Server-Authoritative Estimate Summary */}
      <aside className="space-y-5 lg:col-span-4">
        {/* Coupon Box */}
        <div className="rounded-[10px] border border-[#E4DCC8] bg-white p-5">
          <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#202820]">
            <Tag className="h-4 w-4 text-[#73571E]" aria-hidden="true" />
            Apply Coupon Code
          </h2>

          {cart.appliedCoupon ? (
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-[6px] border border-[#1A5C38]/30 bg-[#EDF7F1] px-3 py-2.5">
                <div>
                  <p className="font-mono text-sm font-semibold text-[#1A5C38]">
                    {cart.appliedCoupon.code}
                  </p>
                  {cart.appliedCoupon.description && (
                    <p className="text-xs text-[#4F584F]">
                      {cart.appliedCoupon.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={couponBusy}
                  onClick={handleRemoveCoupon}
                  aria-label="Remove applied coupon"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#202820] hover:bg-white cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {!cart.appliedCoupon.valid && cart.appliedCoupon.notice && (
                <Alert variant="warning">{cart.appliedCoupon.notice}</Alert>
              )}
            </div>
          ) : (
            <form onSubmit={handleApplyCoupon} className="mt-3 flex gap-2">
              <label htmlFor="cart-coupon-input" className="visually-hidden">
                Coupon code
              </label>
              <input
                id="cart-coupon-input"
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Enter coupon code"
                autoCapitalize="characters"
                className="min-h-11 flex-1 rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm uppercase text-[#202820]"
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                loading={couponBusy}
              >
                Apply
              </Button>
            </form>
          )}

          {couponFeedback && (
            <p
              role={couponFeedback.type === "error" ? "alert" : "status"}
              className={`mt-2.5 text-xs font-medium ${
                couponFeedback.type === "error"
                  ? "text-[#8F1919]"
                  : "text-[#1A5C38]"
              }`}
            >
              {couponFeedback.text}
            </p>
          )}
        </div>

        {/* Summary Card */}
        <div
          className="rounded-[10px] border border-[#E4DCC8] bg-white p-5 space-y-4"
          data-testid="cart-summary-card"
        >
          <h2 className="font-serif text-xl font-semibold text-[#202820]">
            Order Estimate
          </h2>

          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between text-[#4F584F]">
              <dt>Total MRP ({cart.itemCount} {cart.itemCount === 1 ? "item" : "items"})</dt>
              <dd className="tabular-nums">
                {formatInrFromPaise(cart.totals.mrpSubtotalPaise)}
              </dd>
            </div>
            {cart.totals.productSavingsPaise > 0 && (
              <div className="flex justify-between text-[#1A5C38]">
                <dt>Catalogue Savings</dt>
                <dd className="tabular-nums">
                  −{formatInrFromPaise(cart.totals.productSavingsPaise)}
                </dd>
              </div>
            )}
            <div className="flex justify-between text-[#202820]">
              <dt>Item Subtotal</dt>
              <dd className="font-medium tabular-nums">
                {formatInrFromPaise(cart.totals.subtotalPaise)}
              </dd>
            </div>
            {cart.totals.couponDiscountPaise > 0 && (
              <div className="flex justify-between text-[#1A5C38]">
                <dt>Coupon Discount</dt>
                <dd className="font-semibold tabular-nums" data-testid="cart-coupon-discount">
                  −{formatInrFromPaise(cart.totals.couponDiscountPaise)}
                </dd>
              </div>
            )}
            <div className="flex justify-between border-t border-[#E4DCC8] pt-3 text-base font-semibold text-[#12372A]">
              <dt>Estimated Total</dt>
              <dd className="font-serif text-xl tabular-nums" data-testid="cart-estimated-total">
                {formatInrFromPaise(cart.totals.estimatedTotalPaise)}
              </dd>
            </div>
          </dl>

          <p className="text-xs leading-relaxed text-[#4F584F]">
            {cart.totals.shippingAndTaxNote}
          </p>

          <div className="space-y-2.5 pt-1">
            {cart.hasUnavailableItems ? (
              <Button variant="primary" size="lg" disabled className="w-full">
                Resolve Unavailable Items to Checkout
              </Button>
            ) : (
              <ButtonLink
                href="/checkout"
                variant="primary"
                size="lg"
                data-testid="cart-proceed-checkout-btn"
                className="w-full"
              >
                Proceed to Checkout
              </ButtonLink>
            )}
            <ButtonLink href="/shop" variant="gold" size="md" className="w-full">
              Continue Shopping
            </ButtonLink>
          </div>
        </div>
      </aside>
    </div>
  );
}
