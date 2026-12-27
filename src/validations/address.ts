import { z } from "zod";
import { BD_PHONE_REGEX } from "@/lib/format";
import { DISTRICTS } from "@/data/bd-districts";
import { normalizePhone } from "@/validations/checkout";

const districtNames = DISTRICTS.map((d) => d.name) as [string, ...string[]];

// চেকআউটের ঠিকানার ঘরগুলোর সাথে মিল রেখে
export const addressSchema = z
  .object({
    name: z.string().trim().min(2, "নাম লিখুন").max(80),
    phone: z
      .string()
      .transform(normalizePhone)
      .pipe(z.string().regex(BD_PHONE_REGEX, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)")),
    district: z.enum(districtNames, "জেলা বাছাই করুন"),
    dhakaArea: z.enum(["city", "outskirts"]).optional(),
    area: z.string().trim().min(2, "থানা / এলাকার নাম লিখুন").max(80),
    address: z.string().trim().min(5, "বাসা/রোড/গ্রামসহ পূর্ণ ঠিকানা লিখুন").max(300),
    isDefault: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.district === "Dhaka" && !v.dhakaArea)
      ctx.addIssue({
        code: "custom",
        path: ["dhakaArea"],
        message: "ঢাকা সিটি নাকি আশেপাশে — বাছাই করুন",
      });
  });

export type AddressInput = z.input<typeof addressSchema>;
