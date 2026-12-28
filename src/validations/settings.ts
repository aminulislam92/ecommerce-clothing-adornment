import { z } from "zod";
import { normalizePhone } from "@/validations/checkout";

const optional = (s: z.ZodString) => s.optional().or(z.literal(""));
const charge = z.coerce
  .number()
  .int("পূর্ণ সংখ্যা দিন")
  .min(0, "০ বা বেশি")
  .max(5000, "৫০০০-এর বেশি নয়");

export const settingsSchema = z.object({
  name: z.string().trim().min(2, "দোকানের নাম লিখুন").max(60),
  logo: optional(
    z
      .string()
      .trim()
      .max(300)
      .regex(/^\/uploads\//, "লোগো আপলোড করুন"),
  ),
  // ব্রাউজার ট্যাবের ছোট আইকন — না দিলে লোগো, তাও না থাকলে ডিফল্ট
  favicon: optional(
    z
      .string()
      .trim()
      .max(300)
      .regex(/^\/uploads\//, "আইকন আপলোড করুন"),
  ),
  // হোমপেজের ওপরের ব্যানার — চওড়া ছবি; মোবাইলেরটা ঐচ্ছিক (না দিলে বড়টাই)
  banner: optional(
    z
      .string()
      .trim()
      .max(300)
      .regex(/^\/uploads\//, "ব্যানার আপলোড করুন"),
  ),
  bannerMobile: optional(
    z
      .string()
      .trim()
      .max(300)
      .regex(/^\/uploads\//, "ব্যানার আপলোড করুন"),
  ),
  // ব্যানারে চাপলে কোথায় যাবে — দোকানের পেজ (/category/...) বা পুরো লিংক
  bannerLink: optional(
    z
      .string()
      .trim()
      .max(300)
      .regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/, "/ দিয়ে শুরু পেজ বা https:// লিংক দিন"),
  ),
  phone: z
    .string()
    .transform(normalizePhone)
    .pipe(z.string().regex(/^(01[3-9]\d{8})?$/, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)")),
  // wa.me লিংকের জন্য দেশের কোডসহ: 8801XXXXXXXXX
  whatsapp: z
    .string()
    .transform((v) => {
      const p = normalizePhone(v);
      return p ? `88${p}` : "";
    })
    .pipe(z.string().regex(/^(8801[3-9]\d{8})?$/, "সঠিক WhatsApp নম্বর দিন (01XXXXXXXXX)")),
  // শুধু পেজের ইউজারনেম — m.me/<username>
  messenger: z
    .string()
    .trim()
    .transform((v) =>
      v.replace(/^https?:\/\/(www\.)?(m\.me|facebook\.com|fb\.com)\//i, "").replace(/\/+$/, ""),
    )
    .pipe(z.string().regex(/^([A-Za-z0-9.]{3,80})?$/, "পেজের ইউজারনেম বা m.me লিংক দিন")),
  address: optional(z.string().trim().max(200)),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "রং বাছাই করুন"),
  productZoom: z.enum(["side", "inner", "off"]).default("side"),
  insideDhaka: charge,
  subDhaka: charge,
  outsideDhaka: charge,
});

export type SettingsInput = z.input<typeof settingsSchema>;

export const couponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,30}$/, "৩-৩০ অক্ষর: ইংরেজি অক্ষর, সংখ্যা, - বা _"),
    type: z.enum(["PERCENT", "FIXED"]),
    value: z.coerce.number().positive("০-এর বেশি দিন").max(1_000_000),
    minOrder: z.coerce.number().min(0).max(10_000_000),
    maxUses: z.coerce.number().int().min(1, "অন্তত ১").max(1_000_000).optional(),
    expiresAt: z.string().optional().or(z.literal("")),
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.type === "PERCENT" && v.value > 90)
      ctx.addIssue({ code: "custom", path: ["value"], message: "শতাংশ ছাড় ৯০%-এর বেশি নয়" });
    if (v.expiresAt && Number.isNaN(Date.parse(v.expiresAt)))
      ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "সঠিক তারিখ দিন" });
  });

export type CouponInput = z.input<typeof couponSchema>;
