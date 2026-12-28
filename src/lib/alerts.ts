import { prisma } from "@/lib/prisma";
import type { AlertKind } from "@/generated/prisma/enums";
import { getIntegrations } from "@/lib/integrations";
import { sendSms } from "@/lib/sms";
import { formatBDT } from "@/lib/format";
import { DEFAULT_LOW_STOCK } from "@/lib/stock";
import { supplierBalances } from "@/lib/supplier-balance";
import { courierLabel, dueByCourier } from "@/lib/couriers";
import { ALERT_PERMISSION, SMS_ALERT_KINDS, type SmsAlertKind } from "@/lib/alert-labels";
import { permissionsFor } from "@/lib/permissions";
import type { Role } from "@/generated/prisma/enums";

export { ALERT_KIND_LABEL, ALERT_PERMISSION, SMS_ALERT_KINDS } from "@/lib/alert-labels";

// ───────── সেটিংস (Setting টেবিলে "alerts") ─────────

export type AlertSettings = {
  sms: Record<SmsAlertKind, boolean>;
  dailySummary: boolean; // রাত ৯টায় দিনের সারাংশ মালিকের ফোনে
  stuckDays: number; // কুরিয়ারে এত দিনের বেশি থাকলে
  incompleteThreshold: number; // এতগুলো নতুন অসম্পূর্ণ অর্ডার জমলে
  courierDueDays: number; // ডেলিভারির এত দিন পরেও কুরিয়ার টাকা না দিলে
  courierDueAmount: number; // কোনো কুরিয়ারে পাওনা এত টাকা ছাড়ালে
  returnStuckDays: number; // ফেরত আসছে, এত দিনেও দোকানে পৌঁছায়নি
  returnRate: number; // গত ৭ দিনে কোনো কুরিয়ারে ফেরত এত % ছাড়ালে
};

const SMS_DEFAULT: Record<SmsAlertKind, boolean> = {
  ONLINE_PAYMENT: true,
  OUT_OF_STOCK: true,
  LOW_STOCK: false,
  COURIER_RETURN: false,
  STUCK_SHIPPED: false,
  INCOMPLETE: false,
  SUPPLIER_DUE: false,
  PURCHASE_DUE: false,
  COURIER_DUE: false,
  RETURN_NOT_RECEIVED: false,
  RETURN_RATE: false,
  SETTLEMENT_SHORT: true,
};

export async function getAlertSettings(): Promise<AlertSettings> {
  const row = await prisma.setting.findUnique({ where: { key: "alerts" } });
  const v = (row?.value ?? {}) as Partial<AlertSettings>;
  const sms = { ...SMS_DEFAULT };
  for (const k of SMS_ALERT_KINDS) if (typeof v.sms?.[k] === "boolean") sms[k] = v.sms[k];
  const int = (x: unknown, d: number, min: number, max: number) =>
    typeof x === "number" && Number.isInteger(x) && x >= min && x <= max ? x : d;
  return {
    sms,
    dailySummary: typeof v.dailySummary === "boolean" ? v.dailySummary : false,
    stuckDays: int(v.stuckDays, 5, 2, 30),
    incompleteThreshold: int(v.incompleteThreshold, 5, 1, 100),
    courierDueDays: int(v.courierDueDays, 7, 1, 60),
    courierDueAmount: int(v.courierDueAmount, 50000, 1000, 10_000_000),
    returnStuckDays: int(v.returnStuckDays, 7, 2, 60),
    returnRate: int(v.returnRate, 30, 5, 90),
  };
}

export async function saveAlertSettings(s: AlertSettings) {
  await prisma.setting.upsert({
    where: { key: "alerts" },
    update: { value: s as object },
    create: { key: "alerts", value: s as object },
  });
}

// ───────── নোটিফিকেশন তৈরি ─────────

export type AlertInput = {
  kind: AlertKind;
  title: string;
  body?: string;
  href?: string;
  refKey: string;
};

