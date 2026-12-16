import { resolveClientIp } from "@/server/services/client-ip";
import { defaultEnquiryService } from "@/server/services/enquiry.service";
import { apiError, apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { enquiryCreateSchema } from "@/server/validation/content";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

/**
 * Public write-only endpoint for customer & business enquiries.
 * Reading/listing enquiries is intentionally NOT exposed publicly;
 * admin enquiry management belongs to Gate E under RBAC-protected `/api/v1/admin/*`.
 */
export async function POST(request: Request) {
  try {
    assertTrustedMutationOrigin(request);
    if (!isDatabaseConfigured()) {
      return apiError(503, "DATABASE_UNAVAILABLE", "Database is not configured.");
    }

    const body = await parseJsonBody(request);
    const input = enquiryCreateSchema.parse(body);
    const ipAddress = resolveClientIp(request);

    const submission = await defaultEnquiryService.submitEnquiry(input, {
      ipAddress,
    });

    const response = apiOk(submission, { status: 201 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
