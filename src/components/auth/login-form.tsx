"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { loginAction, type FormState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/auth/field";

export function LoginForm() {
  const callbackUrl = useSearchParams().get("callbackUrl") ?? "";
  const [state, formAction, pending] = useActionState<FormState, FormData>(loginAction, {});

  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />

      {state.error ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <Field
        label="ইমেইল বা মোবাইল নম্বর"
        name="identifier"
        autoComplete="username"
        placeholder="01XXXXXXXXX"
        defaultValue={state.values?.identifier}
        errors={state.fieldErrors?.identifier}
        required
      />
      <Field
        label="পাসওয়ার্ড"
        name="password"
        type="password"
        autoComplete="current-password"
        errors={state.fieldErrors?.password}
        required
      />

      <Link
        href="/forgot-password"
        className="text-muted-foreground -mt-2 justify-self-end text-sm underline-offset-4 hover:underline"
      >
        পাসওয়ার্ড ভুলে গেছেন?
      </Link>

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "লগইন হচ্ছে..." : "লগইন"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        অ্যাকাউন্ট নেই?{" "}
        <Link
          href={callbackUrl ? `/register?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/register"}
          className="font-medium text-foreground underline"
        >
          রেজিস্টার করুন
        </Link>
      </p>
    </form>
  );
}
