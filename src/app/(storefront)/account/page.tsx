import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AccountOverviewClient } from "@/components/account/account-overview-client";
import { getServerEnv } from "@/config/env";
import { defaultSessionService } from "@/server/auth/session-service";
import { defaultAccountService } from "@/server/services/account.service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const cookieStore = await cookies();
  if (!isDatabaseConfigured()) {
    redirect("/login?next=/account");
  }
  const token = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
  const session = await defaultSessionService.validateSessionToken(token);
  if (!session) {
    redirect("/login?next=/account");
  }

  const profile = await defaultAccountService.getProfile(session.user.id);
  return <AccountOverviewClient initialProfile={profile} />;
}
