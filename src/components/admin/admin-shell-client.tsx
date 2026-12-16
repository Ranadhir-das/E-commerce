"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderTree,
  History,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareQuote,
  Newspaper,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Users,
  X,
  HelpCircle,
} from "lucide-react";
import { AccessibleDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { PublicUser } from "@/types/auth";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
}

interface NavGroup {
  heading: string;
  items: readonly NavItem[];
}

const ADMIN_NAV_GROUPS: readonly NavGroup[] = [
  {
    heading: "Overview",
    items: [
      { label: "Dashboard", href: "/admin", icon: LayoutDashboard, exact: true },
      { label: "Orders", href: "/admin/orders", icon: ShoppingCart },
      { label: "Sales Reports", href: "/admin/reports", icon: BarChart3 },
    ],
  },
  {
    heading: "Catalogue",
    items: [
      { label: "Products", href: "/admin/products", icon: Package },
      { label: "Categories", href: "/admin/categories", icon: FolderTree },
      { label: "Media Library", href: "/admin/media", icon: ImageIcon },
    ],
  },
  {
    heading: "Inventory & Promotions",
    items: [
      { label: "Inventory", href: "/admin/inventory", icon: Boxes },
      { label: "Coupons", href: "/admin/coupons", icon: Tag },
    ],
  },
  {
    heading: "Customers",
    items: [
      { label: "Customer Directory", href: "/admin/customers", icon: Users },
      { label: "Product Reviews", href: "/admin/reviews", icon: Star },
    ],
  },
  {
    heading: "Website Content",
    items: [
      { label: "CMS Pages", href: "/admin/cms/pages", icon: FileText },
      { label: "Banners", href: "/admin/cms/banners", icon: Sparkles },
      { label: "Wellness Blog", href: "/admin/cms/blog", icon: Newspaper },
      { label: "FAQs", href: "/admin/cms/faqs", icon: HelpCircle },
      { label: "Testimonials", href: "/admin/cms/testimonials", icon: MessageSquareQuote },
    ],
  },
  {
    heading: "Enquiries",
    items: [{ label: "Enquiries Inbox", href: "/admin/enquiries", icon: Inbox }],
  },
  {
    heading: "Settings",
    items: [{ label: "Store Settings", href: "/admin/settings", icon: Settings }],
  },
  {
    heading: "Audit History",
    items: [{ label: "Audit Logs", href: "/admin/audit-logs", icon: History }],
  },
];

const SEGMENT_LABELS: Record<string, string> = {
  admin: "Dashboard",
  orders: "Orders",
  reports: "Sales Reports",
  reviews: "Product Reviews",
  products: "Products",
  new: "Add Product",
  edit: "Edit Product",
  categories: "Categories",
  media: "Media Library",
  inventory: "Inventory",
  coupons: "Coupons",
  customers: "Customers",
  cms: "Website Content",
  pages: "CMS Pages",
  banners: "Banners",
  blog: "Wellness Blog",
  faqs: "FAQs",
  testimonials: "Testimonials",
  enquiries: "Enquiries Inbox",
  settings: "Store Settings",
  "audit-logs": "Audit Logs",
};

function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AdminConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  confirmVariant = "danger",
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  confirmVariant?: "danger" | "primary";
  loading?: boolean;
}) {
  return (
    <AccessibleDialog open={open} onClose={onClose} title={title} description={description}>
      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={onClose}
          disabled={loading}
          autoFocus
        >
          Cancel
        </Button>
        <Button
          variant={confirmVariant}
          size="sm"
          onClick={onConfirm}
          loading={loading}
        >
          {confirmLabel}
        </Button>
      </div>
    </AccessibleDialog>
  );
}