/**
 * নোটিফিকেশন — একই refKey দুবার হয় না। নতুন হলে, সেটিংসে চালু থাকলে মালিকের ফোনে SMS।
 * কখনো exception ছোড়ে না: অর্ডার/পেমেন্টের কাজ আটকায় না।
 */
export async function raiseAlert(a: AlertInput, settings?: AlertSettings): Promise<boolean> {
  try {
    const r = await prisma.adminAlert.createMany({
      data: [
        {
          kind: a.kind,
          title: a.title.slice(0, 200),
          body: a.body?.slice(0, 500) ?? null,
          href: a.href ?? null,
          permission: ALERT_PERMISSION[a.kind],
          refKey: a.refKey.slice(0, 190),
        },
      ],
      skipDuplicates: true,
    });
    if (!r.count) return false;
    if ((SMS_ALERT_KINDS as readonly string[]).includes(a.kind)) {
      const s = settings ?? (await getAlertSettings());
      if (s.sms[a.kind as SmsAlertKind]) {
        const { sms } = await getIntegrations();
        if (sms.ownerPhone)
          await sendSms({
            to: sms.ownerPhone,
            message: `${a.title}${a.body ? ` — ${a.body}` : ""}`.slice(0, 300),
            purpose: `ALERT_${a.kind}`,
          });
      }
    }
    return true;
  } catch (e) {
    console.error("[alert]", e);
    return false;
  }
}

// ───────── পড়া / না-পড়া ─────────

export function alertWhere(role: Role) {
  return { permission: { in: permissionsFor(role) as string[] } };
}

export async function unreadAlertCount(user: { id: string; role: Role }) {
  const u = await prisma.user.findUnique({
    where: { id: user.id },
    select: { alertsReadAt: true },
  });
  return prisma.adminAlert.count({
    where: {
      ...alertWhere(user.role),
      ...(u?.alertsReadAt ? { createdAt: { gt: u.alertsReadAt } } : {}),
    },
  });
}

// ───────── স্টক কম/শেষ ─────────

/**
 * স্টক সীমার নিচে নামলে একবার, শেষ হলে আরেকবার; স্টক উঠে গেলে আবার শুরু।
 * variantIds না দিলে সব — ক্রন থেকে। শর্তসহ আপডেটে একসাথে দুবার চললেও একটাই নোটিফিকেশন।
 */
export async function checkStockAlerts(variantIds?: string[], settings?: AlertSettings) {
  const rows = await prisma.productVariant.findMany({
    where: {
      ...(variantIds ? { id: { in: variantIds } } : {}),
      isActive: true,
      product: { isActive: true },
    },
    select: {
      id: true,
      sku: true,
      label: true,
      stock: true,
      lowStockAt: true,
      stockAlert: true,
      product: { select: { id: true, name: true } },
    },
  });
  let raised = 0;
  for (const v of rows) {
    const level = v.stock <= 0 ? 2 : v.stock <= (v.lowStockAt ?? DEFAULT_LOW_STOCK) ? 1 : 0;
    if (level === v.stockAlert) continue;
    if (level < v.stockAlert) {
      // স্টক বেড়েছে — পরের বার নামলে আবার জানানো হবে
      await prisma.productVariant.updateMany({
        where: { id: v.id, stockAlert: v.stockAlert },
        data: { stockAlert: level },
      });
      continue;
    }
    const claimed = await prisma.productVariant.updateMany({
      where: { id: v.id, stockAlert: { lt: level } },
      data: { stockAlert: level },
    });
    if (!claimed.count) continue;
    const name = `${v.product.name}${v.label ? ` (${v.label})` : ""}`;
    const ok = await raiseAlert(
      {
        kind: level === 2 ? "OUT_OF_STOCK" : "LOW_STOCK",
        title: level === 2 ? `স্টক শেষ: ${name}` : `স্টক কম: ${name}`,
        body: level === 2 ? `SKU ${v.sku}` : `আর ${bn(v.stock)}টি আছে — SKU ${v.sku}`,
        href: `/admin/products/${v.product.id}`,
        refKey: `stock:${v.id}:${level}:${Date.now()}`,
      },
      settings,
    );
    if (ok) raised++;
  }
  return raised;
}

