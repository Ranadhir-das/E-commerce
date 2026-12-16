import { NextResponse } from "next/server";
import { defaultMediaService } from "@/server/services/media.service";
import { SAFE_MEDIA_STORAGE_KEY_REGEX } from "@/server/storage/media-storage";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ path: string[] }> };

/**
 * Serves locally uploaded WebP media assets after strict storage-key allowlist
 * validation (blocking path traversal, arbitrary files, and non-image responses).
 */
export async function GET(_request: Request, context: RouteContext) {
  const { path: segments } = await context.params;
  if (!Array.isArray(segments) || segments.length !== 3) {
    return NextResponse.json(
      { success: false, error: { code: "NOT_FOUND", message: "Media not found." } },
      { status: 404 },
    );
  }

  const storageKey = segments.join("/");
  if (!SAFE_MEDIA_STORAGE_KEY_REGEX.test(storageKey)) {
    return NextResponse.json(
      { success: false, error: { code: "NOT_FOUND", message: "Media not found." } },
      { status: 404 },
    );
  }

  const buffer = await defaultMediaService.readAssetBuffer(storageKey);
  if (!buffer) {
    return NextResponse.json(
      { success: false, error: { code: "NOT_FOUND", message: "Media not found." } },
      { status: 404 },
    );
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(buffer.length),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
