import { z } from "zod";
import { BD_PHONE_REGEX } from "@/lib/format";

const money = (msg = "সঠিক টাকা দিন") =>
  z.coerce
    .number({ error: msg })
    .refine((n) => Number.isFinite(n) && n >= 0 && n <= 99_999_999, msg)
    .transform((n) => Math.round(n * 100) / 100);

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

export const supplierSchema = z.object({
  name: z.string().trim().min(2, "নাম দিন").max(100),
  phone: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || BD_PHONE_REGEX.test(v), "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"),
  address: optionalText(300),
  note: optionalText(500),
});

export const purchaseSchema = z.object({
  supplierId: z.string().max(40).optional().or(z.literal("")),
  expectedAt: z
    .string()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), "সঠিক তারিখ দিন"),
  extraCost: money(),
  discount: money(),
  note: optionalText(500),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1).max(40),
        quantity: z.coerce
          .number({ error: "পরিমাণ দিন" })
          .int("পূর্ণ সংখ্যা দিন")
          .min(1, "অন্তত ১")
          .max(100_000),
        unitCost: money("কেনা দাম দিন"),
      }),
    )
    .min(1, "অন্তত একটি পণ্য যোগ করুন")
    .max(200),
});

export const receiveSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().min(1).max(40),
        quantity: z.coerce.number().int("পূর্ণ সংখ্যা দিন").min(0, "০ বা বেশি").max(100_000),
      }),
    )
    .max(200),
  note: optionalText(200),
});

export const PAYMENT_METHODS = ["CASH", "BKASH", "NAGAD", "BANK", "OTHER"] as const;

export const paymentSchema = z.object({
  amount: z.coerce
    .number({ error: "টাকার পরিমাণ দিন" })
    .refine((n) => Number.isFinite(n) && n > 0 && n <= 99_999_999, "০-এর বেশি টাকা দিন")
    .transform((n) => Math.round(n * 100) / 100),
  method: z.enum(PAYMENT_METHODS),
  paidAt: z
    .string()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), "সঠিক তারিখ দিন"),
  note: optionalText(200),
});

export const ADJUST_REASONS = ["ADJUST", "DAMAGE", "LOSS"] as const;

export const adjustSchema = z
  .object({
    variantId: z.string().min(1).max(40),
    reason: z.enum(ADJUST_REASONS),
    // সমন্বয়ে + বা −; নষ্ট/হারানোতে কতগুলো (কমে)
    quantity: z.coerce
      .number({ error: "পরিমাণ দিন" })
      .int("পূর্ণ সংখ্যা দিন")
      .refine((n) => n !== 0, "০ ছাড়া সংখ্যা দিন")
      .refine((n) => Math.abs(n) <= 100_000, "অনেক বেশি"),
    note: optionalText(200),
  })
  .superRefine((d, ctx) => {
    if (d.reason !== "ADJUST" && d.quantity < 0)
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "কতগুলো নষ্ট/হারিয়েছে, সেই সংখ্যা দিন",
      });
    if (d.reason === "ADJUST" && !d.note)
      ctx.addIssue({ code: "custom", path: ["note"], message: "কেন সমন্বয় করছেন, লিখুন" });
  });