// ───────── ক্রন: সময় ধরে যেগুলো ─────────

const bn = (n: number) => n.toLocaleString("bn-BD");
const dhakaDate = (now: number) => new Date(now + 6 * 3600e3).toISOString().slice(0, 10);

export async function scanAlerts(now = Date.now()) {
  const s = await getAlertSettings();
  const out: Record<string, number> = {};
  out.stock = await checkStockAlerts(undefined, s);

  // কুরিয়ারে আটকে আছে — অনেকগুলো হলেও দিনে একটা নোটিফিকেশন (একটা হলে সেটার নাম), কুরিয়ারভেদে ভাগ
  const cut = new Date(now - s.stuckDays * 864e5);
  const stuckWhere = {
    status: "SHIPPED" as const,
    OR: [{ shippedAt: { lt: cut } }, { shippedAt: null, updatedAt: { lt: cut } }],
  };
  const [byCourier, oldest] = await Promise.all([
    prisma.order.groupBy({ by: ["courierName"], where: stuckWhere, _count: { _all: true } }),
    prisma.order.findFirst({
      where: stuckWhere,
      orderBy: [{ shippedAt: "asc" }, { updatedAt: "asc" }],
      select: { id: true, orderNumber: true, customerName: true, updatedAt: true, shippedAt: true },
    }),
  ]);
  const stuckCount = byCourier.reduce((a, c) => a + c._count._all, 0);
  const split = byCourier
    .sort((x, y) => y._count._all - x._count._all)
    .map((c) => `${courierLabel(c.courierName)} ${bn(c._count._all)}`)
    .join(", ");
  out.stuck =
    oldest &&
    (await raiseAlert(
      stuckCount === 1
        ? {
            kind: "STUCK_SHIPPED",
            title: `${oldest.orderNumber} কুরিয়ারে ${bn(Math.floor((now - (oldest.shippedAt ?? oldest.updatedAt).getTime()) / 864e5))} দিন ধরে`,
            body: `${oldest.customerName} (${split}) — কুরিয়ারের সাথে কথা বলুন`,
            href: `/admin/orders/${oldest.id}`,
            refKey: `stuck:${dhakaDate(now)}`,
          }
        : {
            kind: "STUCK_SHIPPED",
            title: `${bn(stuckCount)}টি অর্ডার কুরিয়ারে ${bn(s.stuckDays)} দিনের বেশি`,
            body: `${split} — সবচেয়ে পুরনো ${oldest.orderNumber}`,
            href: "/admin/couriers",
            refKey: `stuck:${dhakaDate(now)}`,
          },
      s,
    ))
      ? 1
      : 0;

  // কুরিয়ারের কাছে টাকা পাওনা — বেশি দিন আটকে বা অনেক টাকা জমলে, কুরিয়ারপ্রতি দিনে একটা
  out.courierDue = 0;
  for (const d of await dueByCourier()) {
    const days = d.oldest ? Math.floor((now - d.oldest.getTime()) / 864e5) : 0;
    const old = days >= s.courierDueDays;
    const big = d.amount >= s.courierDueAmount;
    if (!old && !big) continue;
    if (
      await raiseAlert(
        {
          kind: "COURIER_DUE",
          title: `${d.label}-এর কাছে ${formatBDT(d.amount)} পাওনা`,
          body: `${bn(d.count)}টি ডেলিভারির টাকা আসেনি${old ? ` — সবচেয়ে পুরনো ${bn(days)} দিন` : ""}`,
          href: `/admin/couriers?courier=${encodeURIComponent(d.courier)}&view=due`,
          refKey: `courier-due:${d.courier}:${dhakaDate(now)}`,
        },
        s,
      )
    )
      out.courierDue++;
  }

  // ফেরত আসছে, কিন্তু অনেকদিনেও দোকানে পৌঁছায়নি — দিনে একটা
  const retCut = new Date(now - s.returnStuckDays * 864e5);
  const retStuck = await prisma.order.groupBy({
    by: ["courierName"],
    where: {
      status: "RETURN_PENDING",
      OR: [{ returningAt: { lt: retCut } }, { returningAt: null, updatedAt: { lt: retCut } }],
    },
    _count: { _all: true },
  });
  const retTotal = retStuck.reduce((a, c) => a + c._count._all, 0);
  out.returnStuck =
    retTotal > 0 &&
    (await raiseAlert(
      {
        kind: "RETURN_NOT_RECEIVED",
        title: `${bn(retTotal)}টি ফেরত পার্সেল ${bn(s.returnStuckDays)} দিনেও দোকানে পৌঁছায়নি`,
        body: `${retStuck.map((c) => `${courierLabel(c.courierName)} ${bn(c._count._all)}`).join(", ")} — কুরিয়ারের কাছে খোঁজ নিন`,
        href: "/admin/returns",
        refKey: `ret-stuck:${dhakaDate(now)}`,
      },
      s,
    ))
      ? 1
      : 0;

  // গত ৭ দিনে কোনো কুরিয়ারে ফেরতের হার বেশি — সপ্তাহে একটা (অন্তত ১০টা পার্সেল হলে)
  const week = new Date(now - 7 * 864e5);
  const [dl, rt] = await Promise.all([
    prisma.order.groupBy({
      by: ["courierName"],
      where: { courierName: { not: null }, status: "DELIVERED", deliveredAt: { gte: week } },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["courierName"],
      where: {
        courierName: { not: null },
        status: { in: ["RETURN_PENDING", "RETURNED"] },
        returningAt: { gte: week },
      },
      _count: { _all: true },
    }),
  ]);
  const wk = new Date(now + 6 * 3600e3);
  const weekKey = new Date(wk.getTime() - ((wk.getUTCDay() + 1) % 7) * 864e5)
    .toISOString()
    .slice(0, 10);
  out.returnRate = 0;
  for (const r of rt) {
    const back = r._count._all;
    const ok = dl.find((x) => x.courierName === r.courierName)?._count._all ?? 0;
    const rate = Math.round((back / (back + ok)) * 100);
    if (back + ok < 10 || rate < s.returnRate) continue;
    if (
      await raiseAlert(
        {
          kind: "RETURN_RATE",
          title: `${courierLabel(r.courierName)}-এ ফেরত ${bn(rate)}% (গত ৭ দিন)`,
          body: `${bn(back + ok)}টির মধ্যে ${bn(back)}টি ফেরত — এলাকা বা কাস্টমার যাচাই দেখুন`,
          href: "/admin/couriers",
          refKey: `ret-rate:${r.courierName}:${weekKey}`,
        },
        s,
      )
    )
      out.returnRate++;
  }

  // অসম্পূর্ণ অর্ডার জমেছে — দিনে একবার
  const pile = await prisma.incompleteCheckout.count({ where: { status: "NEW" } });
  out.incomplete =
    pile >= s.incompleteThreshold &&
    (await raiseAlert(
      {
        kind: "INCOMPLETE",
        title: `${bn(pile)}টি অসম্পূর্ণ অর্ডার ফোনের অপেক্ষায়`,
        body: "কাস্টমারকে ফোন করে অর্ডার নিশ্চিত করুন",
        href: "/admin/orders/incomplete",
        refKey: `incomplete:${dhakaDate(now)}`,
      },
      s,
    ))
      ? 1
      : 0;

  // ক্রয়ের মাল আসার দিন পেরিয়েছে
  const today = new Date(`${dhakaDate(now)}T23:59:59+06:00`);
  const late = await prisma.purchase.findMany({
    where: { status: { in: ["ORDERED", "PARTIAL"] }, expectedAt: { lte: today } },
    select: { id: true, number: true, expectedAt: true, supplier: { select: { name: true } } },
    take: 50,
  });
  out.purchase = 0;
  for (const p of late)
    if (
      await raiseAlert(
        {
          kind: "PURCHASE_DUE",
          title: `${p.number}-এর মাল আসার কথা`,
          body: p.supplier ? `সাপ্লায়ার: ${p.supplier.name}` : undefined,
          href: `/admin/purchases/${p.id}`,
          refKey: `po:${p.id}:${p.expectedAt?.toISOString().slice(0, 10)}`,
        },
        s,
      )
    )
      out.purchase++;

  // সাপ্লায়ারের বাকি — সপ্তাহে একবার (শনিবার থেকে)
  const d = new Date(now + 6 * 3600e3);
  const weekStart = new Date(d.getTime() - ((d.getUTCDay() + 1) % 7) * 864e5)
    .toISOString()
    .slice(0, 10);
  const due = [...(await supplierBalances()).values()].reduce((a, b) => a + Math.max(0, b.due), 0);
  out.supplierDue =
    due > 0 &&
    (await raiseAlert(
      {
        kind: "SUPPLIER_DUE",
        title: `সাপ্লায়ারদের মোট বাকি ${formatBDT(due)}`,
        href: "/admin/suppliers",
        refKey: `due:${weekStart}`,
      },
      s,
    ))
      ? 1
      : 0;

  out.summary = (await sendDailySummary(now, s)) ? 1 : 0;
  return out;
}

