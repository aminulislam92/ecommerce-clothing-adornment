import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABEL,
  applyRecurringExpenses,
  dhakaToday,
  monthLabel,
  monthRange,
  parseMonth,
  shiftMonth,
} from "@/lib/expenses";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import {
  DeleteExpenseButton,
  ExpenseForm,
  RecurringForm,
  RecurringToggle,
} from "@/components/admin/expense-forms";

export const metadata: Metadata = { title: "খরচ" };
type SP = Record<string, string | string[] | undefined>;

const tk = (v: number) => `৳${Math.round(v).toLocaleString("bn-BD")}`;
const dayFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export default function ExpensesPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <>
      <PageHeader
        title="খরচ"
        description="বিজ্ঞাপন, ভাড়া, বেতন, প্যাকেজিং — দোকান চালানোর সব খরচ। লাভ-ক্ষতির হিসাবে এগুলো বাদ যায়।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Expenses searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Expenses({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("expenses:manage");
  const sp = await searchParams;
  await applyRecurringExpenses();
  const today = dhakaToday();
  const thisMonth = today.slice(0, 7);
  const month = parseMonth(sp.month);
  const { dayStart, dayEnd } = monthRange(month);
  const editId = typeof sp.edit === "string" ? sp.edit.slice(0, 40) : null;

  const [rows, recurring, orderCampaigns, expenseCampaigns, editing] = await Promise.all([
    prisma.expense.findMany({
      where: { date: { gte: dayStart, lt: dayEnd } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
    prisma.recurringExpense.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "asc" }] }),
    prisma.order.findMany({
      where: {
        utmCampaign: { not: null },
        createdAt: { gte: monthRange(shiftMonth(thisMonth, -5)).from },
      },
      distinct: ["utmCampaign"],
      select: { utmCampaign: true },
      take: 100,
    }),
    prisma.expense.findMany({
      where: { campaign: { not: null } },
      distinct: ["campaign"],
      select: { campaign: true },
      take: 100,
    }),
    editId ? prisma.expense.findUnique({ where: { id: editId } }) : null,
  ]);
  const campaigns = [
    ...new Set([
      ...orderCampaigns.map((o) => o.utmCampaign!),
      ...expenseCampaigns.map((e) => e.campaign!),
    ]),
  ].sort();
  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.category, (byCat.get(r.category) ?? 0) + Number(r.amount));
  const total = rows.reduce((s, r) => s + Number(r.amount), 0);

  return (
    <div className="grid gap-6">
      <nav className="flex items-center gap-2" aria-label="মাস">
        <Link
          href={`/admin/expenses?month=${shiftMonth(month, -1)}`}
          className="hover:bg-muted rounded-full border p-1.5"
          aria-label="আগের মাস"
        >
          <ChevronLeft className="size-4" />
        </Link>
        <span className="min-w-36 text-center font-semibold">{monthLabel(month)}</span>
        {month < thisMonth ? (
          <Link
            href={`/admin/expenses?month=${shiftMonth(month, 1)}`}
            className="hover:bg-muted rounded-full border p-1.5"
            aria-label="পরের মাস"
          >
            <ChevronRight className="size-4" />
          </Link>
        ) : null}
      </nav>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="bg-background rounded-xl border p-3">
          <p className="text-muted-foreground text-xs">এই মাসের মোট খরচ</p>
          <p className="text-xl font-semibold tabular-nums">{tk(total)}</p>
        </div>
        {EXPENSE_CATEGORIES.filter((c) => byCat.get(c)).map((c) => (
          <div key={c} className="bg-background rounded-xl border p-3">
            <p className="text-muted-foreground text-xs">{EXPENSE_CATEGORY_LABEL[c]}</p>
            <p className="font-semibold tabular-nums">{tk(byCat.get(c)!)}</p>
          </div>
        ))}
      </div>

      <section className="bg-background grid gap-3 rounded-xl border p-4">
        <h2 className="font-semibold">{editing ? "খরচ বদলান" : "নতুন খরচ"}</h2>
        <ExpenseForm
          key={editing?.id ?? "new"}
          expenseId={editing?.id}
          today={today}
          campaigns={campaigns}
          initial={
            editing
              ? {
                  date: editing.date.toISOString().slice(0, 10),
                  category: editing.category,
                  amount: String(Number(editing.amount)),
                  note: editing.note ?? "",
                  campaign: editing.campaign ?? "",
                  receipt: editing.receipt ?? "",
                }
              : undefined
          }
        />
      </section>

      <section className="grid gap-2">
        <h2 className="font-semibold">এই মাসের খরচ</h2>
        {rows.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
            {monthLabel(month)}-এ এখনো কোনো খরচ লেখা হয়নি।
          </p>
        ) : (
          <div className="bg-background overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground border-b text-left">
                <tr>
                  <th className="px-3 py-2 font-normal">তারিখ</th>
                  <th className="px-3 py-2 font-normal">খাত</th>
                  <th className="px-3 py-2 font-normal">বিবরণ</th>
                  <th className="px-3 py-2 text-right font-normal">টাকা</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => {
                  const label = `${EXPENSE_CATEGORY_LABEL[r.category]} ${dayFmt.format(r.date)}`;
                  return (
                    <tr key={r.id} className={cn(editId === r.id && "bg-primary/5")}>
                      <td className="px-3 py-2 whitespace-nowrap">{dayFmt.format(r.date)}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {EXPENSE_CATEGORY_LABEL[r.category]}
                        {r.recurringId ? (
                          <span className="bg-muted ml-1.5 rounded-full px-1.5 py-0.5 text-xs">
                            নিয়মিত
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        {r.note}
                        {r.campaign ? (
                          <span className="text-muted-foreground block text-xs">
                            ক্যাম্পেইন: {r.campaign}
                          </span>
                        ) : null}
                        {r.receipt ? (
                          <a
                            href={r.receipt}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary block text-xs underline-offset-4 hover:underline"
                          >
                            রসিদ দেখুন
                          </a>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{tk(Number(r.amount))}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <Link
                          href={`/admin/expenses?month=${month}&edit=${r.id}`}
                          className="text-primary px-2 text-sm underline-offset-4 hover:underline"
                          aria-label={`${label} বদলান`}
                        >
                          বদলান
                        </Link>
                        <DeleteExpenseButton id={r.id} label={label} recurring={!!r.recurringId} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-background grid gap-3 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">নিয়মিত খরচ</h2>
          <p className="text-muted-foreground text-sm">
            প্রতি মাসে একই খরচ (ভাড়া, বেতন) একবার লিখে রাখুন — নির্দিষ্ট তারিখে নিজে থেকে খরচে বসে যাবে।
          </p>
        </div>
        {recurring.length ? (
          <ul className="divide-y rounded-lg border">
            {recurring.map((r) => (
              <li
                key={r.id}
                className={cn(
                  "flex flex-wrap items-center gap-3 p-3 text-sm",
                  !r.isActive && "opacity-60",
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.note}</p>
                  <p className="text-muted-foreground text-xs">
                    {EXPENSE_CATEGORY_LABEL[r.category]} · প্রতি মাসের{" "}
                    {r.dayOfMonth.toLocaleString("bn-BD")} তারিখ
                    {r.isActive ? "" : " · বন্ধ"}
                  </p>
                </div>
                <span className="tabular-nums">{tk(Number(r.amount))}</span>
                <RecurringToggle id={r.id} active={r.isActive} label={r.note} />
              </li>
            ))}
          </ul>
        ) : null}
        <RecurringForm />
      </section>
    </div>
  );
}
