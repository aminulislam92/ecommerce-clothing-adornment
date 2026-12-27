import { confirmPayment } from "@/lib/payment/online";
import { readForm, seeOther } from "@/lib/payment/callback";

// কাস্টমারের ব্রাউজার পেমেন্ট শেষে এখানে আসে — POST-এর তথ্য বিশ্বাস না করে Validation API দিয়ে যাচাই
export async function POST(req: Request) {
  const f = await readForm(req);
  const r = await confirmPayment(f.tran_id ?? "", f.val_id ?? "");
  if (r.ok) return seeOther(`/order/success/${encodeURIComponent(r.orderNumber)}`);
  if (r.orderNumber)
    return seeOther(`/order/pay/${encodeURIComponent(r.orderNumber)}?status=failed`);
  return seeOther("/track-order");
}
