"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { registerAction, type FormState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/auth/field";

export function RegisterForm() {
  const callbackUrl = useSearchParams().get("callbackUrl") ?? "";
  const [state, formAction, pending] = useActionState<FormState, FormData>(registerAction, {});
  const e = state.fieldErrors;

  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />

      {state.error ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <Field label="আপনার নাম" name="name" autoComplete="name" defaultValue={state.values?.name} errors={e?.name} required />
      <Field
        label="মোবাইল নম্বর"
        name="phone"
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        placeholder="01XXXXXXXXX"
        defaultValue={state.values?.phone}
        errors={e?.phone}
        required
      />
      <Field
        label="ইমেইল (ঐচ্ছিক)"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        errors={e?.email}
      />
      <Field label="পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)" name="password" type="password" autoComplete="new-password" errors={e?.password} required />
      <Field label="পাসওয়ার্ড আবার লিখুন" name="confirmPassword" type="password" autoComplete="new-password" errors={e?.confirmPassword} required />

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "অ্যাকাউন্ট তৈরি হচ্ছে..." : "রেজিস্টার করুন"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        আগেই অ্যাকাউন্ট আছে?{" "}
        <Link href="/login" className="font-medium text-foreground underline">
          লগইন করুন
        </Link>
      </p>
    </form>
  );
}
