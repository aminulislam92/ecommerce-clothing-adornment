import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  EXPENSE_CATEGORY_LABEL,
  dhakaToday,
  monthLabel,
  parseMonth,
  shiftMonth,
} from "@/lib/expenses";
import { profitBy, profitSummary, type ProfitSummary } from "@/lib/profit";
import { formatBDT } from "@/lib/format";
import { COURIER_LABEL, type CourierId } from "@/lib/courier/types";
import {
  RANGES,
  SOURCE_LABEL,
  adSourceLabel,
  adsReport,
  courierReport,
  isPaidMedium,
  parseRange,
  productReport,
  rangeStart,
  salesReport,
  stockInsights,
  stockReport,
  DEAD_DAYS,
  type StockLine,
} from "@/lib/reports";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "রিপোর্ট" };

const TABS = [
  { value: "sales", label: "বিক্রি" },
  { value: "products", label: "পণ্য" },
  { value: "stock", label: "স্টক" },
  { value: "courier", label: "কুরিয়ার" },
  { value: "ads", label: "বিজ্ঞাপন ও উৎস" },
  { value: "profit", label: "লাভ-ক্ষতি" },
] as const;
type Tab = (typeof TABS)[number]["value"];

export default function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  return (
    <Suspense fallback={<Skeleton className="h-[500px] w-full" />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

const dayFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  weekday: "short",
  timeZone: "UTC",
});
const num = (v: number) => v.toLocaleString("bn-BD");

async function Reports({
  searchParams,
}: {
  searchParams: PageProps<"/admin/reports">["searchParams"];
}) {
  const user = await requirePermission("reports:view");
  const canProfit = can(user.role, "reports:profit");
  const tabs = TABS.filter((t) => t.value !== "profit" || canProfit);
  const sp = await searchParams;
  const tab: Tab = tabs.some((t) => t.value === sp.tab) ? (sp.tab as Tab) : "sales";
  const range = parseRange(sp.range);
  const by = sp.by === "brand" ? "brand" : "category";
  const view = (["low", "out", "dead"] as const).find((v) => v === sp.view) ?? "groups";
  const from = rangeStart(Number(range));
  const href = (p: Record<string, string>) =>
    `/admin/reports?${new URLSearchParams({ tab, range, ...(tab === "stock" ? { by, view } : {}), ...p }).toString()}`;

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">রিপোর্ট</h1>
        <p className="text-muted-foreground text-sm">
          কোন পণ্য চলছে, কোনটা ফেরত আসছে, কুরিয়ারে কত টাকা আটকে আছে — এক জায়গায়।
        </p>
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b" aria-label="রিপোর্টের ধরন">
        {tabs.map((t) => (
          <Link
            key={t.value}
            href={href({ tab: t.value })}
            aria-current={tab === t.value ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap",
              tab === t.value
                ? "border-primary text-foreground"
                : "text-muted-foreground border-transparent",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "profit" ? null : tab !== "stock" ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="সময়">
          {RANGES.map((r) => (
            <Link
              key={r.value}
              href={href({ range: r.value })}
              aria-current={range === r.value ? "true" : undefined}
              className={cn(
                "h-8 rounded-full border px-3 text-sm leading-8",
                range === r.value && "bg-primary text-primary-foreground border-primary",
              )}
            >
              গত {r.label}
            </Link>
          ))}
        </div>
      ) : null}

      {tab === "sales" ? <Sales from={from} /> : null}
      {tab === "products" ? <Products from={from} /> : null}
      {tab === "stock" ? <Stock by={by} view={view} href={href} /> : null}
      {tab === "courier" ? <Courier from={from} /> : null}
      {tab === "ads" ? <Ads from={from} /> : null}
      {tab === "profit" ? (
        <Profit month={parseMonth(sp.month)} by={sp.by === "category" ? "category" : "product"} />
      ) : null}
    </div>
  );
}

function Box({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-background rounded-xl border p-4">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
      {sub ? <p className="text-muted-foreground mt-0.5 text-xs">{sub}</p> : null}
    </div>
  );
}

function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">{children}</table>
    </div>
  );
}
const th = "px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap";
const thR = "px-3 py-2 text-right font-medium text-muted-foreground whitespace-nowrap";
const td = "px-3 py-2";
const tdR = "px-3 py-2 text-right tabular-nums whitespace-nowrap";

