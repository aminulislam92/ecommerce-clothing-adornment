"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { KeyRound, Mail, Smartphone, UserRound } from "lucide-react";
import {
  changePassword,
  confirmEmailCode,
  confirmPhoneChange,
  requestEmailVerify,
  requestPhoneChange,
  updateProfile,
} from "@/actions/profile";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";

type Errors = Record<string, string[] | undefined>;

export type ProfileView = {
  name: string;
  email: string;
  phone: string;
  roleLabel?: string;
  smsReady: boolean;
  emailReady: boolean;
  emailVerified: boolean;
  demoLocked: boolean;
  passwordChanged: string | null; // আগে থেকে সাজানো তারিখ
};

function Card({
  icon,
  title,
  hint,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-background grid gap-4 rounded-xl border p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="bg-muted grid size-9 shrink-0 place-items-center rounded-full">
          {icon}
        </span>
        <div>
          <h2 className="font-semibold">{title}</h2>
          {hint ? <p className="text-muted-foreground text-sm">{hint}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function Field({
  id,
  label,
  errors,
  ...props
}: { id: string; label: string; errors?: string[] } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {props.type === "password" ? (
        <PasswordInput
          id={id}
          name={id}
          aria-invalid={!!errors?.length}
          className={cn("h-11", errors?.length && "border-destructive")}
          {...props}
        />
      ) : (
        <Input
          id={id}
          name={id}
          aria-invalid={!!errors?.length}
          className={cn("h-11", errors?.length && "border-destructive")}
          {...props}
        />
      )}
      {errors?.[0] ? <p className="text-destructive text-sm">{errors[0]}</p> : null}
    </div>
  );
}

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <button
        type="submit"
        disabled={pending}
        className="bg-primary text-primary-foreground h-11 rounded-lg px-5 text-sm font-medium disabled:opacity-60"
      >
        {pending ? "অপেক্ষা করুন..." : children}
      </button>
    </div>
  );
}

const DEMO_NOTE = (
  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
    ডেমো সাইটে এই অ্যাকাউন্টের লগইন-তথ্য বদলানো বন্ধ — শুধু নাম বদলানো যায়।
  </p>
);

export function ProfileForms({ view }: { view: ProfileView }) {
  return (
    <div className="grid gap-4">
      <ProfileCard view={view} />
      {view.emailReady && view.email && !view.emailVerified && !view.demoLocked ? (
        <EmailVerifyCard email={view.email} />
      ) : null}
      <PhoneCard view={view} />
      <PasswordCard view={view} />
    </div>
  );
}

function ProfileCard({ view }: { view: ProfileView }) {
  const [email, setEmail] = useState(view.email);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  const emailChanged = email.trim().toLowerCase() !== view.email;
  // নতুন ইমেইলে কোড গেছে — কোড দিলে তবেই ইমেইল বদলাবে
  const [codeFor, setCodeFor] = useState<string | null>(null);
  if (codeFor)
    return (
      <Card icon={<Mail className="size-4" />} title="নতুন ইমেইল যাচাই">
        <EmailCodeForm
          email={codeFor}
          onDone={() => setCodeFor(null)}
          onCancel={() => {
            setCodeFor(null);
            setEmail(view.email);
          }}
        />
      </Card>
    );
  return (
    <Card
      icon={<UserRound className="size-4" />}
      title="প্রোফাইল"
      hint={view.roleLabel ? `রোল: ${view.roleLabel}` : undefined}
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          start(async () => {
            const r = await updateProfile({
              name: String(fd.get("pf-name") ?? ""),
              email,
              currentPassword: String(fd.get("pf-pass") ?? ""),
            });
            if (r.ok) {
              toast.success(r.message);
              setErrors({});
              if (r.data?.step === "email-code") setCodeFor(r.data.email);
            } else {
              setErrors(
                Object.fromEntries(
                  Object.entries(r.fieldErrors ?? {}).map(([k, v]) => [
                    k === "name" ? "pf-name" : k === "email" ? "pf-email" : "pf-pass",
                    v,
                  ]),
                ),
              );
              toast.error(r.error);
            }
          });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="pf-name"
            label="নাম"
            defaultValue={view.name}
            autoComplete="name"
            errors={errors["pf-name"]}
          />
          <Field
            id="pf-email"
            label={
              view.email && !emailChanged
                ? view.emailVerified
                  ? "ইমেইল (যাচাই করা)"
                  : "ইমেইল (যাচাই হয়নি)"
                : "ইমেইল (ঐচ্ছিক — ইমেইল দিয়েও লগইন করা যায়)"
            }
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={view.demoLocked}
            autoComplete="email"
            errors={errors["pf-email"]}
          />
        </div>
        {emailChanged ? (
          <Field
            id="pf-pass"
            label="ইমেইল বদলাতে বর্তমান পাসওয়ার্ড দিন"
            type="password"
            autoComplete="current-password"
            errors={errors["pf-pass"]}
          />
        ) : null}
        <Submit pending={pending}>প্রোফাইল সেভ করুন</Submit>
      </form>
    </Card>
  );
}

