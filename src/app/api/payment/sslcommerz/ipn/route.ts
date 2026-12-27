import { confirmPayment, failPayment } from "@/lib/payment/online";
import { readForm } from "@/lib/payment/callback";

// SSLCommerz সার্ভার থেকে সরাসরি — কাস্টমার ব্রাউজার বন্ধ করলেও পেমেন্ট রেকর্ড হয়
export async function POST(req: Request) {
  const f = await readForm(req);
  const tranId = f.tran_id ?? "";
  if (!tranId) return new Response("missing tran_id", { status: 400 });
  if (f.status === "VALID" || f.status === "VALIDATED") {
    const r = await confirmPayment(tranId, f.val_id ?? "");
    return Response.json({ received: true, ok: r.ok });
  }
  if (f.status === "FAILED" || f.status === "CANCELLED" || f.status === "EXPIRED")
    await failPayment(tranId, f, f.status === "CANCELLED");
  return Response.json({ received: true });
}
