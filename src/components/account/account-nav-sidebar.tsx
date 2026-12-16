"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Heart, LogOut, MapPin, Package, ShoppingBag, User } from "lucide-react";
import { useStorefront } from "@/components/storefront/storefront-provider";

const ACCOUNT_LINKS = [
  { href: "/account", label: "Profile & Security", icon: User },
  { href: "/account/addresses", label: "Saved Addresses", icon: MapPin },
  { href: "/wishlist", label: "Saved Wishlist", icon: Heart },
  { href: "/cart", label: "Shopping Bag", icon: ShoppingBag },
] as const;

export function AccountNavSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut } = useStorefront();

  async function handleSignOut() {
    await signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <nav
      aria-label="Account navigation"
      className="rounded-[12px] border border-[#E4DCC8] bg-white p-4"
    >
      <ul className="space-y-1">
        {ACCOUNT_LINKS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-[6px] px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#12372A] text-[#FAF7EF]"
                    : "text-[#202820] hover:bg-[#F4EFDF] hover:text-[#12372A]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}

        {/* Transparent non-fabricated Orders notice */}
        <li className="pt-1">
          <div className="flex items-start gap-3 rounded-[6px] border border-dashed border-[#D8CEB6] bg-[#FAF7EF] px-3.5 py-2.5 text-xs text-[#4F584F]">
            <Package className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6A28]" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#202820]">Orders &amp; Tracking</p>
              <p className="mt-0.5 leading-snug">
                Your order history, invoices, and shipment tracking will appear here once online
                checkout launches.
              </p>
            </div>
          </div>
        </li>
      </ul>

      <div className="mt-4 border-t border-[#EFE8D8] pt-3">
        <button
          type="button"
          onClick={handleSignOut}
          className="flex min-h-11 w-full items-center gap-3 rounded-[6px] px-3.5 text-sm font-medium text-[#8F1919] hover:bg-[#FDF0F0] cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </nav>
  );
}
