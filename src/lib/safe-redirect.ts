/**
 * Strictly validates post-authentication redirect paths to prevent open redirects.
 * Allows ONLY relative single-slash internal paths (e.g., `/account`, `/cart`, `/products/x?a=1`).
 * Rejects protocol-relative URLs (`//evil.com`), backslashes (`/\evil.com`), full external URLs,
 * control characters, and redirects back into auth-loop routes.
 */
export function sanitizeSafeRedirectPath(
  rawNext: string | null | undefined,
  fallback = "/account",
): string {
  if (!rawNext || typeof rawNext !== "string") {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (!trimmed || trimmed.length > 512) {
    return fallback;
  }

  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) {
    return fallback;
  }

  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }

  // Ensure URL parser cannot reinterpret this as a remote origin
  try {
    const parsed = new URL(trimmed, "https://internal.sasa.local");
    if (parsed.origin !== "https://internal.sasa.local") {
      return fallback;
    }
    const cleanPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    // Prevent auth redirect loops
    if (
      cleanPath === "/login" ||
      cleanPath.startsWith("/login?") ||
      cleanPath === "/register" ||
      cleanPath.startsWith("/register?") ||
      cleanPath === "/reset-password" ||
      cleanPath.startsWith("/reset-password?")
    ) {
      return fallback;
    }
    return cleanPath;
  } catch {
    return fallback;
  }
}
