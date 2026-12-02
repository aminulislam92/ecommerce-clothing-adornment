import { z } from "zod";
import { BD_PHONE_REGEX } from "@/lib/format";

// লগইন: ইমেইল অথবা মোবাইল নম্বর
export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "ইমেইল বা মোবাইল নম্বর লিখুন")
    .refine((v) => BD_PHONE_REGEX.test(v) || z.email().safeParse(v).success, {
      message: "সঠিক ইমেইল বা মোবাইল নম্বর (01XXXXXXXXX) দিন",
    }),
  password: z.string().min(1, "পাসওয়ার্ড লিখুন"),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "নাম কমপক্ষে ২ অক্ষরের হতে হবে"),
    phone: z.string().trim().regex(BD_PHONE_REGEX, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"),
    email: z.union([z.literal(""), z.email("সঠিক ইমেইল দিন")]).optional(),
    password: z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "দুটি পাসওয়ার্ড মেলেনি",
    path: ["confirmPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
