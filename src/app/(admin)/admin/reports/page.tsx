import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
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
  stockReport,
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
  await requirePermission("reports:view");
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.value === sp.tab) ? (sp.tab as Tab) : "sales";
  const range = parseRange(sp.range);
  const by = sp.by === "brand" ? "brand" : "category";
  const from = rangeStart(Number(range));
  const href = (p: Record<string, string>) =>
    `/admin/reports?${new URLSearchParams({ tab, range, ...(tab === "stock" ? { by } : {}), ...p }).toString()}`;

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">রিপোর্ট</h1>
        <p className="text-muted-foreground text-sm">
          কোন পণ্য চলছে, কোনটা ফেরত আসছে, কুরিয়ারে কত টাকা আটকে আছে — এক জায়গায়।
        </p>
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b" aria-label="রিপোর্টের ধরন">
        {TABS.map((t) => (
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

      {tab !== "stock" ? (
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
      ) : (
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
              className={cn(
                "h-8 rounded-full border px-3 text-sm leading-8",
                by === v && "bg-primary text-primary-foreground border-primary",
              )}
            >
              {l}
            </Link>
          ))}
        </div>
      )}

      {tab === "sales" ? <Sales from={from} /> : null}
      {tab === "products" ? <Products from={from} /> : null}
      {tab === "stock" ? <Stock by={by} /> : null}
      {tab === "courier" ? <Courier from={from} /> : null}
      {tab === "ads" ? <Ads from={from} /> : null}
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

async function Stock({ by }: { by: "category" | "brand" }) {
  const { groups, total } = await stockReport(by);
  if (groups.length === 0) return <Empty text="এখনো কোনো পণ্য নেই।" />;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Box label="মোট পিস" value={num(total.stock)} sub={`${num(total.products)}টি পণ্য`} />
        <Box label="স্টকের দাম" value={formatBDT(total.value)} sub="বিক্রয়মূল্যে" />
        <Box label="ভ্যারিয়েন্ট" value={num(total.variants)} />
        <Box label="স্টক শেষ" value={num(total.outOfStock)} sub="ভ্যারিয়েন্ট" />
      </div>
      <TableWrap>
        <thead className="border-b">
          <tr>
            <th className={th}>{by === "category" ? "ক্যাটাগরি" : "ব্র্যান্ড"}</th>
            <th className={thR}>পণ্য</th>
            <th className={thR}>ভ্যারিয়েন্ট</th>
            <th className={thR}>শেষ</th>
            <th className={thR}>পিস</th>
            <th className={thR}>স্টকের দাম</th>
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
              <td className={tdR}>{formatBDT(g.value)}</td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <p className="text-muted-foreground text-xs">
        শুধু চালু পণ্য। স্টকের দাম = পিস × বিক্রয়মূল্য (ছাড়ের দাম থাকলে সেটা)।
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
  const rows = await adsReport(from);
  if (rows.length === 0) return <Empty text="এই সময়ে ওয়েবসাইটে কোনো অর্ডার আসেনি।" />;
  const paid = rows.filter((r) => isPaidMedium(r.medium));
  const sum = (rs: typeof rows, k: "orders" | "delivered" | "deliveredRevenue") =>
    rs.reduce((s, r) => s + r[k], 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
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
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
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
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <p className="text-muted-foreground text-xs">
        বিজ্ঞাপনের লিংকে utm_source আর utm_campaign দিলে ক্যাম্পেইন আলাদা দেখায়। ফেসবুক বিজ্ঞাপনে URL
        parameters-এ দিন: utm_source=facebook&amp;utm_medium=paid&amp;utm_campaign=
        {"{{campaign.name}}"}
      </p>
    </>
  );
}
