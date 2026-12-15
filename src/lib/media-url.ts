/**
 * Validates and sanitizes product/category media URLs to prevent XSS via
 * javascript:, data:, vbscript:, or protocol-relative URL injection.
 */
export const FALLBACK_PRODUCT_IMAGE_URL =
  "/images/catalogue/amber-apothecary-bottle.svg";

export function isSafeMediaUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== "string") {
    return false;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) {
    return false;
  }

  // Allow safe root-relative paths (e.g. /images/..., /api/v1/media/...)
  // Disallow protocol-relative "//evil.example" and backslash tricks
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("\\")) {
      return false;
    }
    return true;
  }

  // Allow explicit https:// URLs only (reject http:, javascript:, data:, vbscript:)
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function sanitizeProductImageUrl(
  rawUrl: string | null | undefined,
): string {
  return isSafeMediaUrl(rawUrl) ? rawUrl!.trim() : FALLBACK_PRODUCT_IMAGE_URL;
}
