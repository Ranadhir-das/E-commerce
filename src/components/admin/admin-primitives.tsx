import type { ReactNode } from "react";
import Link from "next/link";

export interface AdminNavItem {
  label: string;
  href: string;
  active?: boolean;
}

export function AdminShell({
  navItems,
  children,
}: {
  navItems: readonly AdminNavItem[];
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#FBF9F4] text-[#292D28] lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-[#E4DCC8] bg-[#173827] text-[#FBF9F4] lg:border-r lg:border-b-0">
        <div className="border-b border-[#2B5E44] px-5 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E6CB8E]">
            SASA Ayurveda
          </p>
          <p className="mt-0.5 font-serif text-lg font-semibold text-[#FBF9F4]">
            Store Administration
          </p>
        </div>
        <nav aria-label="Admin" className="p-3">
          <ul className="space-y-1">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={`block rounded-[6px] px-3 py-2 text-sm font-medium transition-colors ${
                    item.active
                      ? "bg-[#204A35] text-[#FBF9F4] border-l-2 border-[#C4A05D]"
                      : "text-[#D2DCD6] hover:bg-[#204A35]/60 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <main id="admin-main" className="min-w-0 p-5 sm:p-8">
        {children}
      </main>
    </div>
  );
}

export function AdminPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-[#E4DCC8] pb-4">
      <div>
        <h1 className="text-2xl font-semibold text-[#292D28]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-[#525951]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function AdminStatCard({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="rounded-[6px] border border-[#E4DCC8] bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#525951]">
        {label}
      </p>
      <p className="mt-2 font-serif text-2xl font-semibold text-[#204A35]">{value}</p>
      {note && <p className="mt-1 text-xs text-[#525951]">{note}</p>}
    </div>
  );
}

export function AdminPanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[6px] border border-[#E4DCC8] bg-white">
      <div className="border-b border-[#E4DCC8] bg-[#FBF9F4] px-5 py-3.5">
        <h2 className="text-base font-semibold text-[#292D28]">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}
