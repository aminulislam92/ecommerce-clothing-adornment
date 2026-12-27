"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  addSupplierPayment,
  cancelPurchase,
  closePurchase,
  deleteSupplierPayment,
  receivePurchase,
  savePurchase,
  saveSupplier,
  searchPurchaseVariants,
  type PurchasePick,
} from "@/actions/admin/purchases";
import { landedUnitCost, PAYMENT_METHOD_LABEL, purchaseTotals } from "@/lib/purchases";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/admin/native-select";

const n = (v: number) => v.toLocaleString("bn-BD", { maximumFractionDigits: 2 });
const tk = (v: number) => `৳${n(Math.round(v))}`;

function Err({ m }: { m?: string }) {
  return m ? <p className="text-destructive text-xs">{m}</p> : null;
}

// ───────── সাপ্লায়ার ─────────

export type SupplierValues = { name: string; phone: string; address: string; note: string };

export function SupplierForm({
  supplierId,
  initial,
  onSaved,
  compact = false,
}: {
  supplierId?: string;
  initial?: SupplierValues;
  onSaved?: (s: { id: string; name: string }) => void;
  compact?: boolean;
}) {
  const [v, setV] = useState<SupplierValues>(
    initial ?? { name: "", phone: "", address: "", note: "" },
  );
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  const pre = supplierId ? "es" : compact ? "qs" : "ns";
  return (
    <form
      className={cn("grid gap-3", !compact && "sm:grid-cols-2")}
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveSupplier(supplierId ?? null, v);
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            if (r.error) toast.error(r.error);
            return;
          }
          setErrors({});
          toast.success(r.message);
          if (r.data) onSaved?.({ id: r.data.id, name: v.name });
          if (!supplierId && !onSaved && r.data) router.push(`/admin/suppliers/${r.data.id}`);
          if (!supplierId && onSaved) setV({ name: "", phone: "", address: "", note: "" });
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={`${pre}-name`}>নাম *</Label>
        <Input
          id={`${pre}-name`}
          value={v.name}
          onChange={(e) => setV({ ...v, name: e.target.value })}
          aria-invalid={!!errors.name}
          className="h-10"
        />
        <Err m={errors.name?.[0]} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${pre}-phone`}>মোবাইল</Label>
        <Input
          id={`${pre}-phone`}
          type="tel"
          inputMode="tel"
          placeholder="01XXXXXXXXX"
          value={v.phone}
          onChange={(e) => setV({ ...v, phone: e.target.value })}
          aria-invalid={!!errors.phone}
          className="h-10"
        />
        <Err m={errors.phone?.[0]} />
      </div>
      {!compact ? (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor={`${pre}-addr`}>ঠিকানা</Label>
            <Input
              id={`${pre}-addr`}
              value={v.address}
              onChange={(e) => setV({ ...v, address: e.target.value })}
              className="h-10"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${pre}-note`}>নোট</Label>
            <Input
              id={`${pre}-note`}
              value={v.note}
              onChange={(e) => setV({ ...v, note: e.target.value })}
              placeholder="যেমন: বাকিতে দেয়, মাসের শেষে টাকা"
              className="h-10"
            />
          </div>
        </>
      ) : null}
      <div className={cn("flex gap-2", !compact && "sm:col-span-2")}>
        <Button type="submit" disabled={pending}>
          {pending ? "সেভ হচ্ছে…" : supplierId ? "সেভ করুন" : "সাপ্লায়ার যোগ করুন"}
        </Button>
      </div>
    </form>
  );
}

// ───────── ক্রয়ের ফর্ম ─────────

type Line = PurchasePick & { quantity: string; unitCost: string };

export type PurchaseInitial = {
  supplierId: string;
  expectedAt: string;
  extraCost: string;
  discount: string;
  note: string;
  lines: Line[];
};

