import crypto from "node:crypto";
import { getServerEnv } from "@/config/env";
import { DomainError } from "@/server/services/domain-errors";
import { apiOk, handleApiError } from "@/server/services/http";
import { defaultReservationExpiryService } from "@/server/services/reservation-expiry.service";

export const dynamic = "force-dynamic";

function verifyBearerSecret(
  authHeader: string | null,
  expectedSecret: string | undefined,
): void {
  if (!expectedSecret || expectedSecret.trim().length < 32) {
    throw new DomainError(
      503,
      "INTERNAL_JOB_SECRET_NOT_CONFIGURED",
      "Internal job secret is not configured in this environment.",
    );
  }
  const match = authHeader?.match(/^Bearer\s+(.+)$/i);
  const supplied = match?.[1]?.trim() ?? "";
  if (!supplied) {
    throw new DomainError(401, "UNAUTHORIZED", "Missing Bearer token.");
  }
  const a = Buffer.from(supplied, "utf8");
  const b = Buffer.from(expectedSecret.trim(), "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new DomainError(401, "UNAUTHORIZED", "Invalid Bearer token.");
  }
}

export async function POST(request: Request) {
  try {
    const env = getServerEnv();
    verifyBearerSecret(
      request.headers.get("authorization"),
      env.INTERNAL_JOB_SECRET,
    );

    const report = await defaultReservationExpiryService.expireStaleReservations({
      batchSize: 100,
    });
    return apiOk(report);
  } catch (error) {
    return handleApiError(error);
  }
}
