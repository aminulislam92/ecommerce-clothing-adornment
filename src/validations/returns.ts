import { z } from "zod";
import { RETURN_REASONS } from "@/lib/returns";

const money = z.coerce
  .number({ error: "সঠিক টাকা দিন" })
  .refine((n) => Number.isFinite(n) && n >= 0 && n <= 9_999_999, "সঠিক টাকা দিন")
  .transform((n) => Math.round(n * 100) / 100);

export const createReturnSchema = z.object({
  type: z.enum(["RETURN", "EXCHANGE"]),
  reason: z.enum(RETURN_REASONS),
  note: z.string().trim().max(500).optional().or(z.literal("")),
  shippingCost: money.default(0),
  items: z
    .array(
      z.object({
        orderItemId: z.string().min(1).max(40),
        quantity: z.coerce.number().int("পূর্ণ সংখ্যা দিন").min(0, "০ বা বেশি").max(1000),
      }),
    )
    .max(100),
});

export const receiveReturnSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().min(1).max(40),
        condition: z.enum(["RESELLABLE", "DAMAGED"]),
      }),
    )
    .min(1)
    .max(100),
});

export const refundSchema = z.object({
  amount: z.coerce
    .number({ error: "টাকার পরিমাণ দিন" })
    .refine((n) => Number.isFinite(n) && n > 0 && n <= 9_999_999, "০-এর বেশি টাকা দিন")
    .transform((n) => Math.round(n * 100) / 100),
  method: z.enum(["CASH", "BKASH", "NAGAD", "BANK"]),
});
