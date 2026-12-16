import "server-only";
import { getServerEnv, type ServerEnv } from "@/config/env";

const IP_TOKEN_PATTERN = /^[a-fA-F0-9:.,\s]{3,64}$/;

/**
 * Resolves the caller's IP address safely without trusting client-spoofed
 * X-Forwarded-For / X-Real-IP headers unless TRUST_PROXY_HEADERS is explicitly
 * enabled for a hardened reverse-proxy deployment (e.g., Nginx / Caddy).
 */
export function resolveClientIp(
  request: Pick<Request, "headers">,
  env: Pick<ServerEnv, "TRUST_PROXY_HEADERS"> = getServerEnv(),
): string {
  if (!env.TRUST_PROXY_HEADERS) {
    return "direct";
  }

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first && IP_TOKEN_PATTERN.test(first)) {
      return first.slice(0, 64);
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && IP_TOKEN_PATTERN.test(realIp)) {
    return realIp.slice(0, 64);
  }

  return "direct";
}
