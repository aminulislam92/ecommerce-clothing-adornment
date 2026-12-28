import { z } from "zod";

const money = (label: string) =>
  z.coerce
    .number({ error: `${label} সংখ্যায় লিখুন` })
    .refine((n) => Number.isFinite(n) && n >= 0, `${label} ০ বা বেশি`)
    .refine((n) => n <= 99_999_999, `${label} অনেক বেশি`)
    .transform((n) => Math.round(n * 100) / 100);

export const settlementSchema = z.object({
  courier: z.string().trim().min(1).max(40),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "তারিখ দিন")
    .refine((d) => !Number.isNaN(Date.parse(d)), "তারিখ দিন"),
  reference: z.string().trim().max(80).optional().or(z.literal("")),
  received: money("পাওয়া টাকা"),
  deliveryFee: money("ডেলিভারি চার্জ"),
  codFee: money("COD চার্জ"),
  returnFee: money("ফেরত চার্জ"),
  method: z.enum(["BANK", "BKASH", "NAGAD", "CASH"]).optional(),
  note: z.string().trim().max(300).optional().or(z.literal("")),
  receipt: z
    .string()
    .max(300)
    .regex(/^\/uploads\/[\w./-]+$/, "রসিদের ছবি ঠিক নেই")
    .optional()
    .or(z.literal("")),
  orderIds: z
    .array(z.string().min(1).max(40))
    .min(1, "অন্তত একটা অর্ডার বাছুন")
    .max(2000, "একবারে ২০০০টার বেশি নয়"),
});
