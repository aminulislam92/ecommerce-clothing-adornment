"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestResetCode, resetWithCode, type ResetState } from "@/actions/password-reset";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/auth/field";

export function ForgotPasswordForm() {
  const [sent, requestAction, requesting] = useActionState<ResetState, FormData>(requestResetCode, {
    step: "phone",
  });
  const [reset, resetAction, resetting] = useActionState<ResetState, FormData>(resetWithCode, {
    step: "code",
  });

  if (reset.step === "done")
    return (
      <div className="grid gap-4 text-center">
        <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">
          পাসওয়ার্ড বদলানো হয়েছে।
        </p>
        <Button size="lg" nativeButton={false} render={<Link href="/login" />}>
          নতুন পাসওয়ার্ডে লগইন
        </Button>
      </div>
    );

  if (sent.step === "code" || reset.error)
    return (
      <form action={resetAction} className="grid gap-4">
        <input type="hidden" name="phone" value={sent.phone ?? reset.phone ?? ""} />
        {sent.info && !reset.error ? (
          <p className="bg-muted rounded-md p-3 text-sm">{sent.info}</p>
        ) : null}
        {reset.error ? (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
            {reset.error}
          </p>
        ) : null}
        <Field
          label={(sent.via ?? reset.via) === "email" ? "ইমেইলে পাওয়া কোড" : "SMS-এ পাওয়া কোড"}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
        />
        <Field
          label="নতুন পাসওয়ার্ড"
          name="password"
          type="password"
          autoComplete="new-password"
          required
        />
        <Field
          label="আবার লিখুন"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
        />
        <Button type="submit" size="lg" disabled={resetting}>
          {resetting ? "হচ্ছে..." : "পাসওয়ার্ড বদলান"}
        </Button>
      </form>
    );

  return (
    <form action={requestAction} className="grid gap-4">
      {sent.error ? (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
          {sent.error}
        </p>
      ) : null}
      <Field
        label="মোবাইল নম্বর বা ইমেইল"
        name="phone"
        type="text"
        autoComplete="username"
        placeholder="01XXXXXXXXX বা you@email.com"
        defaultValue={sent.phone}
        required
      />
      <Button type="submit" size="lg" disabled={requesting}>
        {requesting ? "পাঠানো হচ্ছে..." : "কোড পাঠান"}
      </Button>
      <p className="text-muted-foreground text-center text-sm">
        <Link href="/login" className="underline-offset-4 hover:underline">
          লগইনে ফিরুন
        </Link>
      </p>
    </form>
  );
}
