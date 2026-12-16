import { assertAuthenticated, getSessionFromRequest } from "@/server/auth/guards";
import { SlidingWindowRateLimiter } from "@/server/auth/rate-limiter";
import { getPrismaClient } from "@/server/db/prisma";
import { resolveClientIp } from "@/server/services/client-ip";
import { DomainError } from "@/server/services/domain-errors";
import { apiOk, handleApiError } from "@/server/services/http";
import {
  assertTrustedMutationOrigin,
  parseJsonBody,
} from "@/server/services/request-context";
import { defaultReviewService } from "@/server/services/review.service";
import { submitReviewSchema } from "@/server/validation/commerce";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const reviewRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 10,
  windowMs: 15 * 60 * 1000,
});

async function resolveProductIdFromParam(slugOrId: string): Promise<string> {
  if (UUID_REGEX.test(slugOrId)) {
    return slugOrId;
  }
  const product = await getPrismaClient().product.findUnique({
    where: { slug: slugOrId },
    select: { id: true },
  });
  if (!product) {
    throw new DomainError(404, "PRODUCT_NOT_FOUND", "Product not found.");
  }
  return product.id;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const productId = await resolveProductIdFromParam(slug);
    const summary = await defaultReviewService.getPublicProductReviews(productId);
    return apiOk(summary);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    assertTrustedMutationOrigin(request);
    const session = assertAuthenticated(await getSessionFromRequest(request));
    const ip = resolveClientIp(request);
    const limit = reviewRateLimiter.consume(`review:${ip}:${session.user.id}`);
    if (!limit.allowed) {
      throw new DomainError(
        429,
        "RATE_LIMITED",
        "Too many review submissions. Please wait a few minutes and try again.",
      );
    }

    const { slug } = await context.params;
    const productId = await resolveProductIdFromParam(slug);
    const body = await parseJsonBody(request);
    const parsed = submitReviewSchema.parse(body);

    const review = await defaultReviewService.submitVerifiedReview(
      session.user.id,
      productId,
      parsed,
    );
    return apiOk(
      {
        review,
        message:
          "Thank you! Your verified-purchase review has been submitted for moderation.",
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