function EmailCodeForm({
  email,
  onDone,
  onCancel,
}: {
  email: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await confirmEmailCode({ code: String(fd.get("em-code") ?? "") });
          if (r.ok) {
            toast.success(r.message);
            setErrors({});
            onDone();
          } else {
            setErrors({ "em-code": r.fieldErrors?.code ?? [r.error] });
            toast.error(r.error);
          }
        });
      }}
    >
      <p className="bg-muted rounded-lg p-3 text-sm">
        {email}-এ একটি ৬ অঙ্কের কোড গেছে। ইনবক্সে না পেলে স্প্যাম দেখুন।
      </p>
      <Field
        id="em-code"
        label="ইমেইলে পাওয়া কোড"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        errors={errors["em-code"]}
      />
      <div className="flex items-center justify-end gap-2">
        {onCancel ? (
          <button type="button" onClick={onCancel} className="h-11 rounded-lg px-4 text-sm">
            বাদ দিন
          </button>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="bg-primary text-primary-foreground h-11 rounded-lg px-5 text-sm font-medium disabled:opacity-60"
        >
          {pending ? "অপেক্ষা করুন..." : "যাচাই করুন"}
        </button>
      </div>
    </form>
  );
}

function EmailVerifyCard({ email }: { email: string }) {
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Card
      icon={<Mail className="size-4" />}
      title="ইমেইল যাচাই"
      hint="যাচাই করলে পাসওয়ার্ড ভুলে গেলে ইমেইলেও কোড পাবেন, আর নিরাপত্তার খবর ইমেইলেও যাবে।"
    >
      {sent ? (
        <EmailCodeForm email={email} onDone={() => setSent(false)} />
      ) : (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await requestEmailVerify();
                if (r.ok) {
                  toast.success(r.message);
                  setSent(true);
                } else toast.error(r.error);
              })
            }
            className="h-11 rounded-lg border px-5 text-sm font-medium disabled:opacity-60"
          >
            {pending ? "পাঠানো হচ্ছে..." : "ইমেইলে কোড পাঠান"}
          </button>
        </div>
      )}
    </Card>
  );
}

