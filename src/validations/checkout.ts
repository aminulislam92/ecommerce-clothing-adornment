import { z } from "zod";
import { BD_PHONE_REGEX } from "@/lib/format";

export const checkoutSchema = z.object({
  name: z.string().min(2, "নাম লিখুন"),
  phone: z.string().regex(BD_PHONE_REGEX, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"),
  email: z.email("সঠিক ইমেইল দিন").optional().or(z.literal("")),
  division: z.string().min(1, "বিভাগ নির্বাচন করুন"),
  district: z.string().min(1, "জেলা নির্বাচন করুন"),
  upazila: z.string().min(1, "উপজেলা নির্বাচন করুন"),
  fullAddress: z.string().min(5, "পূর্ণ ঠিকানা লিখুন"),
  note: z.string().max(500).optional(),
  paymentMethod: z.enum(["COD", "SSLCOMMERZ"]),
  couponCode: z.string().optional(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
