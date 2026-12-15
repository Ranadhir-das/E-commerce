"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
import { AccessibleDialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { buildWhatsAppUrl, SITE_CONFIG } from "@/config/site";

type PreviewFeature = "search" | "account" | "wishlist" | "cart" | null;

const PREVIEW_COPY: Record<
  Exclude<PreviewFeature, null>,
  { title: string; gate: string; body: string }
> = {
  search: {
    title: "Catalogue Search — Scheduled for Gate C",
    gate: "Gate C (FR-02)",
    body: "Live database-backed product search, category/subcategory filtering, price sorting, and stock availability views will be activated in Gate C once the storefront catalogue module is implemented.",
  },
  account: {
    title: "Customer Account Portal — Scheduled for Gate D",
    gate: "Gate D (FR-09 to FR-13)",
    body: "Customer registration, login, password reset, saved shipping addresses, order history, tracking, and invoice downloads are built upon the Gate B authentication foundation and will launch in Gate D & Gate F.",
  },
  wishlist: {
    title: "Saved Wishlist — Scheduled for Gate C",
    gate: "Gate C (FR-05)",
    body: "Saving favourite Ayurvedic formulations and moving items directly to your shopping cart will be enabled with the persistent storefront cart module in Gate C.",
  },
  cart: {
    title: "Shopping Cart — Scheduled for Gate C",
    gate: "Gate C (FR-05)",
    body: "Anonymous cookie-backed cart persistence, authenticated cart merge, coupon validation, and server-calculated totals will be enabled in Gate C, followed by Razorpay & COD checkout in Gate F.",
  },
};

export function StorefrontHeader() {
  const pathname = usePathname();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activePreview, setActivePreview] = useState<PreviewFeature>(null);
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
    setDrawerOpen(false);
    setActivePreview("search");
  }

  return (
    <>
      {/* 1. Announcement Bar */}
      <div className="bg-[#204A35] text-[#FBF9F4] border-b border-[#2B5E44]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-xs sm:px-6 lg:px-8">
          <p className="font-medium tracking-[0.02em]">
            <span lang="hi" className="text-[#E6CB8E]">
              आयुर्वेदिक स्वास्थ्य
            </span>
            <span className="mx-2 text-[#83965F]" aria-hidden="true">
              |
            </span>
            Direct WhatsApp Support: {SITE_CONFIG.contact.phoneDisplay}
          </p>
          <p className="text-[#D2DCD6]">
            Gate B Design Preview · Storefront catalogue &amp; checkout activate in Gates C–F
          </p>
        </div>
      </div>

      {/* 2. Sticky Responsive Header & Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#E4DCC8] bg-[#FBF9F4]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6 lg:px-8">
          {/* 3. Brand Logo Placement */}
          <div className="shrink-0">
            <BrandLogo />
          </div>

          {/* Primary Desktop Navigation */}
          <nav aria-label="Primary" className="hidden xl:block">
            <ul className="flex items-center gap-0.5">
              {SITE_CONFIG.navigation.map((item) => {
                const isCurrent = item.href === pathname;
                return (
                  <li key={item.label} className="shrink-0">
                    <Link
                      href={item.href}
                      aria-current={isCurrent ? "page" : undefined}
                      className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-[4px] px-2.5 py-2 text-[0.875rem] font-medium transition-colors ${
                        isCurrent
                          ? "text-[#204A35] underline decoration-[#C4A05D] decoration-2 underline-offset-8"
                          : "text-[#292D28] hover:bg-[#F4EFDF] hover:text-[#204A35]"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Right Controls: Search (Desktop), Account, Wishlist, Cart, Mobile Menu */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {/* 4. Search Control (Desktop/Laptop) */}
            <search className="hidden lg:block">
              <form
                onSubmit={handleSearchSubmit}
                className="relative flex items-center"
                aria-label="Product catalogue search"
              >
                <label htmlFor={desktopSearchId} className="visually-hidden">
                  Search Ayurvedic products
                </label>
                <input
                  id={desktopSearchId}
                  name="q"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search…"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="h-10 w-40 xl:w-44 rounded-[6px] border border-[#C8BEA4] bg-white pl-3 pr-9 text-sm text-[#292D28] placeholder:text-[#666E65] focus:border-[#204A35]"
                />
                <button
                  type="submit"
                  aria-label="Submit search"
                  className="absolute right-1 inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#204A35] hover:bg-[#F4EFDF] cursor-pointer"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </search>

            {/* 5. Account Icon */}
            <button
              type="button"
              onClick={() => setActivePreview("account")}
              aria-label="Customer account (Gate D preview)"
              className="inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-[6px] text-[#292D28] hover:bg-[#F4EFDF] hover:text-[#204A35] cursor-pointer"
            >
              <User className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* 6. Wishlist Icon */}
            <button
              type="button"
              onClick={() => setActivePreview("wishlist")}
              aria-label="Saved wishlist (Gate C preview)"
              className="hidden sm:inline-flex h-11 w-11 items-center justify-center rounded-[6px] text-[#292D28] hover:bg-[#F4EFDF] hover:text-[#204A35] cursor-pointer"
            >
              <Heart className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* 7. Cart Icon */}
            <button
              type="button"
              onClick={() => setActivePreview("cart")}
              aria-label="Shopping cart, 0 items (Gate C preview)"
              className="relative inline-flex h-10 min-w-10 sm:h-11 sm:min-w-11 items-center justify-center gap-1 rounded-[6px] border border-[#E4DCC8] bg-white px-2 sm:px-2.5 text-[#204A35] hover:bg-[#F4EFDF] cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              <span className="text-xs font-semibold tabular-nums" aria-hidden="true">
                0
              </span>
            </button>

            {/* Mobile & Tablet Menu Trigger */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              className="inline-flex xl:hidden h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-[6px] border border-[#E4DCC8] bg-white text-[#292D28] hover:bg-[#F4EFDF] cursor-pointer"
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
        <div className="flex h-full w-[min(88vw,22rem)] flex-col bg-[#FBF9F4] text-[#292D28] shadow-[0_16px_36px_rgba(23,56,39,0.3)]">
          <div className="flex items-center justify-between border-b border-[#E4DCC8] bg-white px-4 py-3.5">
            <BrandLogo compact />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] text-[#292D28] hover:bg-[#F4EFDF] cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Mobile Search */}
          <div className="border-b border-[#E4DCC8] px-4 py-3.5">
            <search>
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <label htmlFor={mobileSearchId} className="visually-hidden">
                  Search Ayurvedic products
                </label>
                <input
                  id={mobileSearchId}
                  name="q"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search formulations…"
                  className="min-h-11 flex-1 rounded-[6px] border border-[#767C74] bg-white px-3 text-base text-[#292D28]"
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
                          ? "bg-[#204A35] text-[#FBF9F4]"
                          : "text-[#292D28] hover:bg-[#F4EFDF]"
                      }`}
                    >
                      <span>{item.label}</span>
                      {"pendingGate" in item && item.pendingGate && (
                        <span
                          className={`text-[0.6875rem] ${
                            isCurrent ? "text-[#E6CB8E]" : "text-[#73571E]"
                          }`}
                        >
                          {item.pendingGate}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 border-t border-[#E4DCC8] pt-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setActivePreview("wishlist");
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-[6px] px-3 text-sm font-medium text-[#292D28] hover:bg-[#F4EFDF] cursor-pointer"
              >
                <Heart className="h-4 w-4 text-[#204A35]" aria-hidden="true" />
                <span>Wishlist (Gate C)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setActivePreview("account");
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-[6px] px-3 text-sm font-medium text-[#292D28] hover:bg-[#F4EFDF] cursor-pointer"
              >
                <User className="h-4 w-4 text-[#204A35]" aria-hidden="true" />
                <span>My Account (Gate D)</span>
              </button>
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

      {/* Transparent Gate-Status Preview Dialog for Pending Interactive Controls */}
      <AccessibleDialog
        open={activePreview !== null}
        onClose={() => setActivePreview(null)}
        title={activePreview ? PREVIEW_COPY[activePreview].title : ""}
      >
        {activePreview && (
          <div className="space-y-4">
            <Badge tone="gold">{PREVIEW_COPY[activePreview].gate}</Badge>
            {activePreview === "search" && searchQuery.trim() && (
              <p className="text-sm text-[#292D28]">
                Search term entered:{" "}
                <strong className="font-semibold">&ldquo;{searchQuery.trim()}&rdquo;</strong>
              </p>
            )}
            <p className="text-sm leading-relaxed text-[#525951]">
              {PREVIEW_COPY[activePreview].body}
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="primary" size="sm" onClick={() => setActivePreview(null)}>
                Continue Preview
              </Button>
            </div>
          </div>
        )}
      </AccessibleDialog>
    </>
  );
}
