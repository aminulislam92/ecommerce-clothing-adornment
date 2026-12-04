import { timingSafeEqual } from "node:crypto";
import { getIntegrations } from "@/lib/integrations";
import { applyCourierUpdate } from "@/lib/courier";

// পাঠাও webhook — X-PATHAO-Signature হেডারে সেটিংসের webhook secret;
// উত্তরে একই secret "X-Pathao-Merchant-Webhook-Integration-Secret" হেডারে ফেরত দিতে হয়
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function POST(req: Request) {
  const { pathao } = await getIntegrations();
  const secret = pathao.webhookSecret;
  if (!secret) return Response.json({ error: "Webhook secret is not configured" }, { status: 500 });
  const sig = req.headers.get("x-pathao-signature") ?? "";
  if (!sig || !same(sig, secret)) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const event = body?.event ? String(body.event) : "";
  if (
    body &&
    event &&
    event !== "webhook_integration" &&
    (body.consignment_id || body.merchant_order_id)
  ) {
    await applyCourierUpdate({
      provider: "pathao",
      consignmentId: body.consignment_id ? String(body.consignment_id) : null,
      invoice: body.merchant_order_id ? String(body.merchant_order_id) : null,
      status: event,
      message: body.reason ? String(body.reason) : null,
    });
  }
  return new Response(null, {
    status: 202,
    headers: { "X-Pathao-Merchant-Webhook-Integration-Secret": secret },
  });
}
