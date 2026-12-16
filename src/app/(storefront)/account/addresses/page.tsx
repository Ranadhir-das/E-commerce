import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AddressesClient } from "@/components/account/addresses-client";
import { getServerEnv } from "@/config/env";
import { defaultSessionService } from "@/server/auth/session-service";
import { defaultAddressService } from "@/server/services/address.service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export default async function AccountAddressesPage() {
  const cookieStore = await cookies();
  if (!isDatabaseConfigured()) {
    redirect("/login?next=/account/addresses");
  }
  const token = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
  const session = await defaultSessionService.validateSessionToken(token);
  if (!session) {
    redirect("/login?next=/account/addresses");
  }

  const addresses = await defaultAddressService.listAddresses(session.user.id);
  return <AddressesClient initialAddresses={addresses} />;
}
