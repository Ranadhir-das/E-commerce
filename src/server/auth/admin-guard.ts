import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerEnv } from "@/config/env";
import { assertAdmin, getSessionFromRequest } from "@/server/auth/guards";
import {
  AuthError,
  defaultSessionService,
  type SessionService,
} from "@/server/auth/session-service";
import { isDatabaseConfigured } from "@/server/db/prisma";
import { assertTrustedMutationOrigin } from "@/server/services/request-context";
import type { AuthenticatedSession } from "@/types/auth";

/**
 * Centralized server-side RBAC guard for ALL `/api/v1/admin/*` GET handlers.
 * Independently verifies database session validity, ACTIVE status, and ADMIN role.
 */
export async function requireAdminRequest(
  request: Pick<Request, "headers">,
  service: SessionService = defaultSessionService,
): Promise<AuthenticatedSession> {
  if (!isDatabaseConfigured()) {
    throw new AuthError(
      503,
      "DATABASE_UNAVAILABLE",
      "Administration database is not configured in this environment.",
    );
  }
  const session = await getSessionFromRequest(request, service);
  return assertAdmin(session);
}

/**
 * Centralized server-side CSRF + RBAC guard for ALL mutating `/api/v1/admin/*` handlers
 * (POST, PATCH, PUT, DELETE).
 */
export async function requireAdminMutation(
  request: Request,
  service: SessionService = defaultSessionService,
): Promise<AuthenticatedSession> {
  assertTrustedMutationOrigin(request);
  return requireAdminRequest(request, service);
}

/**
 * Resolves the active ADMIN session inside Next.js App Router Server Components
 * without redirecting. Returns null for anonymous, expired, suspended, or CUSTOMER sessions.
 */
export async function getAdminPageSessionOrNull(
  service: SessionService = defaultSessionService,
): Promise<AuthenticatedSession | null> {
  try {
    const cookieStore = await cookies();
    if (!isDatabaseConfigured()) {
      return null;
    }
    const rawToken = cookieStore.get(getServerEnv().SESSION_COOKIE_NAME)?.value;
    if (!rawToken) {
      return null;
    }
    const session = await service.validateSessionToken(rawToken);
    if (!session || session.user.role !== "ADMIN" || session.user.status !== "ACTIVE") {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

/**
 * Server-side gate for protected `/admin/**` App Router pages.
 * Redirects unauthenticated or non-admin callers to `/admin/login`.
 */
export async function requireAdminPageSession(
  returnToPath?: string,
): Promise<AuthenticatedSession> {
  const session = await getAdminPageSessionOrNull();
  if (!session) {
    const suffix =
      returnToPath && returnToPath.startsWith("/admin")
        ? `?next=${encodeURIComponent(returnToPath)}`
        : "";
    redirect(`/admin/login${suffix}`);
  }
  return session;
}
