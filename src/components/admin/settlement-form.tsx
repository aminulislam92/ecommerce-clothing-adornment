"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { createSettlement, deleteSettlement } from "@/actions/admin/couriers";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/admin/native-select";
import { uploadImage } from "@/components/admin/image-uploader";

export type SettleOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  trackingId: string | null;
  amount: number;
  delivered: string; // YYYY-MM-DD (ঢাকা)
  deliveredLabel: string;
};

type Errors = Record<string, string[] | undefined>;
const num = (v: number) => v.toLocaleString("bn-BD");
const toNum = (v: string) => {
  const n = Number(v.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export function SettlementForm({
  courier,
  courierName,
  orders,
  today,
}: {
  courier: string;
  courierName: string;
  orders: SettleOrder[];
  today: string;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [upTo, setUpTo] = useState("");
  const [v, setV] = useState({
    date: today,
    reference: "",
    method: "BANK",
    received: "",
    deliveryFee: "",
    codFee: "",
    returnFee: "",
    note: "",
    receipt: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  const expected = useMemo(
    () => orders.filter((o) => picked.has(o.id)).reduce((s, o) => s + o.amount, 0),
    [orders, picked],
  );
  const fees = toNum(v.deliveryFee) + toNum(v.codFee) + toNum(v.returnFee);
  const shouldGet = Math.round((expected - fees) * 100) / 100;
  const received = toNum(v.received);
  const diff = Math.round((received - shouldGet) * 100) / 100;
  const allPicked = orders.length > 0 && picked.size === orders.length;
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV({ ...v, [k]: e.target.value });

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await createSettlement({
            courier,
            date: v.date,
            reference: v.reference,
            method: v.method,
            received: v.received === "" ? "" : toNum(v.received),
            deliveryFee: toNum(v.deliveryFee),
            codFee: toNum(v.codFee),
            returnFee: toNum(v.returnFee),
            note: v.note,
            receipt: v.receipt,
            orderIds: [...picked],
          });
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
            return;
          }
          toast.success(r.message);
          router.push(`/admin/couriers/settlements/${r.data!.id}`);
        });
      }}
    >
      <section className="bg-background grid gap-3 rounded-xl border p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold">কোন কোন অর্ডারের টাকা এল</h2>
            <p className="text-muted-foreground text-sm">
              {courierName}-এর পেমেন্ট রিপোর্টের সাথে মিলিয়ে টিক দিন।
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="grid gap-1">
              <Label htmlFor="st-upto" className="text-xs">
                এই দিন পর্যন্ত ডেলিভারি সব বাছুন
              </Label>
              <Input
                id="st-upto"
                type="date"
                max={today}
                value={upTo}
                onChange={(e) => {
                  setUpTo(e.target.value);
                  if (e.target.value)
                    setPicked(
                      new Set(orders.filter((o) => o.delivered <= e.target.value).map((o) => o.id)),
                    );
                }}
                className="h-9 w-40"
              />
            </div>
          </div>
        </div>
        {errors.orderIds ? <p className="text-destructive text-sm">{errors.orderIds[0]}</p> : null}
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground border-b text-left">
              <tr>
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label="সব বাছুন"
                    checked={allPicked}
                    onChange={() =>
                      setPicked(allPicked ? new Set() : new Set(orders.map((o) => o.id)))
                    }
                    className="size-4"
                  />
                </th>
                <th className="px-3 py-2 font-normal">অর্ডার</th>
                <th className="px-3 py-2 font-normal">ট্র্যাকিং</th>
                <th className="px-3 py-2 font-normal">ডেলিভারি</th>
                <th className="px-3 py-2 text-right font-normal">কাস্টমার দিয়েছেন</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {orders.map((o) => (
                <tr key={o.id} className={cn(picked.has(o.id) && "bg-primary/5")}>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`${o.orderNumber} বাছুন`}
                      checked={picked.has(o.id)}
                      onChange={() => {
                        const n = new Set(picked);
                        if (n.has(o.id)) n.delete(o.id);
                        else n.add(o.id);
                        setPicked(n);
                      }}
                      className="size-4"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <span className="font-mono">{o.orderNumber}</span>
                    <span className="text-muted-foreground block text-xs">{o.customerName}</span>
                  </td>
                  <td className="px-3 py-2 text-xs">{o.trackingId ?? "—"}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{o.deliveredLabel}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatBDT(o.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm">
          বাছাই: <span className="font-medium">{num(picked.size)}টি</span> ·{" "}
          <span className="font-medium tabular-nums" data-testid="st-expected">
            {formatBDT(expected)}
          </span>
        </p>
      </section>

      <section className="bg-background grid gap-4 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-3">
        <h2 className="font-semibold sm:col-span-2 lg:col-span-3">কুরিয়ার কত দিল</h2>
        <div className="grid gap-1.5">
          <Label htmlFor="st-date">টাকা পাওয়ার দিন</Label>
          <Input
            id="st-date"
            type="date"
            max={today}
            value={v.date}
            onChange={set("date")}
            className="h-10"
            aria-invalid={!!errors.date}
          />
          {errors.date ? <p className="text-destructive text-xs">{errors.date[0]}</p> : null}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="st-method">কীভাবে এল</Label>
          <NativeSelect id="st-method" value={v.method} onChange={set("method")} className="h-10">
            <option value="BANK">ব্যাংক</option>
            <option value="BKASH">বিকাশ</option>
            <option value="NAGAD">নগদ</option>
            <option value="CASH">নগদ টাকা (হাতে)</option>
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="st-ref">কুরিয়ারের ইনভয়েস/পেমেন্ট নম্বর</Label>
          <Input id="st-ref" value={v.reference} onChange={set("reference")} className="h-10" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="st-dfee">ডেলিভারি চার্জ কাটল (৳)</Label>
          <Input
            id="st-dfee"
            inputMode="decimal"
            value={v.deliveryFee}
            onChange={set("deliveryFee")}
            className="h-10"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="st-cfee">COD চার্জ কাটল (৳)</Label>
          <Input
            id="st-cfee"
            inputMode="decimal"
            value={v.codFee}
            onChange={set("codFee")}
            className="h-10"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="st-rfee">ফেরত চার্জ কাটল (৳)</Label>
          <p className="text-muted-foreground text-xs">
            লাভ-ক্ষতিতে ফেরত চার্জ রিটার্ন পাতায় পার্সেল রিসিভের সময়ের হিসাব থেকে নেওয়া হয়
          </p>
          <Input
            id="st-rfee"
            inputMode="decimal"
            value={v.returnFee}
            onChange={set("returnFee")}
            className="h-10"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="st-received">হাতে/অ্যাকাউন্টে এল (৳)</Label>
          <div className="flex gap-2">
            <Input
              id="st-received"
              inputMode="decimal"
              value={v.received}
              onChange={set("received")}
              className="h-10"
              aria-invalid={!!errors.received}
            />
            {expected > 0 ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setV({ ...v, received: String(shouldGet) })}
              >
                হিসাবমতো
              </Button>
            ) : null}
          </div>
          {errors.received ? (
            <p className="text-destructive text-xs">{errors.received[0]}</p>
          ) : null}
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="st-note">নোট</Label>
          <Input id="st-note" value={v.note} onChange={set("note")} className="h-10" />
        </div>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">রসিদ/স্ক্রিনশট</span>
          {v.receipt ? (
            <div className="flex items-center gap-2">
              <a
                href={v.receipt}
                target="_blank"
                rel="noreferrer"
                className="text-primary text-sm underline"
              >
                দেখুন
              </a>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="রসিদ সরান"
                onClick={() => setV({ ...v, receipt: "" })}
              >
                <X className="size-4" />
              </Button>
            </div>
          ) : (
            <label className="hover:bg-muted flex h-10 cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 text-sm">
              {uploading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ImagePlus className="size-4" />
              )}
              {uploading ? "আপলোড হচ্ছে…" : "ছবি দিন (ঐচ্ছিক)"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="রসিদের ছবি"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setUploading(true);
                  const url = await uploadImage(f);
                  setUploading(false);
                  if (url) setV((s) => ({ ...s, receipt: url }));
                }}
              />
            </label>
          )}
        </div>
        <div
          className="bg-shelf grid gap-1 rounded-lg p-3 text-sm sm:col-span-2 lg:col-span-3"
          aria-live="polite"
        >
          <p>
            কাস্টমার দিয়েছেন {formatBDT(expected)} − চার্জ {formatBDT(fees)} ={" "}
            <span className="font-medium">আসার কথা {formatBDT(shouldGet)}</span>
          </p>
          {v.received !== "" && picked.size > 0 ? (
            <p
              data-testid="st-diff"
              className={cn(
                "font-medium",
                diff < -10 ? "text-destructive" : diff > 10 ? "text-amber-700" : "text-emerald-700",
              )}
            >
              {Math.abs(diff) <= 10
                ? "হিসাব মিলেছে"
                : diff < 0
                  ? `${formatBDT(-diff)} কম এসেছে`
                  : `${formatBDT(diff)} বেশি এসেছে — চার্জ ঠিক লেখা হয়েছে কিনা দেখুন`}
            </p>
          ) : null}
        </div>
      </section>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={pending || uploading || picked.size === 0}>
          {pending ? "সেভ হচ্ছে…" : `${num(picked.size)}টি অর্ডারের টাকা বুঝে নিন`}
        </Button>
      </div>
    </form>
  );
}

export function DeleteSettlementButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={() => {
        if (!confirm("এই টাকা বুঝে নেওয়া বাতিল করবেন? অর্ডারগুলো আবার পাওনার তালিকায় যাবে।")) return;
        start(async () => {
          const r = await deleteSettlement(id);
          if (r.ok) {
            toast.success(r.message);
            router.push("/admin/couriers/settlements");
          } else toast.error(r.error);
        });
      }}
    >
      বাতিল করুন
    </Button>
  );
}
