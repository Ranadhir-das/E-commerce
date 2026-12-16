import { z } from "zod";
import { requireAdminMutation } from "@/server/auth/admin-guard";
import { defaultAdminCouponsService } from "@/server/services/admin-coupons.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import { adminCouponSchema } from "@/server/validation/admin";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid("Invalid coupon identifier.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminMutation(request);
    const { id } = await context.params;
    const validId = idSchema.parse(id);
    const body = await parseJsonBody(request);
    const input = adminCouponSchema.parse(body);
    const coupon = await defaultAdminCouponsService.updateCoupon(
      admin,
      validId,
      input,
    );
    const response = apiOk({ coupon });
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
    const result = await defaultAdminCouponsService.deleteOrDeactivateCoupon(
      admin,
      validId,
    );
    const response = apiOk(result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
