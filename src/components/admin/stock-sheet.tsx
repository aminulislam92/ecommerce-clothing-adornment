"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { saveStockSheet } from "@/actions/admin/stock";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Row = {
  variantId: string;
  productId: string;
  title: string;
  label: string | null;
  sku: string;
  image: string | null;
  price: number;
  cost: string;
  stock: number;
  isActive: boolean;
};

const n = (v: number) => v.toLocaleString("bn-BD");

export function StockSheet({ rows }: { rows: Row[] }) {
  // সার্ভার থেকে নতুন সারি এলে (পেজ/ছাঁকুনি বদল) ফর্ম নতুন করে
  const key = rows.map((r) => `${r.variantId}:${r.stock}:${r.cost}`).join(",");
  return <Sheet key={key} rows={rows} />;
}

function Sheet({ rows }: { rows: Row[] }) {
  const [cost, setCost] = useState<Record<string, string>>(
    Object.fromEntries(rows.map((r) => [r.variantId, r.cost])),
  );
  const [stock, setStock] = useState<Record<string, string>>(
    Object.fromEntries(rows.map((r) => [r.variantId, String(r.stock)])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const changed = rows.filter(
    (r) => cost[r.variantId] !== r.cost || stock[r.variantId] !== String(r.stock),
  );

  function save() {
    const payload = changed.map((r) => ({
      variantId: r.variantId,
      ...(cost[r.variantId] !== r.cost ? { costPrice: cost[r.variantId] ?? "" } : {}),
      ...(stock[r.variantId] !== String(r.stock)
        ? { stock: stock[r.variantId], expectedStock: r.stock }
        : {}),
    }));
    start(async () => {
      const res = await saveStockSheet(payload);
      if (res.ok) {
        setErrors({});
        toast.success(res.message);
        return;
      }
      const errs: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.fieldErrors ?? {})) {
        const [i, field] = k.split(".");
        const row = changed[Number(i)];
        if (row && v?.[0]) errs[`${row.variantId}.${field}`] = v[0];
      }
      setErrors(errs);
      toast.error(res.error);
    });
  }

  if (rows.length === 0)
    return (
      <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
        এই ছাঁকুনিতে কিছু নেই
      </p>
    );

  return (
    <div className="grid gap-3">
      <div className="bg-background overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-muted-foreground border-b text-left">
            <tr>
              <th className="p-2 font-normal">পণ্য</th>
              <th className="p-2 text-right font-normal">বিক্রয়মূল্য</th>
              <th className="w-36 p-2 font-normal">কেনা দাম (৳)</th>
              <th className="p-2 text-right font-normal">মার্জিন</th>
              <th className="w-28 p-2 font-normal">স্টক (গুনে)</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => {
              const c = Number(cost[r.variantId]);
              const margin =
                cost[r.variantId] && c >= 0 && r.price > 0 ? (r.price - c) / r.price : null;
              const dirty = cost[r.variantId] !== r.cost || stock[r.variantId] !== String(r.stock);
              const costErr = errors[`${r.variantId}.costPrice`];
              const stockErr = errors[`${r.variantId}.stock`];
              return (
                <tr
                  key={r.variantId}
                  className={cn(dirty && "bg-amber-50/60", !r.isActive && "opacity-60")}
                >
                  <td className="p-2">
                    <div className="flex items-center gap-2">
                      {r.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.image} alt="" className="size-10 rounded border object-cover" />
                      ) : (
                        <div className="bg-muted size-10 rounded border" />
                      )}
                      <div className="min-w-0">
                        <Link
                          href={`/admin/products/${r.productId}`}
                          className="line-clamp-1 font-medium underline-offset-4 hover:underline"
                        >
                          {r.title}
                        </Link>
                        <p className="text-muted-foreground text-xs">
                          {r.label ? `${r.label} · ` : ""}
                          <span className="font-mono">{r.sku}</span>
                          {!r.isActive ? " · বন্ধ" : ""}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="p-2 text-right tabular-nums">৳{n(r.price)}</td>
                  <td className="p-2">
                    <Input
                      aria-label={`${r.title} ${r.label ?? ""} কেনা দাম`}
                      type="number"
                      min={0}
                      step="0.01"
                      value={cost[r.variantId] ?? ""}
                      aria-invalid={!!costErr}
                      onChange={(e) => setCost((s) => ({ ...s, [r.variantId]: e.target.value }))}
                      className="h-9"
                    />
                    {costErr ? <p className="text-destructive text-xs">{costErr}</p> : null}
                  </td>
                  <td
                    className={cn(
                      "p-2 text-right tabular-nums",
                      margin !== null && margin < 0 && "text-rose-700",
                      margin !== null && margin >= 0 && margin < 0.15 && "text-amber-700",
                    )}
                  >
                    {margin === null ? "—" : `${n(Math.round(margin * 100))}%`}
                  </td>
                  <td className="p-2">
                    <Input
                      aria-label={`${r.title} ${r.label ?? ""} স্টক`}
                      type="number"
                      min={0}
                      step={1}
                      value={stock[r.variantId] ?? ""}
                      aria-invalid={!!stockErr}
                      onChange={(e) => setStock((s) => ({ ...s, [r.variantId]: e.target.value }))}
                      className="h-9"
                    />
                    {stockErr ? <p className="text-destructive text-xs">{stockErr}</p> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="bg-background/95 sticky bottom-0 flex items-center justify-between gap-3 rounded-xl border p-3 backdrop-blur">
        <p className="text-muted-foreground text-sm">
          {changed.length
            ? `${n(changed.length)}টি সারিতে বদল — স্টকের বদল খাতায় "গণনা" হিসেবে উঠবে`
            : "দাম বা স্টক বদলালে এখানে সেভ বোতাম চালু হবে"}
        </p>
        <Button type="button" disabled={!changed.length || pending} onClick={save}>
          {pending ? "সেভ হচ্ছে…" : "সেভ করুন"}
        </Button>
      </div>
    </div>
  );
}
