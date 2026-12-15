import "server-only";
import { getServerEnv } from "@/config/env";
import {
  AuthError,
  defaultSessionService,
  type SessionService,
} from "@/server/auth/session-service";
import type { AuthenticatedSession, UserRole } from "@/types/auth";

export function assertAuthenticated(
  session: AuthenticatedSession | null,
): AuthenticatedSession {
  if (!session) {
    throw new AuthError(
      401,
      "UNAUTHENTICATED",
      "Authentication is required to access this resource.",
    );
  }
  return session;
}

export function assertRole(
  session: AuthenticatedSession | null,
  allowedRoles: readonly UserRole[],
): AuthenticatedSession {
  const active = assertAuthenticated(session);
  if (!allowedRoles.includes(active.user.role)) {
    throw new AuthError(
      403,
      "FORBIDDEN",
      "You do not have permission to perform this action.",
    );
  }
  return active;
}

export function assertAdmin(
  session: AuthenticatedSession | null,
): AuthenticatedSession {
  return assertRole(session, ["ADMIN"]);
}

export function assertResourceOwner(
  session: AuthenticatedSession | null,
  ownerUserId: string,
  options: { allowAdminOverride?: boolean } = {},
): AuthenticatedSession {
  const active = assertAuthenticated(session);
  if (active.user.id === ownerUserId) {
    return active;
  }
  if (options.allowAdminOverride && active.user.role === "ADMIN") {
    return active;
  }
  throw new AuthError(
    403,
    "FORBIDDEN",
    "You do not have permission to access this resource.",
  );
}

export function extractCookieValue(
  cookieHeader: string | null,
  cookieName: string,
): string | null {
  if (!cookieHeader) {
    return null;
  }
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === cookieName) {
      return decodeURIComponent(part.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

export async function getSessionFromRequest(
  request: Pick<Request, "headers">,
  service: SessionService = defaultSessionService,
): Promise<AuthenticatedSession | null> {
  const cookieName = getServerEnv().SESSION_COOKIE_NAME;
  const rawToken = extractCookieValue(request.headers.get("cookie"), cookieName);
  return service.validateSessionToken(rawToken);
}
