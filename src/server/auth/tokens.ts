import "server-only";
import crypto from "node:crypto";

/**
 * Generates a cryptographically strong opaque token (default 32 bytes = 256 bits).
 * Raw token is transmitted only once (e.g., HttpOnly cookie or reset link);
 * only its SHA-256 hex digest is persisted in PostgreSQL.
 */
export function generateOpaqueToken(byteLength = 32): string {
  if (!Number.isInteger(byteLength) || byteLength < 32) {
    throw new RangeError("Opaque token entropy must be at least 32 bytes (256 bits).");
  }
  return crypto.randomBytes(byteLength).toString("base64url");
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function hashIpAddress(ip: string): string {
  return crypto.createHash("sha256").update(`ip:${ip}`, "utf8").digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return crypto.timingSafeEqual(bufA, bufB);
}
