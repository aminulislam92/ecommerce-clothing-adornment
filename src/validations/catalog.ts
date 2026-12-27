import { z } from "zod";

const slugField = z
  .string()
  .trim()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন (-)")
  .optional()
  .or(z.literal(""));

// টাকা: ফর্ম থেকে স্ট্রিং/সংখ্যা যা-ই আসুক, ২ দশমিকের স্ট্রিং বানানো হয় (Prisma Decimal-এ নিরাপদ)
const money = (msg: string) =>
  z.coerce
    .number({ error: msg })
    .refine((n) => Number.isFinite(n) && n >= 0, msg)
    .refine((n) => n <= 9_999_999, "দাম অনেক বেশি")
    .transform((n) => n.toFixed(2));

const optionalMoney = z
  .union([z.literal(""), z.null(), z.undefined(), z.coerce.number()])
  .transform((v) => (v === "" || v === null || v === undefined ? null : v))
  .refine((v) => v === null || (Number.isFinite(v) && v >= 0), "সঠিক দাম দিন")
  .transform((v) => (v === null ? null : v.toFixed(2)));

export const categorySchema = z.object({
  name: z.string().trim().min(2, "নাম কমপক্ষে ২ অক্ষর").max(80),
  nameBn: z.string().trim().max(80).optional().or(z.literal("")),
  slug: slugField,
  parentId: z.string().optional().or(z.literal("")),
  image: z.string().optional().or(z.literal("")),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

export const brandSchema = z.object({
  name: z.string().trim().min(1, "নাম লিখুন").max(80),
  slug: slugField,
  logo: z.string().optional().or(z.literal("")),
});

const optionalInt = (max: number, msg: string) =>
  z
    .union([z.literal(""), z.null(), z.undefined(), z.coerce.number()])
    .transform((v) => (v === "" || v === null || v === undefined ? null : v))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= max), msg);

export const variantSchema = z.object({
  id: z.string().optional(), // এডিটের সময় বিদ্যমান ভ্যারিয়েন্ট
  // অ্যাট্রিবিউট id → মানের id
  options: z.record(z.string().max(40), z.string().max(40)).default({}),
  sku: z
    .string()
    .trim()
    .min(1, "SKU দিন")
    .max(60)
    .regex(/^[A-Za-z0-9_-]+$/, "SKU-তে শুধু ইংরেজি অক্ষর, সংখ্যা, - ও _"),
  price: optionalMoney,
  salePrice: optionalMoney,
  costPrice: optionalMoney,
  barcode: z
    .string()
    .trim()
    .max(40)
    .regex(/^[A-Za-z0-9-]*$/, "বারকোডে শুধু ইংরেজি অক্ষর, সংখ্যা ও -")
    .optional()
    .or(z.literal("")),
  stock: z.coerce
    .number({ error: "স্টক সংখ্যা দিন" })
    .int("পূর্ণ সংখ্যা দিন")
    .min(0, "স্টক ০ বা বেশি")
    .max(1_000_000),
  lowStockAt: optionalInt(100_000, "০ বা তার বেশি পূর্ণ সংখ্যা"),
  weight: optionalInt(100_000, "গ্রামে পূর্ণ সংখ্যা"),
  image: z.string().max(300).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
});

export const productAttributeSchema = z.object({
  attributeId: z.string().min(1).max(40),
  valueIds: z.array(z.string().min(1).max(40)).min(1, "অন্তত একটি মান বাছাই করুন").max(50),
});

// পণ্যের বৈশিষ্ট্য — খালি সারি বাদ
export const specsSchema = z
  .array(z.object({ label: z.string().trim().max(40), value: z.string().trim().max(200) }))
  .max(20, "সর্বোচ্চ ২০টি বৈশিষ্ট্য")
  .transform((rows) => rows.filter((r) => r.label && r.value))
  .default([]);

