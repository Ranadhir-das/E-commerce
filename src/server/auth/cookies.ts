import "server-only";
import { getServerEnv, type ServerEnv } from "@/config/env";

export interface SessionCookieOptions {
  name: string;
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires: Date;
}

export function resolveSessionCookieSecureFlag(env: ServerEnv): boolean {
  if (env.NODE_ENV === "production") {
    return true;
  }
  if (env.APP_URL.startsWith("https://")) {
    return true;
  }
  return !env.ALLOW_INSECURE_LOCAL_HTTP_COOKIE;
}

export function buildSessionCookieOptions(
  expiresAt: Date,
  env: ServerEnv = getServerEnv(),
): SessionCookieOptions {
  return {
    name: env.SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax",
    secure: resolveSessionCookieSecureFlag(env),
    path: "/",
    expires: expiresAt,
  };
}

export function buildExpiredSessionCookieOptions(
  env: ServerEnv = getServerEnv(),
): SessionCookieOptions {
  return buildSessionCookieOptions(new Date(0), env);
}
