"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  anonymizeUser,
  changeUserRole,
  createUser,
  logoutEverywhere,
  resetUserPassword,
  setUserActive,
  updateUserInfo,
} from "@/actions/admin/users";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/admin/native-select";

type Errors = Record<string, string[] | undefined>;
type Result = { ok: boolean; message?: string; error?: string; fieldErrors?: Errors };

export const ROLE_CHOICES = [
  { value: "CUSTOMER", label: "কাস্টমার", hint: "দোকান থেকে কেনেন, অ্যাডমিন প্যানেলে ঢুকতে পারেন না" },
  { value: "STAFF", label: "স্টাফ", hint: "অর্ডার দেখা, কনফার্ম, প্যাক ও কুরিয়ার বুকিং" },
  { value: "MANAGER", label: "ম্যানেজার", hint: "স্টাফের সব + পণ্য, কাস্টমার, কুপন, রিপোর্ট" },
  { value: "ADMIN", label: "অ্যাডমিন", hint: "সবকিছু — সেটিংস ও ইউজার নিয়ন্ত্রণ সহ" },
] as const;

function useRun() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Result>, onOk?: () => void) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(r.message);
        onOk?.();
      } else toast.error(r.error);
    });
  return { pending, run };
}

function Err({ e }: { e?: string[] }) {
  return e?.[0] ? <p className="text-destructive text-sm">{e[0]}</p> : null;
}

const btn = "h-10 rounded-lg border px-4 text-sm font-medium disabled:opacity-50";
const primary =
  "bg-primary text-primary-foreground h-10 rounded-lg px-4 text-sm font-medium disabled:opacity-50";

// ───────── নতুন ইউজার ─────────

export function AddUserForm({ defaultRole = "STAFF" }: { defaultRole?: string }) {
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={primary}>
        + নতুন ইউজার
      </button>
    );
  return (
    <form
      noValidate
      className="bg-background grid w-full gap-3 rounded-xl border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        start(async () => {
          const r = await createUser(data);
          if (r.ok) {
            toast.success(r.message);
            setErrors({});
            form.reset();
            setOpen(false);
          } else {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
          }
        });
      }}
    >
      <h2 className="font-semibold">নতুন ইউজার</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="nu-name">নাম</Label>
          <Input id="nu-name" name="name" className="h-10" />
          <Err e={errors.name} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="nu-phone">মোবাইল (লগইনের জন্য)</Label>
          <Input
            id="nu-phone"
            name="phone"
            inputMode="tel"
            placeholder="01XXXXXXXXX"
            className="h-10"
          />
          <Err e={errors.phone} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="nu-email">ইমেইল (ঐচ্ছিক)</Label>
          <Input id="nu-email" name="email" type="email" className="h-10" />
          <Err e={errors.email} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="nu-role">রোল</Label>
          <NativeSelect id="nu-role" name="role" defaultValue={defaultRole} className="h-10">
            {ROLE_CHOICES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label} — {r.hint}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="nu-pass">অস্থায়ী পাসওয়ার্ড</Label>
          <Input id="nu-pass" name="password" autoComplete="new-password" className="h-10" />
          <p className="text-muted-foreground text-xs">
            কমপক্ষে ৮ অক্ষর। ইউজারকে জানিয়ে দিন — পরে “আমার প্রোফাইল” থেকে নিজে বদলে নেবেন।
          </p>
          <Err e={errors.password} />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="h-10 px-3 text-sm">
          বাদ দিন
        </button>
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "যোগ হচ্ছে..." : "ইউজার যোগ করুন"}
        </button>
      </div>
    </form>
  );
}

// ───────── বিস্তারিত পেজের ফর্ম ─────────

