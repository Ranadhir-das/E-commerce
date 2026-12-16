import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShellClient } from "@/components/admin/admin-shell-client";
import { requireAdminPageSession } from "@/server/auth/admin-guard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Admin Console — SASA Ayurveda",
    template: "%s — Admin Console | SASA Ayurveda",
  },
  robots: { index: false, follow: false },
};

export default async function AdminPanelLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAdminPageSession();
  return <AdminShellClient admin={session.user}>{children}</AdminShellClient>;
}
