import { z } from "zod";
import { EXPENSE_CATEGORIES } from "@/lib/expense-labels";

const amount = z.coerce
  .number({ error: "টাকার পরিমাণ দিন" })
  .refine((n) => Number.isFinite(n) && n > 0, "টাকার পরিমাণ দিন")
  .refine((n) => n <= 9_999_999, "পরিমাণ অনেক বেশি")
  .transform((n) => Math.round(n * 100) / 100);

export const expenseSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "তারিখ দিন")
    .refine((d) => !Number.isNaN(Date.parse(d)), "তারিখ দিন"),
  category: z.enum(EXPENSE_CATEGORIES, { error: "খাত বাছুন" }),
  amount,
  note: z.string().trim().max(300, "নোট ৩০০ অক্ষরের মধ্যে").optional().or(z.literal("")),
  campaign: z.string().trim().max(150).optional().or(z.literal("")),
  receipt: z
    .string()
    .max(300)
    .regex(/^\/uploads\/[\w./-]+$/, "রসিদের ছবি ঠিক নেই")
    .optional()
    .or(z.literal("")),
});

export const recurringSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES, { error: "খাত বাছুন" }),
  amount,
  note: z.string().trim().min(2, "কিসের খরচ লিখুন").max(120),
  dayOfMonth: z.coerce.number().int().min(1, "১ থেকে ২৮-এর মধ্যে").max(28, "১ থেকে ২৮-এর মধ্যে"),
});
