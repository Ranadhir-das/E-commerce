import type { ReactNode } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AccountNavSidebar } from "@/components/account/account-nav-sidebar";
import { PageContainer, SectionBand } from "@/components/ui/container";
import { getServerEnv } from "@/config/env";
import { defaultSessionService } from "@/server/auth/session-service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Account — SASA Ayurveda",
  robots: { index: false, follow: false },
};

export default async function AccountLayout({
  children,
}: {
  children: ReactNode;
}) {
  let userName = "";
  let userEmail = "";
  let authenticated = false;

  try {
    const cookieStore = await cookies();
    if (isDatabaseConfigured()) {
      const token = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
      if (token) {
        const session = await defaultSessionService.validateSessionToken(token);
        if (session) {
          authenticated = true;
          userName = session.user.name;
          userEmail = session.user.email;
        }
      }
    }
  } catch {
    authenticated = false;
  }

  if (!authenticated) {
    redirect("/login?next=/account");
  }

  return (
    <div>
      <section className="border-b border-[#C6A15B]/35 bg-[#12372A] py-8 text-[#FAF7EF] sm:py-10">
        <PageContainer>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E8D09B]">
            Customer Account
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#FAF7EF]">
            Namaste, {userName}
          </h1>
          <p className="mt-1 text-sm text-[#D6E1DB]">{userEmail}</p>
        </PageContainer>
      </section>

      <SectionBand tone="ivory" className="py-8 sm:py-12">
        <PageContainer>
          <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
            <aside className="lg:col-span-3">
              <AccountNavSidebar />
            </aside>
            <div className="lg:col-span-9">{children}</div>
          </div>
        </PageContainer>
      </SectionBand>
    </div>
  );
}
