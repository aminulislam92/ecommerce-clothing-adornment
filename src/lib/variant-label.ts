import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** অপশন থেকে দেখানোর লেখা — "লাল, সাইজ XL, সুতি" (পণ্যের অ্যাট্রিবিউটের ক্রমে) */
export function labelFrom(options: { slug: string; text: string }[]) {
  return options.map((o) => (o.slug === "size" ? `সাইজ ${o.text}` : o.text)).join(", ") || null;
}

/** মানের নাম বদলালে যেসব ভ্যারিয়েন্টে সেটা আছে, তাদের লেখা/সাইজ/কালার নতুন করে */
export async function relabelVariantsUsing(tx: Tx, valueId: string) {
  const variants = await tx.productVariant.findMany({
    where: { options: { some: { valueId } } },
    select: {
      id: true,
      product: { select: { attributes: { select: { attributeId: true, position: true } } } },
      options: {
        select: {
          attributeId: true,
          value: { select: { value: true, attribute: { select: { slug: true } } } },
        },
      },
    },
  });
  for (const v of variants) {
    const order = new Map(v.product.attributes.map((a) => [a.attributeId, a.position]));
    const opts = [...v.options]
      .sort((a, b) => (order.get(a.attributeId) ?? 99) - (order.get(b.attributeId) ?? 99))
      .map((o) => ({ slug: o.value.attribute.slug, text: o.value.value }));
    await tx.productVariant.update({
      where: { id: v.id },
      data: {
        label: labelFrom(opts),
        size: opts.find((o) => o.slug === "size")?.text ?? null,
        color: opts.find((o) => o.slug === "color")?.text ?? null,
      },
    });
  }
  return variants.length;
}
