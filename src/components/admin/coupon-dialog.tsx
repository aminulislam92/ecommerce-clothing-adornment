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

type Kind = "PERCENT" | "FIXED" | "FREE_DELIVERY";
type Scope = "ALL" | "INCLUDE" | "EXCLUDE";
type Option = { id: string; label: string };
type Existing = {
  id: string;
  code: string;
  type: Kind;
  value: number;
  minOrder: number;
  maxUses: number | null;
  startsAt: string | null; // YYYY-MM-DD
  expiresAt: string | null;
  isActive: boolean;
  maxDiscount: number | null;
  perCustomer: number | null;
  firstOrderOnly: boolean;
  scope: Scope;
  categoryIds: string[];
  productIds: string[];
  allowSaleItems: boolean;
  isPublic: boolean;
  note: string | null;
};

export function CouponDialog({
  coupon,
  categories,
  products,
}: {
  coupon?: Existing;
  categories: Option[];
  products: Option[];
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<Kind>(coupon?.type ?? "PERCENT");
  const [isActive, setIsActive] = useState(coupon?.isActive ?? true);
  const [isPublic, setIsPublic] = useState(coupon?.isPublic ?? false);
  const [firstOrderOnly, setFirstOrderOnly] = useState(coupon?.firstOrderOnly ?? false);
  const [allowSaleItems, setAllowSaleItems] = useState(coupon?.allowSaleItems ?? true);
  const [scope, setScope] = useState<Scope>(coupon?.scope ?? "ALL");
  const [catIds, setCatIds] = useState<string[]>(coupon?.categoryIds ?? []);
  const [prodIds, setProdIds] = useState<string[]>(coupon?.productIds ?? []);
  const [prodQuery, setProdQuery] = useState("");

  // খোলার সময় সব ঘর আগের মানে (নতুন হলে খালি) — আগের বার বদলানো অবস্থা থেকে যায় না
  const openDialog = () => {
    setType(coupon?.type ?? "PERCENT");
    setIsActive(coupon?.isActive ?? true);
    setIsPublic(coupon?.isPublic ?? false);
    setFirstOrderOnly(coupon?.firstOrderOnly ?? false);
    setAllowSaleItems(coupon?.allowSaleItems ?? true);
    setScope(coupon?.scope ?? "ALL");
    setCatIds(coupon?.categoryIds ?? []);
    setProdIds(coupon?.productIds ?? []);
    setProdQuery("");
    setErrors({});
    setOpen(true);
  };
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(fd: FormData) {
    const max = String(fd.get("maxUses") ?? "").trim();
    const input: CouponInput = {
      code: String(fd.get("code") ?? ""),
      type,
      value: type === "FREE_DELIVERY" ? "0" : String(fd.get("value") ?? ""),
      minOrder: String(fd.get("minOrder") ?? "0") || "0",
      maxUses: max ? max : undefined,
      startsAt: String(fd.get("startsAt") ?? ""),
      expiresAt: String(fd.get("expiresAt") ?? ""),
      isActive,
      maxDiscount: String(fd.get("maxDiscount") ?? ""),
      perCustomer: String(fd.get("perCustomer") ?? ""),
      firstOrderOnly,
      scope,
      categoryIds: catIds,
      productIds: prodIds,
      allowSaleItems,
      isPublic,
      note: String(fd.get("note") ?? ""),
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
          onClick={openDialog}
        >
          <Pencil />
        </Button>
      ) : (
        <Button onClick={openDialog}>
          <Plus /> নতুন কুপন
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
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
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="ছাড়ের ধরন">
                {(
                  [
                    ["PERCENT", "শতাংশ (%)"],
                    ["FIXED", "নির্দিষ্ট টাকা (৳)"],
                    ["FREE_DELIVERY", "ফ্রি ডেলিভারি"],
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
              {type !== "FREE_DELIVERY" ? (
                <Field
                  label={type === "PERCENT" ? "কত % ছাড়" : "কত টাকা ছাড়"}
                  name="value"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  defaultValue={
                    coupon && coupon.type !== "FREE_DELIVERY" ? String(coupon.value) : ""
                  }
                  errors={errors.value}
                  required
                />
              ) : null}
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
            {type === "PERCENT" ? (
              <Field
                label="সর্বোচ্চ কত টাকা ছাড় (ঐচ্ছিক)"
                name="maxDiscount"
                type="number"
                inputMode="decimal"
                min={0}
                defaultValue={coupon?.maxDiscount ? String(coupon.maxDiscount) : ""}
                errors={errors.maxDiscount}
              />
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="শুরুর তারিখ (ঐচ্ছিক)"
                name="startsAt"
                type="date"
                defaultValue={coupon?.startsAt ?? ""}
                errors={errors.startsAt}
              />
              <Field
                label="শেষ তারিখ (ঐচ্ছিক)"
                name="expiresAt"
                type="date"
                defaultValue={coupon?.expiresAt ?? ""}
                errors={errors.expiresAt}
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
                label="একজন কতবার (খালি = সীমাহীন)"
                name="perCustomer"
                type="number"
                inputMode="numeric"
                min={1}
                defaultValue={coupon?.perCustomer ? String(coupon.perCustomer) : ""}
                errors={errors.perCustomer}
              />
            </div>

            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">কোন পণ্যে চলবে</legend>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="কোন পণ্যে চলবে">
                {(
                  [
                    ["ALL", "সব পণ্যে"],
                    ["INCLUDE", "শুধু বাছাই করাগুলোতে"],
                    ["EXCLUDE", "বাছাই করাগুলো বাদে"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={scope === v}
                    onClick={() => setScope(v)}
                    className={cn(
                      "min-h-10 rounded-lg border px-2 text-sm",
                      scope === v && "border-primary bg-primary/5 font-medium",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {errors.scope?.length ? (
                <p className="text-destructive text-sm">{errors.scope[0]}</p>
              ) : null}
              {scope !== "ALL" ? (
                <div className="grid gap-3 rounded-lg border p-3">
                  <div>
                    <p className="mb-1 text-sm font-medium">ক্যাটাগরি (উপ-ক্যাটাগরিও ধরে)</p>
                    <div className="grid max-h-40 gap-1 overflow-y-auto">
                      {categories.map((c) => (
                        <label key={c.id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={catIds.includes(c.id)}
                            onChange={(e) =>
                              setCatIds((l) =>
                                e.target.checked ? [...l, c.id] : l.filter((x) => x !== c.id),
                              )
                            }
                          />
                          {c.label}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="cp-prod-q" className="mb-1">
                      পণ্য
                    </Label>
                    <input
                      id="cp-prod-q"
                      value={prodQuery}
                      onChange={(e) => setProdQuery(e.target.value)}
                      placeholder="নাম লিখে খুঁজুন"
                      className="border-input h-9 w-full rounded-md border px-2 text-sm"
                    />
                    {prodQuery.trim() ? (
                      <ul className="mt-1 max-h-32 overflow-y-auto rounded-md border">
                        {products
                          .filter(
                            (p) =>
                              !prodIds.includes(p.id) &&
                              p.label.toLowerCase().includes(prodQuery.trim().toLowerCase()),
                          )
                          .slice(0, 20)
                          .map((p) => (
                            <li key={p.id}>
                              <button
                                type="button"
                                className="hover:bg-muted w-full px-2 py-1 text-left text-sm"
                                onClick={() => {
                                  setProdIds((l) => [...l, p.id]);
                                  setProdQuery("");
                                }}
                              >
                                + {p.label}
                              </button>
                            </li>
                          ))}
                      </ul>
                    ) : null}
                    {prodIds.length ? (
                      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="বাছাই করা পণ্য">
                        {prodIds.map((id) => (
                          <li
                            key={id}
                            className="bg-muted flex items-center gap-1 rounded-full px-2 py-0.5 text-xs"
                          >
                            {products.find((p) => p.id === id)?.label ?? id}
                            <button
                              type="button"
                              aria-label="সরান"
                              onClick={() => setProdIds((l) => l.filter((x) => x !== id))}
                            >
                              ✕
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </fieldset>

            <div className="grid gap-3">
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={allowSaleItems} onCheckedChange={setAllowSaleItems} />
                আগে থেকে সেলে থাকা পণ্যেও চলবে
              </label>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={firstOrderOnly} onCheckedChange={setFirstOrderOnly} />
                শুধু প্রথম অর্ডারে (নতুন কাস্টমার)
              </label>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={isPublic} onCheckedChange={setIsPublic} />
                দোকানে দেখাবে (পণ্যের পাতা ও চেকআউটে)
              </label>
              {isPublic ? (
                <Field
                  label="কাস্টমারকে দেখানোর ছোট লেখা (ঐচ্ছিক)"
                  name="note"
                  defaultValue={coupon?.note ?? ""}
                  placeholder="যেমন: শুধু ঈদের সপ্তাহে"
                  errors={errors.note}
                />
              ) : null}
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={isActive} onCheckedChange={setIsActive} />
                চালু আছে
              </label>
            </div>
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
