import { failPayment } from "@/lib/payment/online";
import { readForm, seeOther } from "@/lib/payment/callback";

export async function POST(req: Request) {
  const f = await readForm(req);
  const n = await failPayment(f.tran_id ?? "", f, false);
  return seeOther(n ? `/order/pay/${encodeURIComponent(n)}?status=failed` : "/track-order");
}
