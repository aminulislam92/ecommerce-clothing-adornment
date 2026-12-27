"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  cancelReturn,
  closeReturn,
  createReturn,
  receiveCustomerReturn,
  recordRefund,
} from "@/actions/admin/returns";
import { REFUND_METHOD_LABEL, RETURN_REASON_LABEL, RETURN_TYPE_LABEL } from "@/lib/returns";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/admin/native-select";

const n = (v: number) => v.toLocaleString("bn-BD");
const tk = (v: number) => `৳${n(Math.round(v))}`;
type Errors = Record<string, string[] | undefined>;

export function CreateReturnForm({
  orderId,
  items,
}: {
  orderId: string;
  items: {
    id: string;
    title: string;
    label: string | null;
    quantity: number;
    left: number;
    unitPrice: number;
  }[];
}) {
  const router = useRouter();
  const [type, setType] = useState<"RETURN" | "EXCHANGE">("EXCHANGE");
  const [reason, setReason] = useState("SIZE");
  const [qty, setQty] = useState<Record<string, string>>(
    // একটাই পণ্য হলে সেটা আগে থেকে ১
    Object.fromEntries(items.map((i) => [i.id, items.length === 1 && i.left > 0 ? "1" : "0"])),
  );
  const [note, setNote] = useState("");
  const [shipping, setShipping] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  const value = items.reduce((s, i) => s + (Number(qty[i.id]) || 0) * i.unitPrice, 0);

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await createReturn(orderId, {
            type,
            reason,
            note,
            shippingCost: shipping || 0,
            items: items.map((i) => ({ orderItemId: i.id, quantity: qty[i.id] || 0 })),
          });
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error || "লাল ঘর ঠিক করুন");
            return;
          }
          toast.success(r.message);
          if (r.data) router.push(`/admin/returns/${r.data.id}`);
        });
      }}
    >
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-1 font-medium">কী চান কাস্টমার</legend>
        {(["EXCHANGE", "RETURN"] as const).map((k) => (
          <label
            key={k}
            className={cn(
              "flex cursor-pointer gap-2 rounded-lg border p-3 text-sm",
              type === k && "border-primary bg-primary/5",
            )}
          >
            <input type="radio" name="ret-type" checked={type === k} onChange={() => setType(k)} />
            {RETURN_TYPE_LABEL[k]}
          </label>
        ))}
      </fieldset>

      <section className="grid gap-2">
        <h2 className="font-medium">কোন পণ্য, কতগুলো</h2>
        <ul className="divide-y rounded-lg border">
          {items.map((i, k) => (
            <li key={i.id} className="flex items-center gap-3 p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{i.title}</p>
                <p className="text-muted-foreground text-xs">
                  {i.label ? `${i.label} · ` : ""}
                  অর্ডারে {n(i.quantity)}টি · {tk(i.unitPrice)}
                  {i.left < i.quantity ? ` · আগেই ফেরতে ${n(i.quantity - i.left)}টি` : ""}
                </p>
                {errors[`items.${k}.quantity`] ? (
                  <p className="text-destructive text-xs">{errors[`items.${k}.quantity`]![0]}</p>
                ) : null}
              </div>
              <Input
                aria-label={`${i.title} ${i.label ?? ""} কতগুলো`}
                type="number"
                min={0}
                step={1}
                disabled={i.left === 0}
                value={qty[i.id] ?? "0"}
                onChange={(e) => setQty((s) => ({ ...s, [i.id]: e.target.value }))}
                className="h-9 w-20"
              />
            </li>
          ))}
        </ul>
        {value ? <p className="text-muted-foreground text-sm">পণ্যের দাম: {tk(value)}</p> : null}
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="ret-reason">কারণ</Label>
          <NativeSelect
            id="ret-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-10"
          >
            {Object.entries(RETURN_REASON_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ret-ship">ফেরত আনার খরচ (৳)</Label>
          <Input
            id="ret-ship"
            type="number"
            min={0}
            step="1"
            value={shipping}
            onChange={(e) => setShipping(e.target.value)}
            placeholder="কাস্টমার নিজে দিলে খালি"
            aria-invalid={!!errors.shippingCost}
            className="h-10"
          />
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="ret-note">নোট</Label>
          <Input
            id="ret-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: L চান, M ফেরত দেবেন"
            className="h-10"
          />
        </div>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "সেভ হচ্ছে…" : type === "EXCHANGE" ? "বদল তৈরি করুন" : "ফেরত তৈরি করুন"}
        </Button>
      </div>
    </form>
  );
}