function PhoneCard({ view }: { view: ProfileView }) {
  const [step, setStep] = useState<"idle" | "form" | "code">("idle");
  const [target, setTarget] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();

  return (
    <Card
      icon={<Smartphone className="size-4" />}
      title="মোবাইল নম্বর"
      hint="এই নম্বর দিয়ে লগইন করেন, আর অর্ডারের ফোন এই নম্বরে যায়"
    >
      <p className="text-lg font-semibold tabular-nums">{view.phone || "—"}</p>
      {view.demoLocked ? (
        DEMO_NOTE
      ) : !view.smsReady ? (
        <p className="text-muted-foreground text-sm">
          নম্বর বদলাতে দোকানে ফোন করুন — যাচাই করে বদলে দেওয়া হবে।
        </p>
      ) : step === "idle" ? (
        <div>
          <button
            type="button"
            onClick={() => setStep("form")}
            className="h-10 rounded-lg border px-4 text-sm font-medium"
          >
            নম্বর বদলান
          </button>
        </div>
      ) : step === "form" ? (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await requestPhoneChange({
                phone: String(fd.get("ph-new") ?? ""),
                currentPassword: String(fd.get("ph-pass") ?? ""),
              });
              if (r.ok && r.step === "code") {
                toast.success(r.message);
                setTarget(r.phone);
                setErrors({});
                setStep("code");
              } else if (!r.ok) {
                setErrors({
                  "ph-new": r.fieldErrors?.phone,
                  "ph-pass": r.fieldErrors?.currentPassword,
                });
                toast.error(r.error);
              }
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="ph-new"
              label="নতুন মোবাইল নম্বর"
              type="tel"
              inputMode="tel"
              placeholder="01XXXXXXXXX"
              errors={errors["ph-new"]}
            />
            <Field
              id="ph-pass"
              label="বর্তমান পাসওয়ার্ড"
              type="password"
              autoComplete="current-password"
              errors={errors["ph-pass"]}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setStep("idle")} className="h-11 px-3 text-sm">
              বাদ দিন
            </button>
            <button
              type="submit"
              disabled={pending}
              className="bg-primary text-primary-foreground h-11 rounded-lg px-5 text-sm font-medium disabled:opacity-60"
            >
              {pending ? "পাঠানো হচ্ছে..." : "কোড পাঠান"}
            </button>
          </div>
        </form>
      ) : (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await confirmPhoneChange({ code: String(fd.get("ph-code") ?? "") });
              if (r.ok) {
                toast.success(r.message);
                setStep("idle");
                setErrors({});
              } else {
                setErrors({ "ph-code": r.fieldErrors?.code ?? [r.error] });
                toast.error(r.error);
              }
            });
          }}
        >
          <Field
            id="ph-code"
            label={`${target} নম্বরে আসা ৬ অঙ্কের কোড`}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            errors={errors["ph-code"]}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setStep("form")} className="h-11 px-3 text-sm">
              নম্বর আবার লিখুন
            </button>
            <button
              type="submit"
              disabled={pending}
              className="bg-primary text-primary-foreground h-11 rounded-lg px-5 text-sm font-medium disabled:opacity-60"
            >
              {pending ? "যাচাই হচ্ছে..." : "যাচাই করুন"}
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}

function PasswordCard({ view }: { view: ProfileView }) {
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  return (
    <Card
      icon={<KeyRound className="size-4" />}
      title="পাসওয়ার্ড"
      hint={
        view.passwordChanged
          ? `শেষ বদলানো হয়েছে ${view.passwordChanged}`
          : "বদলালে অন্য সব ডিভাইস থেকে লগআউট হয়ে যাবে"
      }
    >
      {view.demoLocked ? (
        DEMO_NOTE
      ) : (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            start(async () => {
              const r = await changePassword({
                currentPassword: String(fd.get("pw-current") ?? ""),
                password: String(fd.get("pw-new") ?? ""),
                confirm: String(fd.get("pw-confirm") ?? ""),
              });
              if (r.ok) {
                toast.success(r.message);
                setErrors({});
                form.reset();
              } else {
                const fe = r.fieldErrors ?? {};
                setErrors({
                  "pw-current": fe.currentPassword,
                  "pw-new": fe.password,
                  "pw-confirm": fe.confirm,
                });
                toast.error(r.error);
              }
            });
          }}
        >
          <Field
            id="pw-current"
            label="বর্তমান পাসওয়ার্ড"
            type="password"
            autoComplete="current-password"
            errors={errors["pw-current"]}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="pw-new"
              label="নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)"
              type="password"
              autoComplete="new-password"
              errors={errors["pw-new"]}
            />
            <Field
              id="pw-confirm"
              label="নতুন পাসওয়ার্ড আবার"
              type="password"
              autoComplete="new-password"
              errors={errors["pw-confirm"]}
            />
          </div>
          <Submit pending={pending}>পাসওয়ার্ড বদলান</Submit>
        </form>
      )}
    </Card>
  );
}
