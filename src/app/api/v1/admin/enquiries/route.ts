import { z } from "zod";
import { requireAdminRequest } from "@/server/auth/admin-guard";
import { defaultAdminEnquiriesService } from "@/server/services/admin-enquiries.service";
import { apiOk, handleApiError } from "@/server/services/http";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  enquiryType: z
    .enum(["GENERAL", "DEALERSHIP", "NETWORK_MARKETING", "CAREER"])
    .optional(),
  status: z.enum(["NEW", "IN_PROGRESS", "RESPONDED", "CLOSED"]).optional(),
  from: z.string().trim().max(40).optional(),
  to: z.string().trim().max(40).optional(),
});

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const query = querySchema.parse({
      page: url.searchParams.get("page") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
      q: url.searchParams.get("q") ?? undefined,
      enquiryType: url.searchParams.get("enquiryType") || undefined,
      status: url.searchParams.get("status") || undefined,
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
    });
    const result = await defaultAdminEnquiriesService.listEnquiries(query);
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
