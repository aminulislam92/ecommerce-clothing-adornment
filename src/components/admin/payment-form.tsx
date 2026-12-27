"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { addPayment, removePayment } from "@/actions/admin/payments";
import { MANUAL_METHODS, PAYMENT_LABEL, type ManualMethod } from "@/lib/payments";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/admin/native-select";

export function PaymentForm({ orderId, due }: { orderId: string; due: number }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<ManualMethod>("BKASH");
  const [amount, setAmount] = useState("");
  const [trxId, setTrxId] = useState("");
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={due <= 0}
        className="h-9 rounded-lg border px-3 text-sm font-medium disabled:opacity-50"
      >
        + পেমেন্ট যোগ
      </button>
    );

  return (
    <form
      className="grid gap-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          // হাতে নগদ টাকায় TrxID নেই — আগে লেখা থাকলেও পাঠানো হয় না
          const res = await addPayment(orderId, {
            method,
            amount,
            trxId: method === "CASH" ? "" : trxId,
            note,
          });
          if (res.ok) {
            toast.success(res.message);
            setAmount("");
            setTrxId("");
            setNote("");
            setOpen(false);
          } else toast.error(res.error);
        });
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="pay-method">মাধ্যম</Label>
          <NativeSelect
            id="pay-method"
            className="h-10"
            value={method}
            onChange={(e) => setMethod(e.target.value as ManualMethod)}
          >
            {MANUAL_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_LABEL[m]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pay-amount">টাকা (বাকি {due.toLocaleString("en-BD")})</Label>
          <Input
            id="pay-amount"
            inputMode="decimal"
            className="h-10"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="যেমন: 200"
          />
        </div>
        {method !== "CASH" ? (
          <div className="grid gap-1.5">
            <Label htmlFor="pay-trx">ট্রানজেকশন আইডি (TrxID)</Label>
            <Input
              id="pay-trx"
              className="h-10"
              value={trxId}
              onChange={(e) => setTrxId(e.target.value)}
              placeholder="যেমন: 9C7A1B2D3E"
            />
          </div>
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="pay-note">নোট (ঐচ্ছিক)</Label>
          <Input
            id="pay-note"
            className="h-10"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: ডেলিভারি চার্জ অগ্রিম"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-10 rounded-lg px-3 text-sm"
        >
          বাদ দিন
        </button>
        <button
          type="submit"
          disabled={pending}
          className="bg-primary text-primary-foreground h-10 rounded-lg px-4 text-sm font-medium disabled:opacity-50"
        >
          {pending ? "যোগ হচ্ছে..." : "পেমেন্ট যোগ করুন"}
        </button>
      </div>
    </form>
  );
}

export function RemovePaymentButton({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-label="পেমেন্ট মুছুন"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("এই পেমেন্টটি মুছবেন? অগ্রিমের হিসাব থেকে বাদ যাবে।")) return;
        startTransition(async () => {
          const res = await removePayment(id);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        });
      }}
      className="text-muted-foreground hover:text-destructive p-1 disabled:opacity-50"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
