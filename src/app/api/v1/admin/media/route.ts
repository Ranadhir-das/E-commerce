import {
  requireAdminMutation,
  requireAdminRequest,
} from "@/server/auth/admin-guard";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import {
  defaultMediaService,
  MAX_MEDIA_UPLOAD_BYTES,
} from "@/server/services/media.service";
import { adminPaginationQuerySchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const query = adminPaginationQuerySchema.parse({
      page: url.searchParams.get("page") ?? undefined,
      limit: url.searchParams.get("limit") ?? "24",
      q: url.searchParams.get("q") ?? undefined,
    });
    const result = await defaultMediaService.listAssets(query);
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminMutation(request);

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const parsedLen = Number.parseInt(contentLengthHeader, 10);
      if (!Number.isNaN(parsedLen) && parsedLen > MAX_MEDIA_UPLOAD_BYTES + 65_536) {
        return apiError(
          413,
          "FILE_TOO_LARGE",
          "Image exceeds the maximum allowed size of 5 MB.",
        );
      }
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return apiError(
        400,
        "INVALID_MULTIPART",
        "Request must be multipart/form-data containing an image file.",
      );
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return apiError(422, "MISSING_FILE", "Select an image file to upload.");
    }

    if (fileEntry.size > MAX_MEDIA_UPLOAD_BYTES) {
      return apiError(
        413,
        "FILE_TOO_LARGE",
        "Image exceeds the maximum allowed size of 5 MB.",
      );
    }

    const altRaw = formData.get("altText");
    const altText = typeof altRaw === "string" ? altRaw : null;
    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const asset = await defaultMediaService.uploadImage(admin, {
      buffer,
      originalFilename: fileEntry.name,
      altText,
    });

    const response = apiOk({ asset }, { status: 201 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
