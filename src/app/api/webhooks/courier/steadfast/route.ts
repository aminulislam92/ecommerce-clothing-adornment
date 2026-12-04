import { timingSafeEqual } from "node:crypto";
import { getIntegrations } from "@/lib/integrations";
import { applyCourierUpdate } from "@/lib/courier";

// Steadfast থেকে ডেলিভারি আপডেট — Authorization: Bearer <সেটিংসের webhook টোকেন>
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function POST(req: Request) {
  const { steadfast } = await getIntegrations();
  if (!steadfast.webhookToken)
    return Response.json({ error: "Webhook token is not configured" }, { status: 500 });
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token || !same(token, steadfast.webhookToken))
    return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  // ডেলিভারি অবস্থা — অন্য ধরনের নোটিফিকেশন (পেমেন্ট ইত্যাদি) শুধু গ্রহণ করা হয়
  const status = body.status ?? body.delivery_status;
  if (status && (body.consignment_id || body.invoice)) {
    await applyCourierUpdate({
      provider: "steadfast",
      consignmentId: body.consignment_id ? String(body.consignment_id) : null,
      invoice: body.invoice ? String(body.invoice) : null,
      status: String(status),
      message: body.tracking_message ? String(body.tracking_message) : null,
    });
  }
  return Response.json({ status: "success" });
}
