"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Heart,
  Menu,
  MessageCircle,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/storefront/brand-logo";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { Button, ButtonLink } from "@/components/ui/button";
import { buildWhatsAppUrl, SITE_CONFIG } from "@/config/site";

export function StorefrontHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { cart, setCartDrawerOpen, user, wishlistItems } = useStorefront();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const desktopSearchId = useId();
  const mobileSearchId = useId();

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!drawerOpen && dialog.open) {
      dialog.close();
    }
  }, [drawerOpen]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    const handleClose = () => setDrawerOpen(false);
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, []);

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setDrawerOpen(false);
    if (trimmed) {
      router.push(`/shop?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/shop");
    }
  }

  const cartItemCount = cart?.itemCount ?? 0;
  const wishlistCount = wishlistItems.length;

  return (
    <>
      {/* Announcement Bar */}
      <div className="border-b border-[#1D4E3C] bg-[#0D291F] text-[#FAF7EF]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-xs sm:px-6 lg:px-8">
          <p className="font-medium tracking-[0.02em]">
            <span lang="hi" className="text-[#E8D09B]">
              {SITE_CONFIG.brandTaglineHi}
            </span>
          </p>
          <p className="text-[#D6E1DB]">
            Ayurvedic Assistance:{" "}
            <a
              href={buildWhatsAppUrl("Hello SASA Ayurveda, I would like assistance choosing a formulation.")}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#E8D09B] underline-offset-4 hover:underline"
            >
              {SITE_CONFIG.contact.phoneDisplay}
            </a>
          </p>
        </div>
      </div>

      {/* Sticky Storefront Header */}
      <header className="sticky top-0 z-40 border-b border-[#E4DCC8] bg-[#FAF7EF]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6 lg:px-8">
          <div className="shrink-0">
            <BrandLogo />
          </div>

          {/* Primary Desktop Navigation */}
          <nav aria-label="Primary" className="hidden xl:block">
            <ul className="flex items-center gap-1">
              {SITE_CONFIG.navigation.map((item) => {
                const isCurrent =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href ||
                      (item.href === "/shop" && pathname.startsWith("/categories/"));
                return (
                  <li key={item.label} className="shrink-0">
                    <Link
                      href={item.href}
                      aria-current={isCurrent ? "page" : undefined}
                      className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-[4px] px-3 py-2 text-[0.875rem] font-medium transition-colors ${
                        isCurrent
                          ? "text-[#12372A] underline decoration-[#C6A15B] decoration-2 underline-offset-8"
                          : "text-[#202820] hover:bg-[#F2ECE0] hover:text-[#12372A]"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Right Action Cluster: Search, Account, Wishlist, Cart, Mobile Menu */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {/* Desktop Search */}
            <search className="hidden lg:block">
              <form
                onSubmit={handleSearchSubmit}
                className="relative flex items-center"
                aria-label="Product catalogue search"
              >
                <label htmlFor={desktopSearchId} className="visually-hidden">
                  Search Ayurvedic formulations
                </label>
                <input
                  id={desktopSearchId}
                  name="q"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search formulations…"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="h-10 w-44 xl:w-52 rounded-[6px] border border-[#C8BEA4] bg-white pl-3 pr-9 text-sm text-[#202820] placeholder:text-[#5F685F] focus:border-[#12372A]"
                />
                <button
                  type="submit"
                  aria-label="Submit search"
                  className="absolute right-1 inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#12372A] hover:bg-[#F2ECE0] cursor-pointer"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </search>

            {/* Account Link */}
            <Link
              href={user ? "/account" : "/login"}
              aria-label={user ? `My Account (${user.name})` : "Sign in to your account"}
              data-testid="header-account-link"
              className="inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-[6px] text-[#202820] hover:bg-[#F2ECE0] hover:text-[#12372A]"
            >
              {user ? (
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#12372A] text-xs font-semibold text-[#FAF7EF]">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
              ) : (
                <User className="h-5 w-5" aria-hidden="true" />
              )}
            </Link>

            {/* Wishlist Link */}
            <Link
              href="/wishlist"
              aria-label={`Saved wishlist${wishlistCount > 0 ? `, ${wishlistCount} items` : ""}`}
              className="relative hidden sm:inline-flex h-11 w-11 items-center justify-center rounded-[6px] text-[#202820] hover:bg-[#F2ECE0] hover:text-[#12372A]"
            >
              <Heart className="h-5 w-5" aria-hidden="true" />
              {wishlistCount > 0 && (
                <span
                  data-testid="header-wishlist-count"
                  className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#12372A] px-1 text-[10px] font-semibold text-[#FAF7EF]"
                >
                  {wishlistCount}
                </span>
              )}
            </Link>

            {/* Cart Trigger */}
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              data-testid="header-cart-button"
              aria-label={`Shopping bag, ${cartItemCount} ${cartItemCount === 1 ? "item" : "items"}`}
              className="relative inline-flex h-10 min-w-10 sm:h-11 sm:min-w-11 items-center justify-center gap-1.5 rounded-[6px] border border-[#C8BEA4] bg-white px-2.5 text-[#12372A] hover:border-[#12372A] hover:bg-[#F2ECE0] cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              <span
                data-testid="header-cart-count"
                className="text-xs font-semibold tabular-nums"
                aria-hidden="true"
              >
                {cartItemCount}
              </span>
            </button>

            {/* Mobile & Tablet Menu Trigger */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              className="inline-flex xl:hidden h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-[6px] border border-[#C8BEA4] bg-white text-[#202820] hover:bg-[#F2ECE0] cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Native <dialog> Mobile/Tablet Navigation Drawer */}
      <dialog
        ref={drawerRef}
        id="mobile-nav-drawer"
        aria-label="Site navigation menu"
        className="sasa-drawer-dialog"
        onClick={(e) => {
          if (e.target === drawerRef.current) {
            setDrawerOpen(false);
          }
        }}
      >
        <div className="flex h-full w-[min(88vw,22rem)] flex-col bg-[#FAF7EF] text-[#202820] shadow-[0_20px_44px_rgba(13,41,31,0.34)]">
          <div className="flex items-center justify-between border-b border-[#E4DCC8] bg-white px-4 py-3.5">
            <BrandLogo compact />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] text-[#202820] hover:bg-[#F2ECE0] cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="border-b border-[#E4DCC8] px-4 py-3.5">
            <search>
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <label htmlFor={mobileSearchId} className="visually-hidden">
                  Search Ayurvedic formulations
                </label>
                <input
                  id={mobileSearchId}
                  name="q"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search formulations…"
                  className="min-h-11 flex-1 rounded-[6px] border border-[#6F776E] bg-white px-3 text-base text-[#202820]"
                />
                <Button type="submit" variant="primary" size="sm" aria-label="Search">
                  <Search className="h-4 w-4" aria-hidden="true" />
                </Button>
              </form>
            </search>
          </div>

          <nav aria-label="Mobile primary" className="flex-1 overflow-y-auto px-3 py-3">
            <ul className="space-y-1">
              {SITE_CONFIG.navigation.map((item) => {
                const isCurrent = item.href === pathname;
                return (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex min-h-11 items-center justify-between rounded-[6px] px-3 py-2 text-sm font-medium ${
                        isCurrent
                          ? "bg-[#12372A] text-[#FAF7EF]"
                          : "text-[#202820] hover:bg-[#F2ECE0]"
                      }`}
                    >
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 border-t border-[#E4DCC8] pt-4 space-y-1">
              <Link
                href={user ? "/account" : "/login"}
                onClick={() => setDrawerOpen(false)}
                className="flex min-h-11 w-full items-center justify-between rounded-[6px] px-3 text-sm font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <User className="h-4 w-4 text-[#12372A]" aria-hidden="true" />
                  {user ? `My Account (${user.name})` : "Sign In / Register"}
                </span>
              </Link>
              <Link
                href="/cart"
                onClick={() => setDrawerOpen(false)}
                className="flex min-h-11 w-full items-center justify-between rounded-[6px] px-3 text-sm font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <ShoppingBag className="h-4 w-4 text-[#12372A]" aria-hidden="true" />
                  Shopping Bag
                </span>
                <span className="text-xs font-semibold text-[#12372A]">{cartItemCount}</span>
              </Link>
              <Link
                href="/wishlist"
                onClick={() => setDrawerOpen(false)}
                className="flex min-h-11 w-full items-center justify-between rounded-[6px] px-3 text-sm font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Heart className="h-4 w-4 text-[#12372A]" aria-hidden="true" />
                  Saved Wishlist
                </span>
                {wishlistCount > 0 && (
                  <span className="text-xs font-semibold text-[#12372A]">
                    {wishlistCount}
                  </span>
                )}
              </Link>
            </div>
          </nav>

          <div className="border-t border-[#E4DCC8] bg-white p-4">
            <ButtonLink
              href={buildWhatsAppUrl("Hello SASA Ayurveda, I have an enquiry.")}
              external
              variant="secondary"
              size="md"
              className="w-full"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Chat on WhatsApp
            </ButtonLink>
          </div>
        </div>
      </dialog>
    </>
  );
}
