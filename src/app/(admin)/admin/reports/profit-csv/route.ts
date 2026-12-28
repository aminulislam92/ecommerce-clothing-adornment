import { connection, NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { EXPENSE_CATEGORY_LABEL, parseMonth } from "@/lib/expenses";
import { profitBy, profitSummary } from "@/lib/profit";

// লাভ-ক্ষতির CSV — Excel-এ বাংলা ঠিকমতো খুলতে শুরুতে BOM
const cell = (v: string | number | null) => {
  if (v === null) return "";
  if (typeof v === "number") return String(Math.round(v * 100) / 100);
  // সূত্র হিসেবে না খোলে (=, +, -, @)
  const t = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${t.replace(/"/g, '""')}"`;
};

export async function GET(req: NextRequest) {
  await connection();
  const user = await getCurrentUser();
  if (!user || !can(user.role, "reports:profit"))
    return NextResponse.json({ error: "অনুমতি নেই" }, { status: 403 });
  const month = parseMonth(req.nextUrl.searchParams.get("month"));
  const [s, products] = await Promise.all([profitSummary(month), profitBy(month, "product")]);
  const lines: (string | number | null)[][] = [
    ["লাভ-ক্ষতি", month],
    [],
    ["হিসাব", "টাকা"],
    ["ডেলিভারি হওয়া অর্ডার", s.orders],
    ["পণ্য বিক্রি", s.productSales],
    ["ছাড়", -s.discount],
    ["ডেলিভারি চার্জ আদায়", s.deliveryIncome],
    ["মোট বিক্রি", s.revenue],
    ["কাস্টমারকে টাকা ফেরত", -s.refunds],
    ["কেনা দাম", -s.cogs],
    ["ফেরত এসে স্টকে ওঠা মাল", s.restockedCost],
    ["মোট লাভ", s.grossProfit],
    ["ফেরতের চার্জ", -s.returnCharges],
    ["কুরিয়ারের চার্জ", -s.courierFees],
    ["নষ্ট/হারানো মাল", -s.damagedStock],
    ...s.expenses.map((e) => [
      `খরচ: ${EXPENSE_CATEGORY_LABEL[e.category as keyof typeof EXPENSE_CATEGORY_LABEL] ?? e.category}`,
      -e.amount,
    ]),
    ["নিট লাভ", s.netProfit],
    ["কেনা দাম জানা নেই এমন বিক্রি", s.noCostSales],
    [],
    ["পণ্য", "পিস", "বিক্রি", "কেনা দাম", "লাভ", "মার্জিন %"],
    ...products.map((p) => [p.name, p.units, p.sales, p.cost, p.profit, p.margin]),
  ];
  const body = "\uFEFF" + lines.map((l) => l.map(cell).join(",")).join("\r\n");
  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="profit-${month}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