export function PurchaseForm({
  purchaseId,
  status,
  suppliers: initialSuppliers,
  initial,
}: {
  purchaseId?: string;
  status?: string;
  suppliers: { id: string; name: string }[];
  initial?: PurchaseInitial;
}) {
  const router = useRouter();
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [supplierId, setSupplierId] = useState(initial?.supplierId ?? "");
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [lines, setLines] = useState<Line[]>(initial?.lines ?? []);
  const [extraCost, setExtra] = useState(initial?.extraCost ?? "");
  const [discount, setDiscount] = useState(initial?.discount ?? "");
  const [expectedAt, setExpectedAt] = useState(initial?.expectedAt ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();

  // পণ্য খোঁজা
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PurchasePick[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function onSearch(text: string) {
    setQ(text);
    if (timer.current) clearTimeout(timer.current);
    if (text.trim().length < 2) {
      setResults([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setSearching(true);
      try {
        setResults(await searchPurchaseVariants(text));
      } finally {
        setSearching(false);
      }
    }, 250);
  }
  function addLine(p: PurchasePick) {
    if (lines.some((l) => l.variantId === p.variantId)) {
      toast.message("এটা আগেই যোগ করা আছে — পরিমাণ বাড়িয়ে দিন");
      return;
    }
    setLines((ls) => [
      ...ls,
      { ...p, quantity: "1", unitCost: p.costPrice !== null ? String(p.costPrice) : "" },
    ]);
    setQ("");
    setResults([]);
  }
  const setLine = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const parsed = lines.map((l) => ({
    quantity: Math.max(0, Math.floor(Number(l.quantity) || 0)),
    unitCost: Math.max(0, Number(l.unitCost) || 0),
  }));
  const extra = Number(extraCost) || 0;
  const disc = Number(discount) || 0;
  const { subtotal, total } = purchaseTotals(parsed, extra, disc);
  const share = subtotal > 0 ? ((extra - disc) / subtotal) * 100 : 0;

  function submit(mode: "draft" | "order") {
    start(async () => {
      const r = await savePurchase(
        purchaseId ?? null,
        {
          supplierId,
          expectedAt,
          extraCost: extraCost || 0,
          discount: discount || 0,
          note,
          items: lines.map((l) => ({
            variantId: l.variantId,
            quantity: l.quantity,
            unitCost: l.unitCost,
          })),
        },
        mode,
      );
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        toast.error(r.error || "লাল চিহ্নিত ঘর ঠিক করুন");
        return;
      }
      setErrors({});
      toast.success(r.message);
      if (!purchaseId && r.data) router.push(`/admin/purchases/${r.data.id}`);
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="grid content-start gap-6">
        <Card>
          <CardHeader>
            <CardTitle>পণ্য</CardTitle>
            <CardDescription>
              নাম, SKU বা বারকোড লিখে খুঁজুন। কেনা দাম আগেরটা বসে থাকে — বদলাতে পারেন।
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                aria-label="পণ্য খুঁজুন"
                placeholder="যেমন: কুর্তি, ঝুমকা, SKU…"
                value={q}
                onChange={(e) => onSearch(e.target.value)}
                className="h-11 pl-9"
              />
              {q.trim().length >= 2 ? (
                <div className="bg-background absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-lg border shadow-lg">
                  {results.length === 0 ? (
                    <p className="text-muted-foreground p-3 text-sm">
                      {searching ? "খুঁজছি…" : "কিছু পাওয়া যায়নি"}
                    </p>
                  ) : (
                    <ul role="listbox" aria-label="খোঁজার ফল">
                      {results.map((p) => (
                        <li key={p.variantId}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={false}
                            onClick={() => addLine(p)}
                            className="hover:bg-muted flex w-full items-center gap-3 p-2 text-left text-sm"
                          >
                            {p.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.image} alt="" className="size-9 rounded object-cover" />
                            ) : (
                              <span className="bg-muted size-9 rounded" />
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">{p.title}</span>
                              <span className="text-muted-foreground block truncate text-xs">
                                {p.label ? `${p.label} · ` : ""}
                                {p.sku} · স্টক {n(p.stock)}
                                {p.costPrice !== null ? ` · কেনা ${tk(p.costPrice)}` : ""}
                              </span>
                            </span>
                            <Plus className="size-4 shrink-0" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>

            {lines.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-sm">
                  <thead className="text-muted-foreground text-left">
                    <tr>
                      <th className="p-1 font-normal">পণ্য</th>
                      <th className="w-24 p-1 font-normal">পরিমাণ</th>
                      <th className="w-32 p-1 font-normal">কেনা দাম (৳)</th>
                      <th className="p-1 text-right font-normal">মোট</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {lines.map((l, i) => (
                      <tr key={l.variantId} className="align-top">
                        <td className="p-1">
                          <p className="font-medium">{l.title}</p>
                          <p className="text-muted-foreground text-xs">
                            {l.label ? `${l.label} · ` : ""}
                            <span className="font-mono">{l.sku}</span> · এখন স্টক {n(l.stock)}
                          </p>
                          <Err m={errors[`items.${i}.variantId`]?.[0]} />
                        </td>
                        <td className="p-1">
                          <Input
                            aria-label={`${l.title} পরিমাণ`}
                            type="number"
                            min={1}
                            step={1}
                            value={l.quantity}
                            onChange={(e) => setLine(i, { quantity: e.target.value })}
                            aria-invalid={!!errors[`items.${i}.quantity`]}
                            className="h-9"
                          />
                          <Err m={errors[`items.${i}.quantity`]?.[0]} />
                        </td>
                        <td className="p-1">
                          <Input
                            aria-label={`${l.title} কেনা দাম`}
                            type="number"
                            min={0}
                            step="0.01"
                            value={l.unitCost}
                            onChange={(e) => setLine(i, { unitCost: e.target.value })}
                            aria-invalid={!!errors[`items.${i}.unitCost`]}
                            className="h-9"
                          />
                          <Err m={errors[`items.${i}.unitCost`]?.[0]} />
                        </td>
                        <td className="p-1 pt-3 text-right tabular-nums">
                          {tk((parsed[i]?.quantity ?? 0) * (parsed[i]?.unitCost ?? 0))}
                        </td>
                        <td className="p-1">
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`${l.title} সরান`}
                            onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                          >
                            <Trash2 className="text-destructive" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
                উপরে খুঁজে পণ্য যোগ করুন
              </p>
            )}
            <Err m={errors.items?.[0]} />
          </CardContent>
        </Card>
      </div>

      <div className="grid content-start gap-6">
        <Card>
          <CardHeader>
            <CardTitle>সাপ্লায়ার</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <NativeSelect
              aria-label="সাপ্লায়ার"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              aria-invalid={!!errors.supplierId}
              className="h-10"
            >
              <option value="">— বাছাই করুন —</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
            <Err m={errors.supplierId?.[0]} />
            {addingSupplier ? (
              <div className="bg-muted/40 rounded-lg p-3">
                <SupplierForm
                  compact
                  onSaved={(s) => {
                    setSuppliers((ls) => [...ls, s].sort((a, b) => a.name.localeCompare(b.name)));
                    setSupplierId(s.id);
                    setAddingSupplier(false);
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingSupplier(true)}
                className="text-primary w-fit text-sm underline-offset-4 hover:underline"
              >
                + নতুন সাপ্লায়ার
              </button>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="pu-expected">মাল আসার কথা</Label>
              <Input
                id="pu-expected"
                type="date"
                value={expectedAt}
                onChange={(e) => setExpectedAt(e.target.value)}
                className="h-10"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>হিসাব</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <div className="flex justify-between">
              <span>পণ্যের দাম</span>
              <span className="tabular-nums">{tk(subtotal)}</span>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pu-extra">গাড়ি ভাড়া / অন্য খরচ (৳)</Label>
              <Input
                id="pu-extra"
                type="number"
                min={0}
                step="0.01"
                value={extraCost}
                onChange={(e) => setExtra(e.target.value)}
                className="h-10"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pu-discount">সাপ্লায়ারের ছাড় (৳)</Label>
              <Input
                id="pu-discount"
                type="number"
                min={0}
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                aria-invalid={!!errors.discount}
                className="h-10"
              />
              <Err m={errors.discount?.[0]} />
            </div>
            <div className="flex justify-between border-t pt-3 text-base font-semibold">
              <span>মোট</span>
              <span className="tabular-nums">{tk(total)}</span>
            </div>
            {share !== 0 && subtotal > 0 ? (
              <p className="text-muted-foreground text-xs">
                ভাড়া/ছাড় পণ্যের দামে ভাগ হবে — প্রতিটির কেনা দাম {share > 0 ? "বাড়বে" : "কমবে"}{" "}
                {n(Math.abs(Math.round(share * 10) / 10))}%
              </p>
            ) : null}
            <div className="grid gap-1.5">
              <Label htmlFor="pu-note">নোট</Label>
              <Textarea
                id="pu-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-2">
          {status !== "ORDERED" ? (
            <Button type="button" size="lg" disabled={pending} onClick={() => submit("order")}>
              {pending ? "সেভ হচ্ছে…" : "অর্ডার দিন"}
            </Button>
          ) : (
            <Button type="button" size="lg" disabled={pending} onClick={() => submit("order")}>
              {pending ? "সেভ হচ্ছে…" : "পরিবর্তন সেভ করুন"}
            </Button>
          )}
          {status !== "ORDERED" ? (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => submit("draft")}
            >
              খসড়া হিসেবে রাখুন
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ───────── মাল বুঝে নেওয়া ─────────

export function ReceiveForm({
  purchaseId,
  items,
  subtotal,
  extraCost,
  discount,
}: {
  purchaseId: string;
  items: {
    id: string;
    title: string;
    label: string | null;
    sku: string;
    quantity: number;
    received: number;
    unitCost: number;
  }[];
  subtotal: number;
  extraCost: number;
  discount: number;
}) {
  const open = items.filter((i) => i.received < i.quantity);
  const [qty, setQty] = useState<Record<string, string>>(
    Object.fromEntries(open.map((i) => [i.id, String(i.quantity - i.received)])),
  );
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const units = open.reduce((s, i) => s + (Number(qty[i.id]) || 0), 0);
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await receivePurchase(purchaseId, {
            items: open.map((i) => ({ itemId: i.id, quantity: qty[i.id] || 0 })),
            note,
          });
          if (r.ok) toast.success(r.message);
          else toast.error(r.error || "লাল ঘর ঠিক করুন");
        });
      }}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="text-muted-foreground text-left">
            <tr>
              <th className="p-1 font-normal">পণ্য</th>
              <th className="p-1 text-right font-normal">বাকি</th>
              <th className="p-1 text-right font-normal">আসল কেনা দাম</th>
              <th className="w-28 p-1 font-normal">এখন এসেছে</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {open.map((i) => (
              <tr key={i.id}>
                <td className="p-1">
                  <p className="font-medium">{i.title}</p>
                  <p className="text-muted-foreground text-xs">
                    {i.label ? `${i.label} · ` : ""}
                    <span className="font-mono">{i.sku}</span>
                  </p>
                </td>
                <td className="p-1 text-right tabular-nums">{n(i.quantity - i.received)}</td>
                <td className="p-1 text-right tabular-nums" title="ভাড়া ও ছাড় ভাগ করে">
                  {tk(landedUnitCost(i.unitCost, subtotal, extraCost, discount))}
                </td>
                <td className="p-1">
                  <Input
                    aria-label={`${i.title} ${i.label ?? ""} এসেছে`}
                    type="number"
                    min={0}
                    step={1}
                    value={qty[i.id] ?? ""}
                    onChange={(e) => setQty((s) => ({ ...s, [i.id]: e.target.value }))}
                    className="h-9"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Input
        aria-label="নোট"
        placeholder="নোট (ঐচ্ছিক) — যেমন: ২টা ছেঁড়া ছিল, ফেরত দেওয়া হয়েছে"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="h-10"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || units <= 0}>
          {pending ? "হচ্ছে…" : `মাল বুঝে নিন (${n(units)} পিস)`}
        </Button>
        <p className="text-muted-foreground text-xs">স্টক বাড়বে আর গড় কেনা দাম হালনাগাদ হবে</p>
      </div>
    </form>
  );
}

// ───────── পরিশোধ ─────────

export function PaymentForm({
  supplierId,
  purchaseId,
  due,
  purchases,
}: {
  supplierId: string;
  purchaseId?: string;
  due: number;
  purchases?: { id: string; number: string }[];
}) {
  const [amount, setAmount] = useState(due > 0 ? String(due) : "");
  const [method, setMethod] = useState("CASH");
  const [paidAt, setPaidAt] = useState("");
  const [note, setNote] = useState("");
  const [forPurchase, setForPurchase] = useState(purchaseId ?? "");
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await addSupplierPayment(supplierId, forPurchase || null, {
            amount,
            method,
            paidAt,
            note,
          });
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            if (r.error) toast.error(r.error);
            return;
          }
          setErrors({});
          setAmount("");
          setNote("");
          toast.success(r.message);
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="pay-amount">টাকা (৳) *</Label>
        <Input
          id="pay-amount"
          type="number"
          min={0}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-invalid={!!errors.amount}
          className="h-10"
        />
        <Err m={errors.amount?.[0]} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="pay-method">কীভাবে</Label>
        <NativeSelect
          id="pay-method"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          className="h-10"
        >
          {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="pay-date">তারিখ</Label>
        <Input
          id="pay-date"
          type="date"
          value={paidAt}
          onChange={(e) => setPaidAt(e.target.value)}
          className="h-10"
        />
      </div>
      {purchases && !purchaseId ? (
        <div className="grid gap-1.5">
          <Label htmlFor="pay-po">কোন ক্রয়ের জন্য</Label>
          <NativeSelect
            id="pay-po"
            value={forPurchase}
            onChange={(e) => setForPurchase(e.target.value)}
            className="h-10"
          >
            <option value="">সাধারণ (কোনো নির্দিষ্ট ক্রয় নয়)</option>
            {purchases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.number}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : (
        <div className="grid gap-1.5">
          <Label htmlFor="pay-note">নোট</Label>
          <Input
            id="pay-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-10"
          />
        </div>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "সেভ হচ্ছে…" : "পরিশোধ লিখুন"}
        </Button>
      </div>
    </form>
  );
}

export function DeletePaymentButton({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      aria-label={`${label} মুছুন`}
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`${label} মুছবেন?`)) return;
        start(async () => {
          const r = await deleteSupplierPayment(id);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        });
      }}
    >
      <Trash2 className="text-destructive" />
    </Button>
  );
}

export function PurchaseStatusActions({
  purchaseId,
  status,
  received,
}: {
  purchaseId: string;
  status: string;
  received: boolean;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (
    fn: () => Promise<{ ok: boolean; message?: string; error?: string }>,
    confirm: string,
    back = false,
  ) => {
    if (!window.confirm(confirm)) return;
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(r.message);
        if (back) router.push("/admin/purchases");
      } else toast.error(r.error);
    });
  };
  if (status !== "PARTIAL" && status !== "DRAFT" && !(status === "ORDERED" && !received))
    return null;
  return (
    <div className="flex flex-wrap gap-2">
      {status === "PARTIAL" ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() =>
            run(
              () => closePurchase(purchaseId),
              "বাকি মাল আর আসবে না? যতটা এসেছে ততটার দাম ধরে ক্রয় বন্ধ হবে।",
            )
          }
        >
          বাকিটা আসবে না — বন্ধ করুন
        </Button>
      ) : null}
      {(status === "ORDERED" && !received) || status === "DRAFT" ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() =>
            run(
              () => cancelPurchase(purchaseId),
              status === "DRAFT" ? "খসড়াটি মুছে ফেলবেন?" : "ক্রয়টি বাতিল করবেন?",
              status === "DRAFT",
            )
          }
          className="text-destructive"
        >
          {status === "DRAFT" ? "খসড়া মুছুন" : "ক্রয় বাতিল"}
        </Button>
      ) : null}
    </div>
  );
}