export function UserInfoForm({
  id,
  initial,
  canEditLogin,
}: {
  id: string;
  initial: { name: string; phone: string; email: string };
  canEditLogin: boolean;
}) {
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await updateUserInfo(id, {
            name: String(fd.get("name") ?? ""),
            phone: canEditLogin ? String(fd.get("phone") ?? "") : initial.phone,
            email: canEditLogin ? String(fd.get("email") ?? "") : initial.email,
          });
          if (r.ok) {
            toast.success(r.message);
            setErrors({});
          } else {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
          }
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="ui-name">নাম</Label>
          <Input id="ui-name" name="name" defaultValue={initial.name} className="h-10" />
          <Err e={errors.name} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ui-phone">মোবাইল</Label>
          <Input
            id="ui-phone"
            name="phone"
            inputMode="tel"
            defaultValue={initial.phone}
            disabled={!canEditLogin}
            className="h-10"
          />
          <Err e={errors.phone} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ui-email">ইমেইল</Label>
          <Input
            id="ui-email"
            name="email"
            type="email"
            defaultValue={initial.email}
            disabled={!canEditLogin}
            className="h-10"
          />
          <Err e={errors.email} />
        </div>
      </div>
      <p className="text-muted-foreground text-xs">
        মোবাইল বা ইমেইল বদলালে ইউজারের সব ডিভাইস থেকে লগআউট হবে; পুরনো অর্ডার অ্যাকাউন্টেই থাকবে।
      </p>
      <div className="flex justify-end">
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "সেভ হচ্ছে..." : "তথ্য সেভ করুন"}
        </button>
      </div>
    </form>
  );
}

export function RoleSelect({ id, role }: { id: string; role: string }) {
  const { pending, run } = useRun();
  const router = useRouter();
  return (
    <NativeSelect
      aria-label="রোল"
      className="h-10 w-auto"
      value={role}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value;
        const label = ROLE_CHOICES.find((r) => r.value === next)?.label;
        if (!window.confirm(`রোল বদলে “${label}” করবেন?`)) return;
        run(
          () => changeUserRole(id, next),
          () => router.refresh(),
        );
      }}
    >
      {ROLE_CHOICES.map((r) => (
        <option key={r.value} value={r.value}>
          {r.label}
        </option>
      ))}
    </NativeSelect>
  );
}

export function UserActions({
  id,
  phone,
  blocked,
  canManage,
  canAnonymize,
  smsReady,
}: {
  id: string;
  phone: string;
  blocked: boolean;
  canManage: boolean;
  canAnonymize: boolean;
  smsReady: boolean;
}) {
  const { pending, run } = useRun();
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(blocked ? "লগইন চালু করবেন?" : "লগইন বন্ধ করবেন? সাথে সাথে লগআউট হবে।"))
            return;
          run(() => setUserActive(id, blocked));
        }}
        className={
          blocked ? `${btn} border-emerald-300 text-emerald-800` : `${btn} text-destructive`
        }
      >
        {blocked ? "লগইন চালু করুন" : "লগইন বন্ধ করুন"}
      </button>
      {canManage ? (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              const p = window.prompt("নতুন পাসওয়ার্ড লিখুন (কমপক্ষে ৮ অক্ষর)");
              if (!p) return;
              const sms = smsReady && window.confirm("নতুন পাসওয়ার্ড ইউজারকে SMS-এ পাঠাবেন?");
              run(() => resetUserPassword(id, p, sms));
            }}
            className={btn}
          >
            পাসওয়ার্ড রিসেট
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (window.confirm("সব ডিভাইস থেকে লগআউট করবেন?")) run(() => logoutEverywhere(id));
            }}
            className={btn}
          >
            সব ডিভাইস থেকে লগআউট
          </button>
        </>
      ) : null}
      {canAnonymize ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            const typed = window.prompt(
              `এটা ফেরানো যাবে না: লগইন চিরতরে বন্ধ হবে, নাম/ইমেইল/মোবাইল/ঠিকানা/উইশলিস্ট মুছে যাবে, অর্ডারের হিসাব থাকবে।\nনিশ্চিত করতে ইউজারের মোবাইল নম্বর (${phone}) লিখুন:`,
            );
            if (typed) run(() => anonymizeUser(id, typed));
          }}
          className={`${btn} text-destructive`}
        >
          বন্ধ ও তথ্য মুছুন
        </button>
      ) : null}
    </div>
  );
}
