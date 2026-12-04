"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { resetPage, savePage } from "@/actions/admin/pages";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { InfoPageBody } from "@/components/shop/info-page-body";

export function PageEditor({
  slug,
  initial,
  customized,
  vars,
}: {
  slug: string;
  initial: { title: string; body: string };
  customized: boolean;
  vars: Record<string, string>;
}) {
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <form
        className="bg-background grid gap-4 rounded-xl border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const res = await savePage(slug, { title, body });
            if (res.ok) {
              setErrors({});
              toast.success(res.message);
            } else {
              setErrors(res.fieldErrors ?? {});
              toast.error(res.error);
            }
          });
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="title">শিরোনাম</Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11"
            aria-invalid={!!errors.title}
          />
          {errors.title ? <p className="text-destructive text-sm">{errors.title[0]}</p> : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="body">লেখা</Label>
          <Textarea
            id="body"
            rows={18}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-invalid={!!errors.body}
            className="font-[inherit] leading-relaxed"
          />
          {errors.body ? <p className="text-destructive text-sm">{errors.body[0]}</p> : null}
          <p className="text-muted-foreground text-xs leading-relaxed">
            খালি লাইন দিলে নতুন অনুচ্ছেদ · লাইনের শুরুতে <code>## </code> দিলে শিরোনাম · <code>- </code>{" "}
            দিলে তালিকা · <code>{"{shop}"}</code> <code>{"{phone}"}</code> <code>{"{inside}"}</code>{" "}
            <code>{"{sub}"}</code> <code>{"{outside}"}</code> লিখলে সেটিংস থেকে দোকানের নাম, ফোন আর
            ডেলিভারি চার্জ বসে।
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={pending}
            className="bg-primary text-primary-foreground h-11 rounded-lg px-6 font-semibold disabled:opacity-60"
          >
            {pending ? "সেভ হচ্ছে..." : "সেভ করুন"}
          </button>
          {customized ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!window.confirm("আপনার লেখা মুছে ডিফল্ট লেখায় ফেরাবেন?")) return;
                startTransition(async () => {
                  const res = await resetPage(slug);
                  if (res.ok) toast.success(res.message);
                  else toast.error(res.error);
                });
              }}
              className="h-11 rounded-lg border px-4 text-sm font-medium"
            >
              ডিফল্ট লেখায় ফেরান
            </button>
          ) : null}
        </div>
      </form>
      <section aria-label="প্রিভিউ" className="bg-background rounded-xl border p-5">
        <p className="text-muted-foreground mb-3 text-xs">দোকানে যেমন দেখাবে</p>
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        <div className="mt-4 text-sm">
          <InfoPageBody body={body} vars={vars} />
        </div>
      </section>
    </div>
  );
}
