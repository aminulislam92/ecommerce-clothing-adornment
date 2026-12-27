"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { validationError, type ActionResult } from "@/lib/action-result";
import { applyRecurringExpenses, dhakaToday } from "@/lib/expenses";
import { expenseSchema, recurringSchema } from "@/validations/expense";

const id = z.string().min(1).max(40);

export async function saveExpense(
  expenseId: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("expenses:manage");
  if (expenseId && !id.safeParse(expenseId).success) return { ok: false, error: "ভুল তথ্য" };
  const p = expenseSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const d = p.data;
  if (d.date > dhakaToday())
    return {
      ok: false,
      error: "লাল ঘর ঠিক করুন",
      fieldErrors: { date: ["আগামী দিনের খরচ লেখা যায় না"] },
    };
  const data = {
    date: new Date(`${d.date}T00:00:00Z`),
    category: d.category,
    amount: d.amount.toFixed(2),
    note: d.note || null,
    // ক্যাম্পেইন শুধু বিজ্ঞাপনের খরচে
    campaign: d.category === "ADS" ? d.campaign || null : null,
    receipt: d.receipt || null,
  };
  if (expenseId) {
    const r = await prisma.expense.updateMany({ where: { id: expenseId }, data });
    if (!r.count) return { ok: false, error: "খরচটা পাওয়া যায়নি" };
    refresh();
    return { ok: true, message: "খরচ বদলানো হয়েছে", data: { id: expenseId } };
  }
  const e = await prisma.expense.create({ data: { ...data, createdById: user.id } });
  refresh();
  return { ok: true, message: "খরচ লেখা হয়েছে", data: { id: e.id } };
}

export async function deleteExpense(expenseId: string): Promise<ActionResult> {
  await requirePermission("expenses:manage");
  if (!id.safeParse(expenseId).success) return { ok: false, error: "ভুল তথ্য" };
  const e = await prisma.expense.findUnique({ where: { id: expenseId } });
  if (!e) return { ok: false, error: "খরচটা পাওয়া যায়নি" };
  // নিয়মিত খরচের মাসেরটা মুছলে আবার বসে যেত — তাই সেটা শূন্য না করে পুরো মুছতে নিয়মিতটা বন্ধ করতে বলা হয়
  if (e.recurringId) {
    await prisma.expense.update({
      where: { id: e.id },
      data: { amount: "0", note: `${e.note ?? ""} (বাদ)` },
    });
    refresh();
    return { ok: true, message: "এই মাসের জন্য বাদ দেওয়া হলো" };
  }
  await prisma.expense.delete({ where: { id: e.id } });
  refresh();
  return { ok: true, message: "খরচ মুছে ফেলা হয়েছে" };
}

export async function saveRecurring(
  recurringId: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  await requirePermission("expenses:manage");
  if (recurringId && !id.safeParse(recurringId).success) return { ok: false, error: "ভুল তথ্য" };
  const p = recurringSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const data = { ...p.data, amount: p.data.amount.toFixed(2) };
  let rid = recurringId;
  if (rid) {
    const r = await prisma.recurringExpense.updateMany({ where: { id: rid }, data });
    if (!r.count) return { ok: false, error: "পাওয়া যায়নি" };
  } else {
    rid = (
      await prisma.recurringExpense.create({
        data: { ...data, startMonth: dhakaToday().slice(0, 7) },
      })
    ).id;
  }
  const added = await applyRecurringExpenses();
  refresh();
  return {
    ok: true,
    message: recurringId
      ? "নিয়মিত খরচ বদলানো হয়েছে — পরের মাস থেকে নতুন পরিমাণ"
      : added
        ? "নিয়মিত খরচ যোগ হয়েছে — এই মাসেরটা বসানো হলো"
        : "নিয়মিত খরচ যোগ হয়েছে",
    data: { id: rid },
  };
}

export async function setRecurringActive(
  recurringId: string,
  active: boolean,
): Promise<ActionResult> {
  await requirePermission("expenses:manage");
  if (!id.safeParse(recurringId).success) return { ok: false, error: "ভুল তথ্য" };
  // আবার চালু করলে মাঝের বন্ধ মাসগুলো পেছন থেকে বসবে না — এই মাস থেকে শুরু
  await prisma.recurringExpense.updateMany({
    where: { id: recurringId },
    data: active ? { isActive: true, startMonth: dhakaToday().slice(0, 7) } : { isActive: false },
  });
  if (active) await applyRecurringExpenses();
  refresh();
  return { ok: true, message: active ? "আবার চালু হলো" : "বন্ধ হলো — আগের মাসগুলোর খরচ থেকে যাবে" };
}
