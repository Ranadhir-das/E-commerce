import { z } from "zod";
import {
  requireAdminMutation,
  requireAdminRequest,
} from "@/server/auth/admin-guard";
import { defaultAdminEnquiriesService } from "@/server/services/admin-enquiries.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { adminEnquiryUpdateSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid("Invalid enquiry identifier.");

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdminRequest(request);
    const { id } = await context.params;
    const validId = idSchema.parse(id);
    const enquiry = await defaultAdminEnquiriesService.getEnquiryById(validId);
    const response = apiOk({ enquiry });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const validId = idSchema.parse(id);
    const body = await parseJsonBody(request);
    const input = adminEnquiryUpdateSchema.parse(body);
    const enquiry = await defaultAdminEnquiriesService.updateEnquiry(
      admin,
      validId,
      {
        status: input.status,
        adminNotes: input.adminNotes ?? null,
      },
    );
    const response = apiOk({ enquiry });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
