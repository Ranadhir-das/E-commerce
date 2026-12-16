import { apiOk, handleApiError } from "@/server/services/http";
import { defaultPaymentService } from "@/server/services/payment.service";

export const dynamic = "force-dynamic";

/**
 * Dedicated signed Razorpay webhook endpoint.
 * - Reads EXACT raw UTF-8 body for HMAC-SHA256 verification.
 * - Does NOT require browser session cookies or browser Origin CSRF headers.
 * - Enforces persistent provider_event_id deduplication.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature");
    const eventIdHeader = request.headers.get("x-razorpay-event-id");

    const result = await defaultPaymentService.processRazorpayWebhook({
      rawBody,
      signature,
      eventIdHeader,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
