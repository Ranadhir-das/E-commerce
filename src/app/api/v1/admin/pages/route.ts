import { z } from "zod";
import {
  requireAdminMutation,
  requireAdminRequest,
} from "@/server/auth/admin-guard";
import { defaultAdminContentService } from "@/server/services/admin-content.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { adminCmsPageSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
  q: z.string().trim().max(120).optional(),
});

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const query = querySchema.parse({
      status: url.searchParams.get("status") || undefined,
      q: url.searchParams.get("q") ?? undefined,
    });
    const pages = await defaultAdminContentService.listPages(query);
    const response = apiOk({ pages });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminMutation(request);
    const body = await parseJsonBody(request);
    const input = adminCmsPageSchema.parse(body);
    const page = await defaultAdminContentService.createPage(admin, input);
    const response = apiOk({ page }, { status: 201 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
