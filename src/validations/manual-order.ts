import { z } from "zod";
import { BD_PHONE_REGEX } from "@/lib/format";
import { DISTRICTS } from "@/data/bd-districts";
import { normalizePhone } from "@/validations/checkout";

const districtNames = DISTRICTS.map((d) => d.name) as [string, ...string[]];
const money = z.coerce.number().min(0, "ঋণাত্মক হবে না").max(10_000_000);

export const MANUAL_SOURCES = [
  "FACEBOOK",
  "MESSENGER",
  "WHATSAPP",
  "PHONE",
  "INSTAGRAM",
  "TIKTOK",
  "OTHER",
] as const;

const orderFields = {
  name: z.string().trim().min(2, "কাস্টমারের নাম লিখুন").max(80),
  phone: z
    .string()
    .transform(normalizePhone)
    .pipe(z.string().regex(BD_PHONE_REGEX, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)")),
  district: z.enum(districtNames, "জেলা বাছাই করুন"),
  dhakaArea: z.enum(["city", "outskirts"]).optional(),
  area: z.string().trim().max(80).optional().or(z.literal("")),
  address: z.string().trim().min(3, "ঠিকানা লিখুন").max(300),
  note: z.string().trim().max(500).optional().or(z.literal("")),
  internalNote: z.string().trim().max(1000).optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1).max(40),
        quantity: z.coerce.number().int().min(1).max(100),
        // দরদাম করে দাম কমানো যায় — তাই দাম এখান থেকেই নেওয়া হয়
        unitPrice: money,
      }),
    )
    .min(1, "অন্তত একটি পণ্য যোগ করুন")
    .max(50),
  deliveryCharge: money,
  discount: money,
  advancePaid: money,
  confirm: z.boolean(),
};

type OrderFields = z.infer<z.ZodObject<typeof orderFields>>;

function checkOrder(v: OrderFields, ctx: z.RefinementCtx) {
  if (v.district === "Dhaka" && !v.dhakaArea)
    ctx.addIssue({
      code: "custom",
      path: ["dhakaArea"],
      message: "ঢাকা সিটি নাকি আশেপাশে — বাছাই করুন",
    });
  const ids = v.items.map((i) => i.variantId);
  if (new Set(ids).size !== ids.length)
    ctx.addIssue({
      code: "custom",
      path: ["items"],
      message: "একই পণ্য দুবার যোগ হয়েছে — পরিমাণ বাড়ান",
    });
  const subtotal = v.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  if (v.discount > subtotal)
    ctx.addIssue({
      code: "custom",
      path: ["discount"],
      message: "ছাড় পণ্যের দামের চেয়ে বেশি হতে পারে না",
    });
  if (v.advancePaid > subtotal - v.discount + v.deliveryCharge)
    ctx.addIssue({
      code: "custom",
      path: ["advancePaid"],
      message: "অগ্রিম মোট টাকার চেয়ে বেশি হতে পারে না",
    });
}

export const manualOrderSchema = z
  .object({
    ...orderFields,
    source: z.enum(MANUAL_SOURCES),
    // কাস্টমারের বদলের (OrderReturn) নতুন অর্ডার হলে
    exchangeFor: z.string().max(40).optional(),
  })
  .superRefine(checkOrder);
export type ManualOrderInput = z.input<typeof manualOrderSchema>;

// এডিটে ওয়েবসাইটের অর্ডারও থাকে
export const orderEditSchema = z
  .object({ ...orderFields, source: z.enum([...MANUAL_SOURCES, "WEBSITE"]) })
  .superRefine(checkOrder);
export type OrderEditInput = z.input<typeof orderEditSchema>;