function Empty({ text }: { text: string }) {
  return (
    <p className="bg-background text-muted-foreground rounded-xl border p-6 text-center text-sm">
      {text}
    </p>
  );
}

async function Sales({ from }: { from: Date }) {
  const { days, bySource } = await salesReport(from);
  const t = days.reduce(
    (a, d) => ({
      orders: a.orders + d.orders,
      sales: a.sales + d.sales,
      delivered: a.delivered + d.delivered,
      cancelled: a.cancelled + d.cancelled,
      returned: a.returned + d.returned,
    }),
    { orders: 0, sales: 0, delivered: 0, cancelled: 0, returned: 0 },
  );
  const valid = t.orders - t.cancelled - t.returned;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Box
          label="মোট অর্ডার"
          value={num(t.orders)}
          sub={`বাতিল ${num(t.cancelled)} · ফেরত ${num(t.returned)}`}
        />
        <Box label="বিক্রি" value={formatBDT(t.sales)} sub="বাতিল ও ফেরত বাদে" />
        <Box label="ডেলিভারি হয়েছে" value={formatBDT(t.delivered)} />
        <Box label="গড় অর্ডার" value={formatBDT(valid > 0 ? t.sales / valid : 0)} />
      </div>

      {bySource.length > 0 ? (
        <section className="bg-background rounded-xl border p-4">
          <h2 className="mb-2 font-semibold">কোথা থেকে অর্ডার আসছে</h2>
          <ul className="grid gap-1.5 text-sm">
            {bySource
              .sort((a, b) => b.sales - a.sales)
              .map((s) => (
                <li key={s.source} className="flex justify-between gap-2">
                  <span>{SOURCE_LABEL[s.source] ?? s.source}</span>
                  <span className="tabular-nums">
                    {num(s.orders)}টি · {formatBDT(s.sales)}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      {days.length === 0 ? (
        <Empty text="এই সময়ে কোনো অর্ডার নেই।" />
      ) : (
        <TableWrap>
          <thead className="border-b">
            <tr>
              <th className={th}>দিন</th>
              <th className={thR}>অর্ডার</th>
              <th className={thR}>বিক্রি</th>
              <th className={thR}>ডেলিভারি</th>
              <th className={thR}>বাতিল</th>
              <th className={thR}>ফেরত</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {days.map((d) => (
              <tr key={d.day}>
                <td className={cn(td, "whitespace-nowrap")}>{dayFmt.format(new Date(d.day))}</td>
                <td className={tdR}>{num(d.orders)}</td>
                <td className={tdR}>{formatBDT(d.sales)}</td>
                <td className={tdR}>{formatBDT(d.delivered)}</td>
                <td className={tdR}>{d.cancelled ? num(d.cancelled) : "—"}</td>
                <td className={tdR}>{d.returned ? num(d.returned) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </>
  );
}

function rateTone(r: number | null) {
  if (r === null) return "text-muted-foreground";
  if (r >= 85) return "text-emerald-700";
  if (r >= 70) return "text-amber-700";
  return "text-destructive font-semibold";
}

async function Products({ from }: { from: Date }) {
  const rows = await productReport(from);
  if (rows.length === 0) return <Empty text="এই সময়ে কোনো পণ্য বিক্রি হয়নি।" />;
  const risky = rows.filter((r) => r.successRate !== null && r.successRate < 70 && r.returned >= 2);
  return (
    <>
      {risky.length > 0 ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <span className="font-semibold">{num(risky.length)}টি পণ্য বেশি ফেরত আসছে</span> — ছবি,
          সাইজ বা বর্ণনা ঠিক আছে কিনা দেখুন:{" "}
          {risky
            .slice(0, 3)
            .map((r) => r.name)
            .join(", ")}
        </p>
      ) : null}
      <TableWrap>
        <thead className="border-b">
          <tr>
            <th className={th}>পণ্য</th>
            <th className={thR}>বিক্রি (ডেলিভারি)</th>
            <th className={thR}>চলমান</th>
            <th className={thR}>ফেরত</th>
            <th className={thR}>বাতিল</th>
            <th className={thR}>সফলতা</th>
            <th className={thR}>আয়</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.key}>
              <td className={cn(td, "min-w-48")}>
                {r.productId ? (
                  <Link href={`/admin/products/${r.productId}`} className="hover:underline">
                    {r.name}
                  </Link>
                ) : (
                  r.name
                )}
              </td>
              <td className={tdR}>{num(r.sold)}</td>
              <td className={tdR}>{r.inProgress ? num(r.inProgress) : "—"}</td>
              <td className={tdR}>{r.returned ? num(r.returned) : "—"}</td>
              <td className={tdR}>{r.cancelled ? num(r.cancelled) : "—"}</td>
              <td className={cn(tdR, rateTone(r.successRate))}>
                {r.successRate === null ? "—" : `${num(r.successRate)}%`}
              </td>
              <td className={tdR}>{formatBDT(r.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <p className="text-muted-foreground text-xs">
        সফলতা = ডেলিভারি ÷ (ডেলিভারি + ফেরত)। ৭০%-এর নিচে হলে লাল দেখায়।
      </p>
    </>
  );
}

const STOCK_VIEWS = [
  { value: "groups", label: "সারাংশ" },
  { value: "low", label: "কম স্টক — কত আনবেন" },
  { value: "out", label: "শেষ" },
  { value: "dead", label: "অনেকদিন বিক্রি নেই" },
] as const;

async function Stock({
  by,
  view,
  href,
}: {
  by: "category" | "brand";
  view: (typeof STOCK_VIEWS)[number]["value"];
  href: (p: Record<string, string>) => string;
}) {
  const [{ groups, total }, ins] = await Promise.all([stockReport(by), stockInsights()]);
  if (groups.length === 0) return <Empty text="এখনো কোনো পণ্য নেই।" />;
  const chip = (active: boolean) =>
    cn(
      "h-8 rounded-full border px-3 text-sm leading-8 whitespace-nowrap",
      active && "bg-primary text-primary-foreground border-primary",
    );
  const counts = { groups: null, low: ins.low.length, out: ins.out.length, dead: ins.dead.length };
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Box label="মোট পিস" value={num(total.stock)} sub={`${num(total.products)}টি পণ্য`} />
        <Box
          label="স্টকের দাম (কেনা দামে)"
          value={formatBDT(total.costValue)}
          sub={total.noCost ? `${num(total.noCost)} পিসের কেনা দাম নেই` : "আটকে থাকা টাকা"}
        />
        <Box label="স্টকের দাম (বিক্রি দামে)" value={formatBDT(total.value)} sub="সব বিক্রি হলে" />
        <Box
          label="কম / শেষ"
          value={`${num(ins.low.length)} / ${num(ins.out.length)}`}
          sub="ভ্যারিয়েন্ট"
        />
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="স্টকের রিপোর্ট">
        {STOCK_VIEWS.map((v) => (
          <Link
            key={v.value}
            href={href({ view: v.value })}
            aria-current={view === v.value ? "true" : undefined}
            className={chip(view === v.value)}
          >
            {v.label}
            {counts[v.value] ? ` (${num(counts[v.value]!)})` : ""}
          </Link>
        ))}
      </div>

      {view === "groups" ? (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="ভাগ">
            {(
              [
                ["category", "ক্যাটাগরি অনুযায়ী"],
                ["brand", "ব্র্যান্ড অনুযায়ী"],
              ] as const
            ).map(([v, l]) => (
              <Link
                key={v}
                href={href({ by: v })}
                aria-current={by === v ? "true" : undefined}
                className={chip(by === v)}
              >
                {l}
              </Link>
            ))}
          </div>
          <TableWrap>
            <thead className="border-b">
              <tr>
                <th className={th}>{by === "category" ? "ক্যাটাগরি" : "ব্র্যান্ড"}</th>
                <th className={thR}>পণ্য</th>
                <th className={thR}>ভ্যারিয়েন্ট</th>
                <th className={thR}>শেষ</th>
                <th className={thR}>পিস</th>
                <th className={thR}>কেনা দামে</th>
                <th className={thR}>বিক্রি দামে</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {groups.map((g) => (
                <tr key={g.name}>
                  <td className={td}>{g.name}</td>
                  <td className={tdR}>{num(g.products)}</td>
                  <td className={tdR}>{num(g.variants)}</td>
                  <td className={cn(tdR, g.outOfStock > 0 && "text-destructive")}>
                    {g.outOfStock ? num(g.outOfStock) : "—"}
                  </td>
                  <td className={tdR}>{num(g.stock)}</td>
                  <td className={tdR}>
                    {formatBDT(g.costValue)}
                    {g.noCost ? <span className="text-amber-700">*</span> : null}
                  </td>
                  <td className={tdR}>{formatBDT(g.value)}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <p className="text-muted-foreground text-xs">
            শুধু চালু পণ্য ও ভ্যারিয়েন্ট। * কিছু পিসের কেনা দাম নেই — সেগুলো কেনা দামের হিসাবে ধরা হয়নি।
          </p>
        </>
      ) : (
        <StockLines
          view={view}
          lines={view === "low" ? ins.low : view === "out" ? ins.out : ins.dead}
        />
      )}
    </>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

function StockLines({ view, lines }: { view: "low" | "out" | "dead"; lines: StockLine[] }) {
  if (!lines.length)
    return (
      <Empty
        text={
          view === "low"
            ? "কোনো পণ্যের স্টক কম নেই।"
            : view === "out"
              ? "কোনো পণ্যের স্টক শেষ হয়নি।"
              : `সব পণ্যই গত ${num(DEAD_DAYS)} দিনে বিক্রি হয়েছে।`
        }
      />
    );
  const suggestTotal = lines.reduce((s, l) => s + l.suggest, 0);
  return (
    <>
      <TableWrap>
        <thead className="border-b">
          <tr>
            <th className={th}>পণ্য</th>
            <th className={thR}>স্টক</th>
            <th className={thR}>৩০ দিনে বিক্রি</th>
            {view === "dead" ? (
              <>
                <th className={thR}>শেষ বিক্রি</th>
                <th className={thR}>আটকে আছে</th>
              </>
            ) : (
              <>
                <th className={thR}>চলবে</th>
                <th className={thR}>আনুন</th>
              </>
            )}
          </tr>
        </thead>
        <tbody className="divide-y">
          {lines.slice(0, 200).map((l) => (
            <tr key={l.variantId}>
              <td className={td}>
                <Link
                  href={`/admin/products/${l.productId}`}
                  className="underline-offset-4 hover:underline"
                >
                  {l.name}
                </Link>
                <span className="text-muted-foreground block text-xs">
                  {l.label ? `${l.label} · ` : ""}
                  {l.sku}
                </span>
              </td>
              <td className={cn(tdR, l.stock === 0 && "text-destructive")}>{num(l.stock)}</td>
              <td className={tdR}>{l.sold30 ? num(l.sold30) : "—"}</td>
              {view === "dead" ? (
                <>
                  <td className={tdR}>{l.lastSale ? dateFmt.format(l.lastSale) : "কখনো না"}</td>
                  <td className={tdR}>{l.costValue === null ? "—" : formatBDT(l.costValue)}</td>
                </>
              ) : (
                <>
                  <td
                    className={cn(tdR, l.daysLeft !== null && l.daysLeft < 7 && "text-destructive")}
                  >
                    {l.stock === 0 ? "শেষ" : l.daysLeft === null ? "—" : `${num(l.daysLeft)} দিন`}
                  </td>
                  <td className={cn(tdR, "font-medium")}>
                    {l.suggest ? `${num(l.suggest)} পিস` : "—"}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <p className="text-muted-foreground text-xs">
        {view === "dead"
          ? `পণ্যটা অন্তত ${num(DEAD_DAYS)} দিন পুরনো আর এর মধ্যে একটাও বিক্রি হয়নি। ছাড় দিয়ে বা বান্ডেলে বিক্রি করে টাকা ছাড়ানো যায়।`
          : `"চলবে" = গত ৩০ দিনের বিক্রির হারে। "আনুন" = আরও ৩০ দিন চলার মতো আনতে কত লাগবে${suggestTotal ? ` (মোট ${num(suggestTotal)} পিস)` : ""}।`}{" "}
        {view !== "dead" ? (
          <Link
            href="/admin/purchases/new"
            className="text-primary underline-offset-4 hover:underline"
          >
            নতুন ক্রয় করুন
          </Link>
        ) : null}
      </p>
    </>
  );
}

async function Courier({ from }: { from: Date }) {
  const rows = await courierReport(from);
  if (rows.length === 0) return <Empty text="এই সময়ে কুরিয়ারে কোনো পার্সেল যায়নি।" />;
  const collected = rows.reduce((s, r) => s + r.codCollected, 0);
  const pending = rows.reduce((s, r) => s + r.codPending, 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Box
          label="ডেলিভারি হয়েছে (COD)"
          value={formatBDT(collected)}
          sub="কুরিয়ার থেকে পাওনা/পেয়েছেন"
        />
        <Box label="পথে আছে (COD)" value={formatBDT(pending)} sub="এখনো আদায় হয়নি" />
      </div>
      <TableWrap>
        <thead className="border-b">
          <tr>
            <th className={th}>কুরিয়ার</th>
            <th className={thR}>পাঠানো</th>
            <th className={thR}>ডেলিভারি</th>
            <th className={thR}>পথে</th>
            <th className={thR}>ফেরত</th>
            <th className={thR}>সফলতা</th>
            <th className={thR}>আদায় (COD)</th>
            <th className={thR}>বাকি (COD)</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.courier}>
              <td className={td}>
                {r.courier === "manual"
                  ? "নিজে পাঠানো"
                  : (COURIER_LABEL[r.courier as CourierId] ?? r.courier)}
              </td>
              <td className={tdR}>{num(r.booked)}</td>
              <td className={tdR}>{num(r.delivered)}</td>
              <td className={tdR}>{num(r.inTransit)}</td>
              <td className={tdR}>{r.returned ? num(r.returned) : "—"}</td>
              <td className={cn(tdR, rateTone(r.successRate))}>
                {r.successRate === null ? "—" : `${num(r.successRate)}%`}
              </td>
              <td className={tdR}>{formatBDT(r.codCollected)}</td>
              <td className={tdR}>{formatBDT(r.codPending)}</td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <p className="text-muted-foreground text-xs">
        কুরিয়ারের পেমেন্ট আসলে কুরিয়ারের প্যানেলের সাথে “আদায়” মিলিয়ে নিন। টাকা = বিল − অগ্রিম।
      </p>
    </>
  );
}

async function Ads({ from }: { from: Date }) {
  const [rows, spendRows] = await Promise.all([
    adsReport(from),
    prisma.expense.groupBy({
      by: ["campaign"],
      where: { category: "ADS", date: { gte: new Date(from.toISOString().slice(0, 10)) } },
      _sum: { amount: true },
    }),
  ]);
  const spend = new Map(spendRows.map((r) => [r.campaign ?? "", Number(r._sum.amount ?? 0)]));
  const totalSpend = [...spend.values()].reduce((a, b) => a + b, 0);
  const matched = new Set<string>();
  if (rows.length === 0) return <Empty text="এই সময়ে ওয়েবসাইটে কোনো অর্ডার আসেনি।" />;
  const paid = rows.filter((r) => isPaidMedium(r.medium));
  const sum = (rs: typeof rows, k: "orders" | "delivered" | "deliveredRevenue") =>
    rs.reduce((s, r) => s + r[k], 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Box
          label="বিজ্ঞাপন থেকে অর্ডার"
          value={num(sum(paid, "orders"))}
          sub={`মোট ওয়েবসাইট অর্ডার ${num(sum(rows, "orders"))}`}
        />
        <Box label="বিজ্ঞাপনের অর্ডার ডেলিভারি" value={num(sum(paid, "delivered"))} sub="আসল বিক্রি" />
        <Box
          label="বিজ্ঞাপন থেকে আসল বিক্রি"
          value={formatBDT(sum(paid, "deliveredRevenue"))}
          sub="ডেলিভারি হওয়া অর্ডারের টাকা"
        />
        <Box
          label="বিজ্ঞাপনের খরচ"
          value={formatBDT(totalSpend)}
          sub={
            totalSpend
              ? `ROAS ${(sum(paid, "deliveredRevenue") / totalSpend).toLocaleString("bn-BD", { maximumFractionDigits: 1 })}x`
              : 'খরচ পাতায় "বিজ্ঞাপন" খাতে লিখুন'
          }
        />
      </div>
      <TableWrap>
        <thead className="border-b">
          <tr>
            <th className={th}>উৎস</th>
            <th className={th}>ক্যাম্পেইন</th>
            <th className={thR}>অর্ডার</th>
            <th className={thR}>বিক্রি (বাতিল ছাড়া)</th>
            <th className={thR}>ডেলিভারি</th>
            <th className={thR}>ফেরত</th>
            <th className={thR}>বাতিল</th>
            <th className={thR}>সফলতা</th>
            <th className={thR}>খরচ</th>
            <th className={thR}>ROAS</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => {
            const sp = r.campaign && !matched.has(r.campaign) ? spend.get(r.campaign) : undefined;
            if (sp !== undefined) matched.add(r.campaign!);
            return (
              <tr key={`${r.source}|${r.campaign ?? ""}`}>
                <td className={td}>
                  {adSourceLabel(r.source)}
                  {isPaidMedium(r.medium) ? (
                    <span className="ml-1.5 rounded-full bg-sky-100 px-1.5 py-0.5 text-xs text-sky-900">
                      বিজ্ঞাপন
                    </span>
                  ) : null}
                </td>
                <td className={cn(td, "max-w-56 truncate")} title={r.campaign ?? undefined}>
                  {r.campaign ?? "—"}
                </td>
                <td className={tdR}>{num(r.orders)}</td>
                <td className={tdR}>{formatBDT(r.revenue)}</td>
                <td className={tdR}>{num(r.delivered)}</td>
                <td className={tdR}>{r.returned ? num(r.returned) : "—"}</td>
                <td className={tdR}>{r.cancelled ? num(r.cancelled) : "—"}</td>
                <td className={cn(tdR, rateTone(r.successRate))}>
                  {r.successRate === null ? "—" : `${num(r.successRate)}%`}
                </td>
                <td className={tdR}>{sp ? formatBDT(sp) : "—"}</td>
                <td className={cn(tdR, sp && r.deliveredRevenue < sp && "text-destructive")}>
                  {sp
                    ? `${(r.deliveredRevenue / sp).toLocaleString("bn-BD", { maximumFractionDigits: 1 })}x`
                    : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </TableWrap>
      {totalSpend && [...spend.keys()].some((k) => !matched.has(k)) ? (
        <p className="text-muted-foreground text-xs">
          ক্যাম্পেইন না মেলা বিজ্ঞাপন খরচ:{" "}
          {formatBDT(
            [...spend.entries()].filter(([k]) => !matched.has(k)).reduce((a, [, v]) => a + v, 0),
          )}{" "}
          — খরচ লেখার সময় ক্যাম্পেইনের নাম utm_campaign-এর মতো দিলে আলাদা ROAS দেখাবে।
        </p>
      ) : null}
      <p className="text-muted-foreground text-xs">
        ROAS = ডেলিভারি হওয়া বিক্রি ÷ বিজ্ঞাপনের খরচ। বিজ্ঞাপনের লিংকে utm_source আর utm_campaign দিলে
        ক্যাম্পেইন আলাদা দেখায়। ফেসবুক বিজ্ঞাপনে URL parameters-এ দিন:
        utm_source=facebook&amp;utm_medium=paid&amp;utm_campaign=
        {"{{campaign.name}}"}
      </p>
    </>
  );
}

// ---------- লাভ-ক্ষতি ----------

function change(now: number, before: number) {
  if (!before) return undefined;
  const pct = Math.round(((now - before) / Math.abs(before)) * 100);
  return `আগের মাসের চেয়ে ${pct >= 0 ? "+" : ""}${num(pct)}%`;
}

async function Profit({ month, by }: { month: string; by: "product" | "category" }) {
  await requirePermission("reports:profit");
  const thisMonth = dhakaToday().slice(0, 7);
  const prevMonth = shiftMonth(month, -1);
  const [s, prev, rows] = await Promise.all([
    profitSummary(month),
    profitSummary(prevMonth),
    profitBy(month, by),
  ]);
  const base = `/admin/reports?tab=profit&month=${month}`;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex items-center gap-2" aria-label="মাস">
          <Link
            href={`/admin/reports?tab=profit&month=${prevMonth}&by=${by}`}
            className="hover:bg-muted rounded-full border px-3 py-1 text-sm"
          >
            ← {monthLabel(prevMonth)}
          </Link>
          <span className="px-2 font-semibold">{monthLabel(month)}</span>
          {month < thisMonth ? (
            <Link
              href={`/admin/reports?tab=profit&month=${shiftMonth(month, 1)}&by=${by}`}
              className="hover:bg-muted rounded-full border px-3 py-1 text-sm"
            >
              {monthLabel(shiftMonth(month, 1))} →
            </Link>
          ) : null}
        </nav>
        <a
          href={`/admin/reports/profit-csv?month=${month}`}
          className="hover:bg-muted rounded-full border px-3 py-1 text-sm"
          download
        >
          CSV ডাউনলোড
        </a>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Box
          label="নিট লাভ"
          value={formatBDT(s.netProfit)}
          sub={change(s.netProfit, prev.netProfit) ?? "সব খরচ বাদে"}
        />
        <Box
          label="বিক্রি"
          value={formatBDT(s.revenue)}
          sub={change(s.revenue, prev.revenue) ?? `${num(s.orders)}টি অর্ডার ডেলিভারি`}
        />
        <Box
          label="মোট লাভ"
          value={formatBDT(s.grossProfit)}
          sub={
            s.revenue
              ? `বিক্রির ${num(Math.round((s.grossProfit / s.revenue) * 100))}% — কেনা দাম বাদে`
              : "কেনা দাম বাদে"
          }
        />
        <Box
          label="খরচ"
          value={formatBDT(s.expenseTotal + s.returnCharges + s.courierFees + s.damagedStock)}
          sub={change(
            s.expenseTotal + s.returnCharges + s.courierFees + s.damagedStock,
            prev.expenseTotal + prev.returnCharges + prev.courierFees + prev.damagedStock,
          )}
        />
      </div>

      {s.noCostUnits > 0 ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          {formatBDT(s.noCostSales)} টাকার বিক্রির ({num(s.noCostUnits)} পিস) কেনা দাম জানা নেই —
          সেগুলোর কেনা দাম শূন্য ধরা হয়েছে, তাই লাভ আসলের চেয়ে বেশি দেখাচ্ছে।{" "}
          <Link href="/admin/products/stock" className="font-medium underline">
            কেনা দাম বসান
          </Link>
        </p>
      ) : null}

      <ProfitStatement s={s} prev={prev} />

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="ভাগ">
        {(
          [
            ["product", "পণ্য অনুযায়ী"],
            ["category", "ক্যাটাগরি অনুযায়ী"],
          ] as const
        ).map(([v, l]) => (
          <Link
            key={v}
            href={`${base}&by=${v}`}
            aria-current={by === v ? "true" : undefined}
            className={cn(
              "h-8 rounded-full border px-3 text-sm leading-8",
              by === v && "bg-primary text-primary-foreground border-primary",
            )}
          >
            {l}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <Empty text={`${monthLabel(month)}-এ কোনো অর্ডার ডেলিভারি হয়নি।`} />
      ) : (
        <TableWrap>
          <thead className="border-b">
            <tr>
              <th className={th}>{by === "product" ? "পণ্য" : "ক্যাটাগরি"}</th>
              <th className={thR}>পিস</th>
              <th className={thR}>বিক্রি</th>
              <th className={thR}>কেনা দাম</th>
              <th className={thR}>লাভ</th>
              <th className={thR}>মার্জিন</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={td}>{r.name}</td>
                <td className={tdR}>{num(r.units)}</td>
                <td className={tdR}>{formatBDT(r.sales)}</td>
                <td className={tdR}>
                  {r.cost === null ? (
                    <span className="text-amber-700">কেনা দাম নেই</span>
                  ) : (
                    formatBDT(r.cost)
                  )}
                </td>
                <td className={cn(tdR, r.profit !== null && r.profit < 0 && "text-destructive")}>
                  {r.profit === null ? "—" : formatBDT(r.profit)}
                </td>
                <td className={cn(tdR, r.margin !== null && r.margin < 15 && "text-destructive")}>
                  {r.margin === null ? "—" : `${num(r.margin)}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      <p className="text-muted-foreground text-xs">
        বিক্রি ধরা হয় যে মাসে অর্ডার ডেলিভারি হয়েছে। পরে ফেরত এলে সে মাসের বিক্রি থেকে বাদ পড়ে। কেনা
        দাম = বিক্রির দিনের কেনা দাম। কুরিয়ারের চার্জ আসে কুরিয়ার পাতায় &ldquo;টাকা বুঝে নিন&rdquo; থেকে
        — সেখানে লিখলে খরচ পাতায় আবার &ldquo;কুরিয়ার বিল&rdquo; লিখবেন না। পণ্যের তালিকায় ছাড় আর
        ডেলিভারি চার্জ ধরা হয়নি।
      </p>
    </>
  );
}

function ProfitStatement({ s, prev }: { s: ProfitSummary; prev: ProfitSummary }) {
  type Line = {
    label: string;
    now: number;
    before: number;
    sign?: 1 | -1;
    total?: boolean;
    sub?: string;
  };
  const lines: Line[] = [
    {
      label: `পণ্য বিক্রি (${num(s.orders)}টি অর্ডার)`,
      now: s.productSales,
      before: prev.productSales,
    },
    { label: "ছাড়", now: s.discount, before: prev.discount, sign: -1 },
    { label: "ডেলিভারি চার্জ আদায়", now: s.deliveryIncome, before: prev.deliveryIncome },
    { label: "মোট বিক্রি", now: s.revenue, before: prev.revenue, total: true },
    { label: "কাস্টমারকে টাকা ফেরত", now: s.refunds, before: prev.refunds, sign: -1 },
    { label: "কেনা দাম", now: s.cogs, before: prev.cogs, sign: -1 },
    {
      label: "ফেরত এসে স্টকে ওঠা মাল",
      now: s.restockedCost,
      before: prev.restockedCost,
      sub: "কেনা দাম থেকে বাদ",
    },
    { label: "মোট লাভ", now: s.grossProfit, before: prev.grossProfit, total: true },
    {
      label: "ফেরতের চার্জ",
      now: s.returnCharges,
      before: prev.returnCharges,
      sign: -1,
      sub: "কুরিয়ার ফেরত + কাস্টমারের ফেরত আনা",
    },
    {
      label: "কুরিয়ারের চার্জ",
      now: s.courierFees,
      before: prev.courierFees,
      sign: -1,
      sub: "টাকা বুঝে নেওয়ার সময় কাটা",
    },
    { label: "নষ্ট/হারানো মাল", now: s.damagedStock, before: prev.damagedStock, sign: -1 },
    ...[...new Set([...s.expenses, ...prev.expenses].map((e) => e.category))].map((c) => ({
      label: EXPENSE_CATEGORY_LABEL[c as keyof typeof EXPENSE_CATEGORY_LABEL] ?? c,
      now: s.expenses.find((e) => e.category === c)?.amount ?? 0,
      before: prev.expenses.find((e) => e.category === c)?.amount ?? 0,
      sign: -1 as const,
      sub: "খরচ",
    })),
    { label: "নিট লাভ", now: s.netProfit, before: prev.netProfit, total: true },
  ];
  const show = (l: Line, v: number) =>
    l.sign === -1 ? (v ? `− ${formatBDT(v)}` : "—") : formatBDT(v);
  return (
    <TableWrap>
      <caption className="sr-only">লাভ-ক্ষতির হিসাব</caption>
      <thead className="border-b">
        <tr>
          <th className={th}>হিসাব</th>
          <th className={thR}>এই মাস</th>
          <th className={thR}>আগের মাস</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {lines
          .filter((l) => l.total || l.now || l.before)
          .map((l) => (
            <tr key={l.label} className={cn(l.total && "bg-muted/50 font-semibold")}>
              <td className={td}>
                {l.label}
                {l.sub ? (
                  <span className="text-muted-foreground ml-1.5 text-xs">{l.sub}</span>
                ) : null}
              </td>
              <td className={cn(tdR, l.total && l.now < 0 && "text-destructive")}>
                {show(l, l.now)}
              </td>
              <td className={cn(tdR, "text-muted-foreground")}>{show(l, l.before)}</td>
            </tr>
          ))}
      </tbody>
    </TableWrap>
  );
}
