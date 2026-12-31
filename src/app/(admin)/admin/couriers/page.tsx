import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
import { formatBDT } from "@/lib/format";
import { getIntegrations, isSteadfastReady } from "@/lib/integrations";
import { steadfastBalanceAmount } from "@/lib/courier/steadfast";
import { isDemo } from "@/lib/demo";
import {
  VIEW_LABEL,
  courierCards,
  courierLabel,
  courierLines,
  type CourierCard,
  type CourierView,
} from "@/lib/couriers";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "কুরিয়ার" };
type SP = Record<string, string | string[] | undefined>;

const num = (v: number) => v.toLocaleString("bn-BD");
const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Dhaka",
});
const VIEWS = Object.keys(VIEW_LABEL) as CourierView[];

/** সার্ভারে একবার — কতদিন আগে তা দেখাতে */
function nowMs() {
  return Date.now();
}

function daysSince(d: Date | null, now: number) {
  return d ? Math.max(0, Math.floor((now - d.getTime()) / 864e5)) : null;
}

export default function CouriersPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <>
      <PageHeader
        title="কুরিয়ার"
        description="কোন কুরিয়ারে কত পার্সেল পথে, ডেলিভারির টাকা কত পাওনা, কত ফেরত আসছে।"
        actions={
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/admin/couriers/settlements" />}
          >
            টাকা বুঝে নেওয়ার খাতা
          </Button>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Dashboard({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("couriers:manage");
  const sp = await searchParams;
  const cards = await courierCards();
  const now = nowMs();
  const courier = typeof sp.courier === "string" ? sp.courier : null;
  const view = VIEWS.find((v) => v === sp.view) ?? null;

  if (cards.length === 0)
    return (
      <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
        এখনো কোনো পার্সেল কুরিয়ারে দেওয়া হয়নি।
      </p>
    );

  const totals = cards.reduce(
    (t, c) => ({
      transit: t.transit + c.transit,
      transitAmount: t.transitAmount + c.transitAmount,
      due: t.due + c.due,
      dueAmount: t.dueAmount + c.dueAmount,
      returning: t.returning + c.returning,
    }),
    { transit: 0, transitAmount: 0, due: 0, dueAmount: 0, returning: 0 },
  );

  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="bg-background rounded-xl border p-3">
          <p className="text-muted-foreground text-xs">সব কুরিয়ারে পথে</p>
          <p className="text-lg font-semibold tabular-nums">{num(totals.transit)}টি</p>
          <p className="text-muted-foreground text-xs">{formatBDT(totals.transitAmount)} তুলবে</p>
        </div>
        <div className="bg-background rounded-xl border p-3">
          <p className="text-muted-foreground text-xs">কুরিয়ারের কাছে পাওনা</p>
          <p className="text-lg font-semibold tabular-nums">{formatBDT(totals.dueAmount)}</p>
          <p className="text-muted-foreground text-xs">{num(totals.due)}টি ডেলিভারির টাকা আসেনি</p>
        </div>
        <div className="bg-background col-span-2 rounded-xl border p-3 lg:col-span-1">
          <p className="text-muted-foreground text-xs">ফেরত আসছে</p>
          <p className="text-lg font-semibold tabular-nums">{num(totals.returning)}টি</p>
          <p className="text-muted-foreground text-xs">দোকানে পৌঁছায়নি</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {cards.map((c) => (
          <CourierBox
            key={c.courier}
            c={c}
            now={now}
            active={courier === c.courier ? view : null}
          />
        ))}
      </div>

      {courier && view ? <Lines courier={courier} view={view} now={now} /> : null}

      <p className="text-muted-foreground text-xs">
        &ldquo;টাকা পাওনা&rdquo; = ডেলিভারি হয়েছে, কাস্টমার কুরিয়ারকে টাকা দিয়েছেন, কিন্তু কুরিয়ার থেকে
        টাকা বুঝে নেওয়া হয়নি। কুরিয়ার টাকা দিলে &ldquo;টাকা বুঝে নিন&rdquo; চেপে কোন কোন অর্ডারের টাকা
        এল তা মিলিয়ে রাখুন। এই হিসাব চালুর আগের ডেলিভারিগুলো বুঝে নেওয়া ধরা হয়েছে।
      </p>
    </div>
  );
}

function CourierBox({
  c,
  now,
  active,
}: {
  c: CourierCard;
  now: number;
  active: CourierView | null;
}) {
  const dueDays = daysSince(c.dueOldest, now);
  const retDays = daysSince(c.returningOldest, now);
  const link = (v: CourierView) =>
    `/admin/couriers?courier=${encodeURIComponent(c.courier)}&view=${v}`;
  const tile = (v: CourierView, value: string, sub: string, warn = false) => (
    <Link
      href={link(v)}
      aria-current={active === v ? "true" : undefined}
      className={cn(
        "hover:border-foreground/30 grid rounded-lg border p-2.5",
        active === v && "border-primary bg-primary/5",
        warn && "border-amber-300 bg-amber-50",
      )}
    >
      <span className="text-muted-foreground text-xs">{VIEW_LABEL[v]}</span>
      <span className="font-semibold tabular-nums">{value}</span>
      <span className="text-muted-foreground text-xs">{sub}</span>
    </Link>
  );
  return (
    <section aria-label={c.label} className="bg-background grid gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">{c.label}</h2>
          <p className="text-muted-foreground text-xs">
            গত ৩০ দিন: সফল {c.successRate === null ? "—" : `${num(c.successRate)}%`}
            {c.avgDays !== null ? ` · গড়ে ${num(c.avgDays)} দিনে ডেলিভারি` : ""}
            {c.lastSettlement ? ` · শেষ টাকা ${dateFmt.format(c.lastSettlement)}` : ""}
          </p>
        </div>
        {c.due ? (
          <Button
            size="sm"
            nativeButton={false}
            render={
              <Link href={`/admin/couriers/settle?courier=${encodeURIComponent(c.courier)}`} />
            }
          >
            টাকা বুঝে নিন
          </Button>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {tile(
          "transit",
          `${num(c.transit)}টি · ${formatBDT(c.transitAmount)}`,
          `০–৩ দিন ${num(c.transitAge[0])} · ৪–৭ দিন ${num(c.transitAge[1])} · ৮+ দিন ${num(c.transitAge[2])}`,
          c.transitAge[2] > 0,
        )}
        {tile(
          "due",
          formatBDT(c.dueAmount),
          c.due ? `${num(c.due)}টি · সবচেয়ে পুরনো ${num(dueDays ?? 0)} দিন` : "কিছু পাওনা নেই",
          (dueDays ?? 0) >= 7,
        )}
        {tile(
          "returning",
          `${num(c.returning)}টি`,
          c.returning ? `সবচেয়ে পুরনো ${num(retDays ?? 0)} দিন` : "দোকানে পৌঁছানোর অপেক্ষায় নেই",
          (retDays ?? 0) >= 7,
        )}
        {tile(
          "returned",
          `${num(c.returned30)}টি`,
          c.returnCharge30 ? `ফেরত চার্জ ${formatBDT(c.returnCharge30)}` : "ফেরত চার্জ নেই",
        )}
      </div>
      {c.courier === "steadfast" ? (
        <Suspense
          fallback={<p className="text-muted-foreground text-xs">স্টিডফাস্টের ব্যালান্স দেখা হচ্ছে…</p>}
        >
          <SteadfastBalance due={c.dueAmount} />
        </Suspense>
      ) : null}
    </section>
  );
}

/** স্টিডফাস্ট নিজের হিসাবে কত টাকা ধরে রেখেছে — নিজের পাওনার সাথে মেলাতে */
async function SteadfastBalance({ due }: { due: number }) {
  const i = await getIntegrations();
  // ডেমোতে মালিকের আসল স্টিডফাস্ট অ্যাকাউন্টের ব্যালান্স ভিজিটরদের দেখানো নয়
  if (isDemo() || !isSteadfastReady(i)) return null;
  const bal = await steadfastBalanceAmount(i.steadfast);
  if (bal === null)
    return <p className="text-muted-foreground text-xs">স্টিডফাস্টের ব্যালান্স পাওয়া যায়নি।</p>;
  const diff = Math.round(bal - due);
  return (
    <p className="text-xs">
      স্টিডফাস্টের হিসাবে আপনার ব্যালান্স <span className="font-medium">{formatBDT(bal)}</span>
      {Math.abs(diff) > 50 ? (
        <span className="text-muted-foreground">
          {" "}
          — এখানকার পাওনার সাথে {formatBDT(Math.abs(diff))} {diff > 0 ? "বেশি" : "কম"} (চার্জ কাটার
          পরের হিসাব বা এখানে না মেলানো ডেলিভারি হতে পারে)
        </span>
      ) : null}
    </p>
  );
}

async function Lines({ courier, view, now }: { courier: string; view: CourierView; now: number }) {
  const rows = await courierLines(courier, view);
  const total = rows.reduce((s, r) => s + (view === "returned" ? r.returnCharge : r.amount), 0);
  const sinceLabel =
    view === "transit"
      ? "কুরিয়ারে দেওয়া"
      : view === "due"
        ? "ডেলিভারি"
        : view === "returning"
          ? "ফেরত শুরু"
          : "ফেরত এল";
  return (
    <section className="grid gap-2" aria-label={`${courierLabel(courier)} — ${VIEW_LABEL[view]}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          {courierLabel(courier)} — {VIEW_LABEL[view]} ({num(rows.length)}টি)
        </h2>
        <a
          href={`/admin/couriers/export?courier=${encodeURIComponent(courier)}&view=${view}`}
          className="hover:bg-muted rounded-full border px-3 py-1 text-sm"
          download
        >
          CSV ডাউনলোড
        </a>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
          কিছু নেই
        </p>
      ) : (
        <div className="bg-background overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground border-b text-left">
              <tr>
                <th className="px-3 py-2 font-normal">অর্ডার</th>
                <th className="px-3 py-2 font-normal">কাস্টমার</th>
                <th className="px-3 py-2 font-normal">ট্র্যাকিং</th>
                <th className="px-3 py-2 font-normal">{sinceLabel}</th>
                <th className="px-3 py-2 text-right font-normal">
                  {view === "returned" ? "ফেরত চার্জ" : "টাকা"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => {
                const days = daysSince(r.since, now);
                return (
                  <tr key={r.id}>
                    <td className="px-3 py-2">
                      <Link
                        href={`/admin/orders/${r.id}`}
                        className="font-mono underline-offset-4 hover:underline"
                      >
                        {r.orderNumber}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      {r.customerName}
                      <span className="text-muted-foreground block text-xs">{r.customerPhone}</span>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {r.trackingId ?? r.consignmentId ?? "—"}
                      {r.courierStatus ? (
                        <span className="text-muted-foreground block">{r.courierStatus}</span>
                      ) : null}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-2 whitespace-nowrap",
                        (days ?? 0) >= 7 && view !== "returned" && "text-destructive",
                      )}
                    >
                      {r.since ? `${dateFmt.format(r.since)} (${num(days ?? 0)} দিন)` : "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatBDT(view === "returned" ? r.returnCharge : r.amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t font-medium">
              <tr>
                <td className="px-3 py-2" colSpan={4}>
                  মোট
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatBDT(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