export const productSchema = z
  .object({
    name: z.string().trim().min(2, "পণ্যের নাম দিন").max(150),
    nameBn: z.string().trim().max(150).optional().or(z.literal("")),
    slug: slugField,
    description: z.string().trim().max(5000).optional().or(z.literal("")),
    specs: specsSchema,
    basePrice: money("সঠিক দাম দিন"),
    salePrice: optionalMoney,
    categoryId: z.string().min(1, "ক্যাটাগরি বাছাই করুন"),
    brandId: z.string().optional().or(z.literal("")),
    isActive: z.boolean().default(true),
    isFeatured: z.boolean().default(false),
    images: z
      .array(
        z.object({ url: z.string().min(1), alt: z.string().max(150).optional().or(z.literal("")) }),
      )
      .max(10, "সর্বোচ্চ ১০টি ছবি"),
    type: z.enum(["SIMPLE", "VARIABLE"]).default("VARIABLE"),
    attributes: z.array(productAttributeSchema).max(3, "সর্বোচ্চ ৩টি অ্যাট্রিবিউট").default([]),
    variants: z.array(variantSchema).min(1, "অন্তত একটি ভ্যারিয়েন্ট লাগবে").max(150),
  })
  .superRefine((d, ctx) => {
    if (d.salePrice !== null && Number(d.salePrice) >= Number(d.basePrice)) {
      ctx.addIssue({
        code: "custom",
        path: ["salePrice"],
        message: "সেল প্রাইস আসল দামের চেয়ে কম হতে হবে",
      });
    }
    if (d.type === "SIMPLE" && d.variants.length !== 1) {
      ctx.addIssue({ code: "custom", path: ["variants"], message: "সিম্পল পণ্যে একটাই স্টক থাকে" });
    }
    if (d.type === "VARIABLE" && d.attributes.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["attributes"],
        message: "অন্তত একটি অ্যাট্রিবিউট যোগ করুন — অথবা পণ্যের ধরন সিম্পল করুন",
      });
    }
    const attrIds = new Set<string>();
    d.attributes.forEach((a, i) => {
      if (attrIds.has(a.attributeId))
        ctx.addIssue({
          code: "custom",
          path: ["attributes", i, "attributeId"],
          message: "একই অ্যাট্রিবিউট দুবার",
        });
      attrIds.add(a.attributeId);
    });
    const allowed = new Map(d.attributes.map((a) => [a.attributeId, new Set(a.valueIds)]));
    const skus = new Set<string>();
    const combos = new Set<string>();
    d.variants.forEach((v, i) => {
      const sku = v.sku.toUpperCase();
      if (skus.has(sku))
        ctx.addIssue({ code: "custom", path: ["variants", i, "sku"], message: "একই SKU দুবার" });
      skus.add(sku);
      if (v.price !== null && v.salePrice !== null && Number(v.salePrice) >= Number(v.price)) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", i, "salePrice"],
          message: "সেল দাম আসল দামের চেয়ে কম হতে হবে",
        });
      }
      if (d.type === "SIMPLE") return;
      // প্রতিটি অ্যাট্রিবিউটে বাছাই করা মানের একটি থাকতে হবে
      for (const [attrId, vals] of allowed) {
        const val = v.options[attrId];
        if (!val || !vals.has(val)) {
          ctx.addIssue({
            code: "custom",
            path: ["variants", i, "options"],
            message: "প্রতিটি অ্যাট্রিবিউটের মান বাছাই করুন",
          });
          return;
        }
      }
      if (Object.keys(v.options).some((k) => !allowed.has(k))) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", i, "options"],
          message: "অচেনা অ্যাট্রিবিউট",
        });
        return;
      }
      const combo = d.attributes.map((a) => v.options[a.attributeId]).join("|");
      if (combos.has(combo)) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", i, "options"],
          message: "একই কম্বিনেশন দুবার",
        });
      }
      combos.add(combo);
    });
  });

export const attributeSchema = z.object({
  name: z.string().trim().min(1, "নাম দিন").max(40),
  slug: slugField,
  kind: z.enum(["TEXT", "COLOR", "IMAGE"]),
});

export const attributeValueSchema = z.object({
  value: z.string().trim().min(1, "মান লিখুন").max(40),
  hex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "#RRGGBB আকারে রঙ")
    .optional()
    .or(z.literal("")),
  image: z.string().max(300).optional().or(z.literal("")),
});

export type CategoryInput = z.input<typeof categorySchema>;
export type BrandInput = z.input<typeof brandSchema>;
export type ProductInput = z.input<typeof productSchema>;
export type ProductData = z.output<typeof productSchema>;
