import { prisma } from "@/lib/prisma";
import type { ExpenseCategory } from "@/generated/prisma/enums";
export { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL } from "@/lib/expense-labels";

const DHAKA_OFFSET = 6 * 3600e3;

/** ঢাকার আজকের তারিখ "YYYY-MM-DD" */
export function dhakaToday(now = Date.now()) {
  return new Date(now + DHAKA_OFFSET).toISOString().slice(0, 10);
}

/** "YYYY-MM" ঠিক আছে কি না; না থাকলে এই মাস */
export function parseMonth(v: unknown, now = Date.now()): string {
  if (typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return v;
  return dhakaToday(now).slice(0, 7);
}

export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

/** মাসের শুরু-শেষ: ঢাকার সময়ে (অর্ডারের সময়ের জন্য) আর তারিখ হিসেবে (খরচের জন্য) */
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const dayStart = new Date(Date.UTC(y, m - 1, 1));
  const dayEnd = new Date(Date.UTC(y, m, 1));
  return {
    dayStart,
    dayEnd,
    from: new Date(dayStart.getTime() - DHAKA_OFFSET),
    to: new Date(dayEnd.getTime() - DHAKA_OFFSET),
  };
}

const MONTH_FMT = new Intl.DateTimeFormat("bn-BD", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
export const monthLabel = (month: string) => MONTH_FMT.format(monthRange(month).dayStart);

/**
 * নিয়মিত খরচগুলো যে মাসে দেওয়ার দিন পেরিয়েছে, সে মাসে বসানো — একই মাসে দুবার বসে না
 * (recurringId + period ইউনিক)। খরচের পাতা, লাভ-ক্ষতি আর ক্রন থেকে ডাকা হয়।
 */
export async function applyRecurringExpenses(now = Date.now()) {
  const today = dhakaToday(now);
  const thisMonth = today.slice(0, 7);
  const day = Number(today.slice(8, 10));
  const list = await prisma.recurringExpense.findMany({ where: { isActive: true } });
  const rows: {
    date: Date;
    category: ExpenseCategory;
    amount: string;
    note: string;
    recurringId: string;
    period: string;
  }[] = [];
  for (const r of list) {
    // বড়জোর ১২ মাস পেছনে
    let month =
      r.startMonth < shiftMonth(thisMonth, -11) ? shiftMonth(thisMonth, -11) : r.startMonth;
    while (month <= thisMonth) {
      if (month < thisMonth || r.dayOfMonth <= day) {
        const [y, m] = month.split("-").map(Number);
        rows.push({
          date: new Date(Date.UTC(y, m - 1, r.dayOfMonth)),
          category: r.category,
          amount: r.amount.toString(),
          note: r.note,
          recurringId: r.id,
          period: month,
        });
      }
      month = shiftMonth(month, 1);
    }
  }
  if (!rows.length) return 0;
  return (await prisma.expense.createMany({ data: rows, skipDuplicates: true })).count;
}