export function AdminShellClient({
  admin,
  children,
}: {
  admin: PublicUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const mobileDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;
    if (mobileMenuOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileMenuOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileMenuOpen]);

  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;
    const handleClose = () => setMobileMenuOpen(false);
    const handleClick = (event: MouseEvent) => {
      if (event.target === dialog) {
        dialog.close();
      }
    };
    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("click", handleClick);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("click", handleClick);
    };
  }, []);

  const breadcrumbs = useMemo(() => {
    const raw = pathname.split("/").filter(Boolean);
    const items: Array<{ label: string; href?: string }> = [];
    let acc = "";
    for (let i = 0; i < raw.length; i += 1) {
      const seg = raw[i];
      if (!seg) continue;
      acc += `/${seg}`;
      // Skip raw UUID segments from visual breadcrumbs
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(seg)) {
        continue;
      }
      const label = SEGMENT_LABELS[seg] ?? seg;
      const isLast = i === raw.length - 1;
      items.push({
        label,
        href: isLast || seg === "cms" ? undefined : acc,
      });
    }
    return items;
  }, [pathname]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  }

  function renderNavList(compact: boolean, onSelect?: () => void) {
    return (
      <nav aria-label="Administration sections" className="space-y-4 px-3 py-4">
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            {!compact && (
              <p className="mb-1.5 px-2.5 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-[#C6A15B]">
                {group.heading}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isNavItemActive(pathname, item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onSelect}
                      aria-current={active ? "page" : undefined}
                      title={compact ? item.label : undefined}
                      className={`flex min-h-10 items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-sm font-medium transition-colors ${
                        active
                          ? "border-l-2 border-[#C6A15B] bg-[#1E4E3B] text-[#FAF7EF]"
                          : "text-[#D4E0DA] hover:bg-[#1A4434] hover:text-white"
                      } ${compact ? "justify-center px-2" : ""}`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!compact && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7EF] text-[#202820] lg:flex">
      <a href="#admin-main-content" className="skip-link visually-hidden">
        Skip to administration content
      </a>

      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-[#1F4A38] bg-[#12372A] text-[#FAF7EF] transition-[width] duration-200 lg:flex ${
          sidebarCollapsed ? "w-[76px]" : "w-[260px]"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#1F4A38] px-4">
          {!sidebarCollapsed && (
            <Link href="/admin" className="min-w-0">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.18em] text-[#E6CB8E]">
                SASA Ayurveda
              </p>
              <p className="truncate font-serif text-base font-semibold text-[#FAF7EF]">
                Admin Console
              </p>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-[#D4E0DA] hover:bg-[#1A4434] hover:text-white cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">{renderNavList(sidebarCollapsed)}</div>

        <div className="border-t border-[#1F4A38] p-3">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className={`flex min-h-10 items-center gap-2 rounded-[6px] px-2.5 text-xs font-medium text-[#E6CB8E] hover:bg-[#1A4434] ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && <span>View Public Storefront</span>}
          </Link>
        </div>
      </aside>

      {/* Mobile Navigation Drawer (<dialog>) */}
      <dialog
        ref={mobileDialogRef}
        aria-label="Administration navigation menu"
        data-testid="admin-mobile-drawer"
        className="m-0 h-dvh max-h-dvh w-[min(86vw,300px)] border-r border-[#1F4A38] bg-[#12372A] p-0 text-[#FAF7EF] shadow-2xl backdrop:bg-[#0D291F]/65"
      >
        <div className="flex h-16 items-center justify-between border-b border-[#1F4A38] px-4">
          <div>
            <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.18em] text-[#E6CB8E]">
              SASA Ayurveda
            </p>
            <p className="font-serif text-base font-semibold text-[#FAF7EF]">Admin Console</p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close administration menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] text-[#FAF7EF] hover:bg-[#1A4434] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="h-[calc(100dvh-4rem)] overflow-y-auto pb-8">
          {renderNavList(false, () => setMobileMenuOpen(false))}
          <div className="mx-3 mt-2 border-t border-[#1F4A38] pt-3 space-y-2">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-10 items-center gap-2 rounded-[6px] px-2.5 text-xs font-medium text-[#E6CB8E] hover:bg-[#1A4434]"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              View Public Storefront
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex min-h-10 w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs font-medium text-[#FAD4D4] hover:bg-[#1A4434] cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {loggingOut ? "Signing out…" : "Sign Out"}
            </button>
          </div>
        </div>
      </dialog>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E4DCC8] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open administration menu"
              data-testid="admin-mobile-menu-btn"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border border-[#DFD5BC] bg-[#FAF7EF] text-[#12372A] hover:bg-[#F2ECE0] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="flex items-center gap-1.5 overflow-hidden text-xs sm:text-sm">
                {breadcrumbs.map((crumb, idx) => (
                  <li key={`${crumb.label}-${idx}`} className="flex min-w-0 items-center gap-1.5">
                    {idx > 0 && (
                      <ChevronRight
                        className="h-3.5 w-3.5 shrink-0 text-[#8F968E]"
                        aria-hidden="true"
                      />
                    )}
                    {crumb.href ? (
                      <Link
                        href={crumb.href}
                        className="truncate text-[#4F584F] hover:text-[#12372A] hover:underline"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="truncate font-semibold text-[#12372A]">{crumb.label}</span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-2 rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] px-3 py-1.5 sm:flex">
              <ShieldCheck className="h-4 w-4 text-[#12372A]" aria-hidden="true" />
              <div className="leading-tight">
                <p className="text-xs font-semibold text-[#202820]">{admin.name}</p>
                <p className="text-[0.6875rem] text-[#525951]">Administrator</p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleLogout}
              loading={loggingOut}
              data-testid="admin-logout-btn"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </header>

        <main id="admin-main-content" tabIndex={-1} className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
