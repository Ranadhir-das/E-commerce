import { z } from "zod";
import {
  requireAdminMutation,
  requireAdminRequest,
} from "@/server/auth/admin-guard";
import { defaultAdminContentService } from "@/server/services/admin-content.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { adminBlogPostSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid("Invalid blog article identifier.");

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdminRequest(request);
    const { id } = await context.params;
    const validId = idSchema.parse(id);
    const post = await defaultAdminContentService.getBlogPostById(validId);
    const response = apiOk({ post });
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
    const input = adminBlogPostSchema.parse(body);
    const post = await defaultAdminContentService.updateBlogPost(
      admin,
      validId,
      input,
    );
    const response = apiOk({ post });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const validId = idSchema.parse(id);
    const post = await defaultAdminContentService.archiveBlogPost(
      admin,
      validId,
    );
    const response = apiOk({ post });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
