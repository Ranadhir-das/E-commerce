"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { ButtonLink } from "@/components/ui/button";
import { formatInrFromPaise } from "@/lib/money";

export function CartDrawer() {
  const {
    cart,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartItem,
    removeCartItem,
  } = useStorefront();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (cartDrawerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!cartDrawerOpen && dialog.open) {
      dialog.close();
    }
  }, [cartDrawerOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      setCartDrawerOpen(false);
      setNotice(null);
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [setCartDrawerOpen]);

  async function handleQtyChange(itemId: string, nextQty: number) {
    setBusyId(itemId);
    setNotice(null);
    const res =
      nextQty <= 0
        ? await removeCartItem(itemId)
        : await updateCartItem(itemId, nextQty);
    if (!res.ok && res.error) {
      setNotice(res.error);
    }
    setBusyId(null);
  }

  const items = cart?.items ?? [];
  const itemCount = cart?.itemCount ?? 0;

  return (
    <dialog
      ref={dialogRef}
      id="storefront-cart-drawer"
      aria-label="Shopping cart drawer"
      className="sasa-drawer-dialog"
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          setCartDrawerOpen(false);
        }
      }}
    >
      <div className="flex h-full w-[min(92vw,26rem)] flex-col bg-[#FAF7EF] text-[#202820] shadow-[0_20px_44px_rgba(13,41,31,0.34)]">
        <div className="flex items-center justify-between border-b border-[#E4DCC8] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#12372A]" aria-hidden="true" />
            <h2 className="font-serif text-lg font-semibold text-[#12372A]">
              Your Bag ({itemCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close shopping bag"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] text-[#202820] hover:bg-[#F2ECE0] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {notice && (
          <div
            role="alert"
            className="mx-4 mt-3 rounded-[6px] border border-[#E5B8B8] bg-[#FDF0F0] px-3 py-2 text-xs font-medium text-[#8F1919]"
          >
            {notice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-10">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#E4DCC8] bg-white text-[#12372A]">
                <ShoppingBag className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="mt-4 font-serif text-lg font-semibold text-[#202820]">
                Your bag is empty
              </p>
              <p className="mt-1.5 max-w-xs text-sm text-[#4F584F]">
                Explore authentic Ayurvedic formulations and botanical combos crafted for daily wellness.
              </p>
              <ButtonLink
                href="/shop"
                variant="primary"
                size="md"
                className="mt-5"
                onClick={() => setCartDrawerOpen(false)}
              >
                Browse Catalogue
              </ButtonLink>
            </div>
          ) : (
            <ul className="space-y-3.5">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex gap-3.5 rounded-[8px] border border-[#E4DCC8] bg-white p-3"
                >
                  <Link
                    href={`/products/${item.productSlug}`}
                    onClick={() => setCartDrawerOpen(false)}
                    className="h-20 w-20 shrink-0 overflow-hidden rounded-[6px] border border-[#E4DCC8] bg-[#F2ECE0]"
                  >
                    {item.imageUrl && (
                      <Image
                        src={item.imageUrl}
                        alt={item.imageAlt}
                        width={80}
                        height={80}
                        unoptimized={item.imageUrl.endsWith(".svg")}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/products/${item.productSlug}`}
                      onClick={() => setCartDrawerOpen(false)}
                      className="line-clamp-2 text-sm font-semibold text-[#202820] hover:text-[#12372A]"
                    >
                      {item.productTitle}
                    </Link>
                    <p className="mt-0.5 text-xs text-[#4F584F]">
                      {item.packLabel}
                    </p>
                    {!item.isAvailable && item.availabilityMessage && (
                      <p className="mt-1 text-xs font-medium text-[#8F1919]">
                        {item.availabilityMessage}
                      </p>
                    )}
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#12372A]">
                        {formatInrFromPaise(item.lineSubtotalPaise)}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleQtyChange(item.id, item.quantity - 1)}
                          aria-label={`Decrease quantity of ${item.productTitle}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#C8BEA4] bg-[#FAF7EF] text-[#202820] hover:bg-[#F2ECE0] disabled:opacity-50 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={
                            busyId === item.id ||
                            !item.isAvailable ||
                            item.quantity >= item.maxOrderableQuantity
                          }
                          onClick={() => handleQtyChange(item.id, item.quantity + 1)}
                          aria-label={`Increase quantity of ${item.productTitle}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#C8BEA4] bg-[#FAF7EF] text-[#202820] hover:bg-[#F2ECE0] disabled:opacity-50 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleQtyChange(item.id, 0)}
                          aria-label={`Remove ${item.productTitle} from bag`}
                          className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#8F1919] hover:bg-[#FDF0F0] disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && cart && (
          <div className="border-t border-[#E4DCC8] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#4F584F]">Estimated Subtotal</span>
              <span className="font-semibold text-[#12372A]">
                {formatInrFromPaise(cart.totals.estimatedTotalPaise)}
              </span>
            </div>
            {cart.totals.couponDiscountPaise > 0 && (
              <p className="text-xs font-medium text-[#1A5C38]">
                Includes coupon savings of{" "}
                {formatInrFromPaise(cart.totals.couponDiscountPaise)}
              </p>
            )}
            <p className="text-xs text-[#4F584F]">
              Delivery &amp; applicable taxes are calculated at checkout.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <ButtonLink
                href="/cart"
                variant="secondary"
                size="md"
                onClick={() => setCartDrawerOpen(false)}
              >
                View Bag
              </ButtonLink>
              <ButtonLink
                href="/checkout"
                variant="primary"
                size="md"
                onClick={() => setCartDrawerOpen(false)}
              >
                Checkout
              </ButtonLink>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
