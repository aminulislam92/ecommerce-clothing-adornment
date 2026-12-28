import { connection, NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { VIEW_LABEL, courierLabel, courierLines, type CourierView } from "@/lib/couriers";

const cell = (v: string | number | null) => {
  if (v === null) return "";
  if (typeof v === "number") return String(Math.round(v * 100) / 100);
  const t = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${t.replace(/"/g, '""')}"`;
};
const day = (d: Date | null) =>
  d ? new Date(d.getTime() + 6 * 3600e3).toISOString().slice(0, 10) : null;

export async function GET(req: NextRequest) {
  await connection();
  const user = await getCurrentUser();
  if (!user || !can(user.role, "couriers:manage"))
    return NextResponse.json({ error: "অনুমতি নেই" }, { status: 403 });
  const courier = (req.nextUrl.searchParams.get("courier") ?? "").slice(0, 40);
  const v = req.nextUrl.searchParams.get("view");
  const view = (Object.keys(VIEW_LABEL) as CourierView[]).find((x) => x === v);
  if (!courier || !view) return NextResponse.json({ error: "ভুল লিংক" }, { status: 400 });
  const rows = await courierLines(courier, view);
  const lines: (string | number | null)[][] = [
    [`${courierLabel(courier)} — ${VIEW_LABEL[view]}`],
    [
      "অর্ডার",
      "কাস্টমার",
      "ফোন",
      "ট্র্যাকিং",
      "কনসাইনমেন্ট",
      "কুরিয়ারের অবস্থা",
      "তারিখ",
      "টাকা",
      "ফেরত চার্জ",
    ],
    ...rows.map((r) => [
      r.orderNumber,
      r.customerName,
      r.customerPhone,
      r.trackingId,
      r.consignmentId,
      r.courierStatus,
      day(r.since),
      r.amount,
      r.returnCharge,
    ]),
  ];
  const body = "\uFEFF" + lines.map((l) => l.map(cell).join(",")).join("\r\n");
  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${courier.replace(/[^\w-]/g, "")}-${view}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
