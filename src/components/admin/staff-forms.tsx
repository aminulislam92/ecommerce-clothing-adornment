"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  changeStaffRole,
  createStaff,
  resetStaffPassword,
  setStaffActive,
} from "@/actions/admin/staff";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/admin/native-select";
import { ROLE_OPTIONS } from "@/lib/staff";

export function AddStaffForm() {
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bg-primary text-primary-foreground h-10 rounded-lg px-4 text-sm font-medium"
      >
        + স্টাফ যোগ করুন
      </button>
    );

  const err = (k: string) =>
    errors[k]?.[0] ? <p className="text-destructive text-xs">{errors[k][0]}</p> : null;

  return (
    <form
      className="bg-background grid gap-3 rounded-xl border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        startTransition(async () => {
          const res = await createStaff(data);
          if (res.ok) {
            toast.success(res.message);
            setErrors({});
            form.reset();
            setOpen(false);
          } else {
            setErrors(res.fieldErrors ?? {});
            toast.error(res.error);
          }
        });
      }}
    >
      <h2 className="font-semibold">নতুন স্টাফ</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="st-name">নাম</Label>
          <Input id="st-name" name="name" className="h-10" aria-invalid={!!errors.name} />
          {err("name")}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="st-phone">মোবাইল (লগইনের জন্য)</Label>
          <Input
            id="st-phone"
            name="phone"
            inputMode="tel"
            className="h-10"
            placeholder="01XXXXXXXXX"
            aria-invalid={!!errors.phone}
          />
          {err("phone")}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="st-email">ইমেইল (ঐচ্ছিক)</Label>
          <Input id="st-email" name="email" type="email" className="h-10" />
          {err("email")}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="st-role">রোল</Label>
          <NativeSelect id="st-role" name="role" defaultValue="STAFF" className="h-10">
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label} — {r.hint}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="st-pass">অস্থায়ী পাসওয়ার্ড</Label>
          <Input
            id="st-pass"
            name="password"
            className="h-10"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
          />
          <p className="text-muted-foreground text-xs">
            কমপক্ষে ৮ অক্ষর। স্টাফকে জানিয়ে দিন — পরে নিজে বদলে নিতে পারবেন।
          </p>
          {err("password")}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="h-10 px-3 text-sm">
          বাদ দিন
        </button>
        <button
          type="submit"
          disabled={pending}
          className="bg-primary text-primary-foreground h-10 rounded-lg px-4 text-sm font-medium disabled:opacity-50"
        >
          {pending ? "যোগ হচ্ছে..." : "স্টাফ যোগ করুন"}
        </button>
      </div>
    </form>
  );
}

export function StaffRowActions({
  id,
  role,
  active,
}: {
  id: string;
  role: string;
  active: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) =>
    startTransition(async () => {
      const res = await fn();
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect
        aria-label="রোল"
        className="h-9 w-auto"
        value={role}
        disabled={pending}
        onChange={(e) => run(() => changeStaffRole(id, e.target.value))}
      >
        {ROLE_OPTIONS.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </NativeSelect>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          const p = window.prompt("নতুন পাসওয়ার্ড লিখুন (কমপক্ষে ৮ অক্ষর)");
          if (p) run(() => resetStaffPassword(id, p));
        }}
        className="h-9 rounded-lg border px-3 text-sm disabled:opacity-50"
      >
        পাসওয়ার্ড
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => setStaffActive(id, !active))}
        className={
          active
            ? "text-destructive h-9 rounded-lg border px-3 text-sm disabled:opacity-50"
            : "h-9 rounded-lg border border-emerald-300 px-3 text-sm text-emerald-800 disabled:opacity-50"
        }
      >
        {active ? "বন্ধ করুন" : "চালু করুন"}
      </button>
    </div>
  );
}
