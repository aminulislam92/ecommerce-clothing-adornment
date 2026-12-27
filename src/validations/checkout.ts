import { z } from "zod";
import { BD_PHONE_REGEX } from "@/lib/format";
import { DISTRICTS } from "@/data/bd-districts";

const districtNames = DISTRICTS.map((d) => d.name) as [string, ...string[]];

// বাংলা অঙ্কে লেখা নম্বরও চলবে: ০১৭... → 017..., +880/880 বাদ, ফাঁকা ও ড্যাশ বাদ
export function normalizePhone(input: string) {
  const ascii = input.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  return ascii.replace(/[\s-]/g, "").replace(/^(\+?88)/, "");
}

export const checkoutSchema = z
  .object({
    name: z.string().trim().min(2, "আপনার নাম লিখুন").max(80),
    phone: z
      .string()
      .transform(normalizePhone)
      .pipe(z.string().regex(BD_PHONE_REGEX, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)")),
    district: z.enum(districtNames, "জেলা বাছাই করুন"),
    dhakaArea: z.enum(["city", "outskirts"]).optional(),
    area: z.string().trim().min(2, "থানা / এলাকার নাম লিখুন").max(80),
    address: z.string().trim().min(5, "বাসা/রোড/গ্রামসহ পূর্ণ ঠিকানা লিখুন").max(300),
    note: z.string().trim().max(500).optional().or(z.literal("")),
    couponCode: z.string().trim().max(40).optional().or(z.literal("")),
    paymentMethod: z.enum(["COD", "SSLCOMMERZ"]),
    // লগইন করা কাস্টমার নতুন ঠিকানা দিলে ঠিকানা বইয়ে রাখা
    saveAddress: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.district === "Dhaka" && !v.dhakaArea)
      ctx.addIssue({
        code: "custom",
        path: ["dhakaArea"],
        message: "ঢাকা সিটি নাকি আশেপাশে — বাছাই করুন",
      });
  });

export type CheckoutInput = z.input<typeof checkoutSchema>;
