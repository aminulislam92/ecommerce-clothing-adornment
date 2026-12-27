"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import {
  deleteExpense,
  saveExpense,
  saveRecurring,
  setRecurringActive,
} from "@/actions/admin/expenses";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL } from "@/lib/expense-labels";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/admin/native-select";
import { uploadImage } from "@/components/admin/image-uploader";

type Errors = Record<string, string[] | undefined>;
function Err({ m }: { m?: string }) {
  return m ? <p className="text-destructive text-xs">{m}</p> : null;
}

export type ExpenseValues = {
  date: string;
  category: string;
  amount: string;
  note: string;
  campaign: string;
  receipt: string;
};

export function ExpenseForm({
  expenseId,
  initial,
  campaigns,
  today,
}: {
  expenseId?: string;
  initial?: ExpenseValues;
  campaigns: string[];
  today: string;
}) {
  const empty: ExpenseValues = {
    date: today,
    category: "ADS",
    amount: "",
    note: "",
    campaign: "",
    receipt: "",
  };
  const [v, setV] = useState<ExpenseValues>(initial ?? empty);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const set = (k: keyof ExpenseValues) => (e: { target: { value: string } }) =>
    setV({ ...v, [k]: e.target.value });

  return (
    <form
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveExpense(expenseId ?? null, v);
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            if (r.error) toast.error(r.error);
            return;
          }
          setErrors({});
          toast.success(r.message);
          if (expenseId) router.push(`/admin/expenses?month=${v.date.slice(0, 7)}`);
          else setV({ ...empty, date: v.date, category: v.category });
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="ex-date">তারিখ</Label>
        <Input
          id="ex-date"
          type="date"
          max={today}
          value={v.date}
          onChange={set("date")}
          aria-invalid={!!errors.date}
          className="h-10"
        />
        <Err m={errors.date?.[0]} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ex-cat">খাত</Label>
        <NativeSelect id="ex-cat" value={v.category} onChange={set("category")} className="h-10">
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {EXPENSE_CATEGORY_LABEL[c]}
            </option>
          ))}
        </NativeSelect>
        <Err m={errors.category?.[0]} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ex-amount">টাকা (৳)</Label>
        <Input
          id="ex-amount"
          inputMode="decimal"
          value={v.amount}
          onChange={set("amount")}
          aria-invalid={!!errors.amount}
          className="h-10"
        />
        <Err m={errors.amount?.[0]} />
      </div>
      {v.category === "ADS" ? (
        <div className="grid gap-1.5">
          <Label htmlFor="ex-campaign">কোন ক্যাম্পেইন</Label>
          <Input
            id="ex-campaign"
            list="ex-campaigns"
            value={v.campaign}
            onChange={set("campaign")}
            placeholder="utm_campaign-এর নাম — মিললে ROAS দেখাবে"
            className="h-10"
          />
          <datalist id="ex-campaigns">
            {campaigns.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      ) : null}
      <div
        className={cn("grid gap-1.5", v.category === "ADS" ? "" : "sm:col-span-2 lg:col-span-1")}
      >
        <Label htmlFor="ex-note">নোট</Label>
        <Input
          id="ex-note"
          value={v.note}
          onChange={set("note")}
          placeholder="যেমন: ঈদের বুস্ট, দোকান ভাড়া"
          aria-invalid={!!errors.note}
          className="h-10"
        />
        <Err m={errors.note?.[0]} />
      </div>
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">রসিদের ছবি</span>
        {v.receipt ? (
          <div className="flex items-center gap-2">
            <a href={v.receipt} target="_blank" rel="noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={v.receipt} alt="রসিদ" className="h-10 w-10 rounded border object-cover" />
            </a>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setV({ ...v, receipt: "" })}
              aria-label="রসিদ সরান"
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
        <Err m={errors.receipt?.[0]} />
      </div>
      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
        <Button type="submit" disabled={pending || uploading}>
          {pending ? "সেভ হচ্ছে…" : expenseId ? "সেভ করুন" : "খরচ লিখুন"}
        </Button>
        {expenseId ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push(`/admin/expenses?month=${v.date.slice(0, 7)}`)}
          >
            বাদ দিন
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function DeleteExpenseButton({
  id,
  label,
  recurring,
}: {
  id: string;
  label: string;
  recurring: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={pending}
      aria-label={`${label} মুছুন`}
      onClick={() => {
        if (
          !confirm(
            recurring
              ? "এটা নিয়মিত খরচ — শুধু এই মাসের জন্য বাদ দেওয়া হবে। ঠিক আছে?"
              : "খরচটা মুছে ফেলবেন?",
          )
        )
          return;
        start(async () => {
          const r = await deleteExpense(id);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        });
      }}
    >
      {recurring ? "বাদ" : "মুছুন"}
    </Button>
  );
}

export function RecurringForm() {
  const empty = { category: "RENT", amount: "", note: "", dayOfMonth: "1" };
  const [v, setV] = useState(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-3 sm:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveRecurring(null, v);
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            if (r.error) toast.error(r.error);
            return;
          }
          setErrors({});
          toast.success(r.message);
          setV(empty);
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="rc-note">কিসের খরচ</Label>
        <Input
          id="rc-note"
          value={v.note}
          onChange={(e) => setV({ ...v, note: e.target.value })}
          placeholder="যেমন: দোকান ভাড়া"
          aria-invalid={!!errors.note}
          className="h-10"
        />
        <Err m={errors.note?.[0]} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="rc-cat">খাত</Label>
        <NativeSelect
          id="rc-cat"
          value={v.category}
          onChange={(e) => setV({ ...v, category: e.target.value })}
          className="h-10"
        >
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {EXPENSE_CATEGORY_LABEL[c]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="rc-amount">প্রতি মাসে (৳)</Label>
        <Input
          id="rc-amount"
          inputMode="decimal"
          value={v.amount}
          onChange={(e) => setV({ ...v, amount: e.target.value })}
          aria-invalid={!!errors.amount}
          className="h-10"
        />
        <Err m={errors.amount?.[0]} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="rc-day">মাসের কত তারিখে</Label>
        <Input
          id="rc-day"
          inputMode="numeric"
          value={v.dayOfMonth}
          onChange={(e) => setV({ ...v, dayOfMonth: e.target.value })}
          aria-invalid={!!errors.dayOfMonth}
          className="h-10"
        />
        <Err m={errors.dayOfMonth?.[0]} />
      </div>
      <div className="sm:col-span-4">
        <Button type="submit" disabled={pending}>
          {pending ? "সেভ হচ্ছে…" : "নিয়মিত খরচ যোগ করুন"}
        </Button>
      </div>
    </form>
  );
}

export function RecurringToggle({
  id,
  active,
  label,
}: {
  id: string;
  active: boolean;
  label: string;
}) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      aria-label={`${label} ${active ? "বন্ধ করুন" : "চালু করুন"}`}
      onClick={() =>
        start(async () => {
          const r = await setRecurringActive(id, !active);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        })
      }
    >
      {active ? "বন্ধ করুন" : "চালু করুন"}
    </Button>
  );
}
