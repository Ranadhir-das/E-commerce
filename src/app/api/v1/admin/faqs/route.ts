import { z } from "zod";
import {
  requireAdminMutation,
  requireAdminRequest,
} from "@/server/auth/admin-guard";
import { defaultAdminContentService } from "@/server/services/admin-content.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { adminFaqSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
});

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const query = querySchema.parse({
      q: url.searchParams.get("q") ?? undefined,
      category: url.searchParams.get("category") ?? undefined,
      status: url.searchParams.get("status") || undefined,
    });
    const faqs = await defaultAdminContentService.listFaqs(query);
    const response = apiOk({ faqs });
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
    const input = adminFaqSchema.parse(body);
    const faq = await defaultAdminContentService.createFaq(admin, input);
    const response = apiOk({ faq }, { status: 201 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
