"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { saveCoupon } from "@/actions/admin/coupons";
import type { CouponInput } from "@/validations/settings";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/auth/field";
import { cn } from "@/lib/utils";

type Existing = {
  id: string;
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  minOrder: number;
  maxUses: number | null;
  expiresAt: string | null; // YYYY-MM-DD
  isActive: boolean;
};

export function CouponDialog({ coupon }: { coupon?: Existing }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"PERCENT" | "FIXED">(coupon?.type ?? "PERCENT");
  const [isActive, setIsActive] = useState(coupon?.isActive ?? true);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(fd: FormData) {
    const max = String(fd.get("maxUses") ?? "").trim();
    const input: CouponInput = {
      code: String(fd.get("code") ?? ""),
      type,
      value: String(fd.get("value") ?? ""),
      minOrder: String(fd.get("minOrder") ?? "0") || "0",
      maxUses: max ? max : undefined,
      expiresAt: String(fd.get("expiresAt") ?? ""),
      isActive,
    };
    startTransition(async () => {
      const res = await saveCoupon(coupon?.id ?? null, input);
      if (res.ok) {
        toast.success(res.message);
        setErrors({});
        setOpen(false);
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
      }
    });
  }

  return (
    <>
      {coupon ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`${coupon.code} এডিট`}
          onClick={() => setOpen(true)}
        >
          <Pencil />
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>
          <Plus /> নতুন কুপন
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{coupon ? "কুপন এডিট" : "নতুন কুপন"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              // form action নয়: ভুল থাকলে React ফর্ম খালি করে দিত, লেখা হারিয়ে যেত
              e.preventDefault();
              onSubmit(new FormData(e.currentTarget));
            }}
            className="grid gap-4"
          >
            <Field
              label="কোড (কাস্টমার যা লিখবেন)"
              name="code"
              defaultValue={coupon?.code}
              placeholder="EID10"
              className="uppercase"
              errors={errors.code}
              required
            />
            <div className="grid gap-2">
              <Label>ছাড়ের ধরন</Label>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="ছাড়ের ধরন">
                {(
                  [
                    ["PERCENT", "শতাংশ (%)"],
                    ["FIXED", "নির্দিষ্ট টাকা (৳)"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={type === v}
                    onClick={() => setType(v)}
                    className={cn(
                      "h-10 rounded-lg border text-sm",
                      type === v && "border-primary bg-primary/5 font-medium",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label={type === "PERCENT" ? "কত % ছাড়" : "কত টাকা ছাড়"}
                name="value"
                type="number"
                inputMode="decimal"
                min={0}
                defaultValue={coupon ? String(coupon.value) : ""}
                errors={errors.value}
                required
              />
              <Field
                label="কমপক্ষে কেনাকাটা (৳)"
                name="minOrder"
                type="number"
                inputMode="decimal"
                min={0}
                defaultValue={String(coupon?.minOrder ?? 0)}
                errors={errors.minOrder}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="মোট কতবার (খালি = সীমাহীন)"
                name="maxUses"
                type="number"
                inputMode="numeric"
                min={1}
                defaultValue={coupon?.maxUses ? String(coupon.maxUses) : ""}
                errors={errors.maxUses}
              />
              <Field
                label="শেষ তারিখ (ঐচ্ছিক)"
                name="expiresAt"
                type="date"
                defaultValue={coupon?.expiresAt ?? ""}
                errors={errors.expiresAt}
              />
            </div>
            <label className="flex items-center gap-3 text-sm">
              <Switch checked={isActive} onCheckedChange={setIsActive} />
              চালু আছে
            </label>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "সেভ হচ্ছে..." : "সেভ করুন"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