export function ReceiveCustomerReturn({
  returnId,
  items,
}: {
  returnId: string;
  items: { id: string; title: string; label: string | null; quantity: number }[];
}) {
  const [cond, setCond] = useState<Record<string, "RESELLABLE" | "DAMAGED">>(
    Object.fromEntries(items.map((i) => [i.id, "RESELLABLE"])),
  );
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await receiveCustomerReturn(returnId, {
            items: items.map((i) => ({ itemId: i.id, condition: cond[i.id] })),
          });
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        });
      }}
    >
      <ul className="divide-y rounded-lg border">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {i.title} × {n(i.quantity)}
              </p>
              {i.label ? <p className="text-muted-foreground text-xs">{i.label}</p> : null}
            </div>
            <div className="flex gap-1" role="radiogroup" aria-label={`${i.title} অবস্থা`}>
              {(
                [
                  ["RESELLABLE", "ভালো — স্টকে তুলুন"],
                  ["DAMAGED", "নষ্ট"],
                ] as const
              ).map(([k, label]) => (
                <label
                  key={k}
                  className={cn(
                    "cursor-pointer rounded-full border px-3 py-1.5 text-xs",
                    cond[i.id] === k &&
                      (k === "DAMAGED"
                        ? "border-rose-600 bg-rose-50"
                        : "border-primary bg-primary/10"),
                  )}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`cond-${i.id}`}
                    checked={cond[i.id] === k}
                    onChange={() => setCond((s) => ({ ...s, [i.id]: k }))}
                  />
                  {label}
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "হচ্ছে…" : "পণ্য হাতে পেয়েছি"}
        </Button>
      </div>
    </form>
  );
}

export function RefundForm({ returnId, suggested }: { returnId: string; suggested: number }) {
  const [amount, setAmount] = useState(suggested ? String(suggested) : "");
  const [method, setMethod] = useState("BKASH");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await recordRefund(returnId, { amount, method });
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            if (r.error) toast.error(r.error);
            return;
          }
          toast.success(r.message);
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="rf-amount">কত টাকা ফেরত (৳)</Label>
        <Input
          id="rf-amount"
          type="number"
          min={0}
          step="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-invalid={!!errors.amount}
          className="h-10 w-36"
        />
        {errors.amount ? <p className="text-destructive text-xs">{errors.amount[0]}</p> : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="rf-method">কীভাবে</Label>
        <NativeSelect
          id="rf-method"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          className="h-10 w-40"
        >
          {Object.entries(REFUND_METHOD_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "হচ্ছে…" : "টাকা ফেরত লিখুন"}
      </Button>
    </form>
  );
}

export function ReturnActions({ returnId, status }: { returnId: string; status: string }) {
  const [pending, start] = useTransition();
  if (status !== "REQUESTED" && status !== "RECEIVED") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {status === "RECEIVED" ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await closeReturn(returnId);
              if (r.ok) toast.success(r.message);
              else toast.error(r.error);
            })
          }
        >
          শেষ হিসেবে চিহ্নিত করুন
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="text-destructive"
          disabled={pending}
          onClick={() => {
            if (!window.confirm("কাস্টমার আর ফেরত দেবেন না? বাতিল করবেন?")) return;
            start(async () => {
              const r = await cancelReturn(returnId);
              if (r.ok) toast.success(r.message);
              else toast.error(r.error);
            });
          }}
        >
          ফেরত বাতিল
        </Button>
      )}
    </div>
  );
}
