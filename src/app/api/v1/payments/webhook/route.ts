import { POST as razorpayWebhookPost } from "@/app/api/v1/payments/razorpay/webhook/route";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return razorpayWebhookPost(request);
}