/** রাত ৯টার পরে দিনে একবার — আজকের অর্ডার, ডেলিভারি, ফেরত আর স্টক */
export async function sendDailySummary(now = Date.now(), settings?: AlertSettings) {
  const s = settings ?? (await getAlertSettings());
  if (!s.dailySummary) return false;
  const hour = new Date(now + 6 * 3600e3).getUTCHours();
  if (hour < 21) return false;
  const { sms } = await getIntegrations();
  if (!sms.ownerPhone) return false;
  const date = dhakaDate(now);
  const from = new Date(`${date}T00:00:00+06:00`);
  // দিনে একটাই — আগে পাঠানো হলে SmsLog-এ থাকে
  const sent = await prisma.smsLog.count({
    where: { purpose: "DAILY_SUMMARY", createdAt: { gte: from } },
  });
  if (sent) return false;
  const dues = await dueByCourier();
  const [orders, delivered, returned, cancelled, low] = await Promise.all([
    prisma.order.aggregate({
      where: { createdAt: { gte: from }, status: { not: "CANCELLED" } },
      _count: { _all: true },
      _sum: { total: true },
    }),
    prisma.order.count({ where: { deliveredAt: { gte: from }, status: "DELIVERED" } }),
    prisma.order.count({ where: { status: "RETURN_PENDING", updatedAt: { gte: from } } }),
    prisma.order.count({ where: { status: "CANCELLED", updatedAt: { gte: from } } }),
    prisma.productVariant.count({
      where: { isActive: true, product: { isActive: true }, stockAlert: { gt: 0 } },
    }),
  ]);
  const message = `আজকের হিসাব (${date.slice(8)}/${date.slice(5, 7)}): ${[
    `অর্ডার ${orders._count._all}টি ${formatBDT(Number(orders._sum.total ?? 0))}`,
    `ডেলিভারি ${delivered}`,
    `ফেরত আসছে ${returned}`,
    `বাতিল ${cancelled}`,
    low ? `স্টক কম/শেষ ${low}টি` : "",
    dues.length
      ? `কুরিয়ারে পাওনা ${dues.map((d) => `${d.label} ${formatBDT(d.amount)}`).join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join(", ")}`;
  await sendSms({ to: sms.ownerPhone, message, purpose: "DAILY_SUMMARY" });
  return true;
}
