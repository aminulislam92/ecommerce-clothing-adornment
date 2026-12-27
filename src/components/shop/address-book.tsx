"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteAddress, saveAddress, setDefaultAddress } from "@/actions/account";
import { DISTRICTS, DIVISIONS } from "@/data/bd-districts";
import type { SavedAddress } from "@/lib/addresses";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Errors = Record<string, string[] | undefined>;

const GROUPS = Object.entries(DIVISIONS).map(([key, bn]) => ({
  label: `${bn} বিভাগ`,
  districts: DISTRICTS.filter((d) => d.division === key),
}));

export const DHAKA_AREA_LABEL = {
  city: "ঢাকা সিটির ভেতরে",
  outskirts: "ঢাকার আশেপাশে",
} as const;

export function AddressBook({
  addresses,
  defaults,
  max,
}: {
  addresses: SavedAddress[];
  defaults: { name: string; phone: string };
  max: number;
}) {
  // null = কোনো ফর্ম খোলা নেই, "new" = নতুন, নইলে যেটা বদলানো হচ্ছে তার id
  const [editing, setEditing] = useState<string | null>(addresses.length ? null : "new");
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) =>
    start(async () => {
      const r = await fn();
      if (r.ok) toast.success(r.message);
      else toast.error(r.error);
    });

  return (
    <div className="grid gap-3">
      {addresses.map((a) =>
        editing === a.id ? (
          <AddressForm
            key={a.id}
            initial={a}
            onDone={() => setEditing(null)}
            submitLabel="ঠিকানা সেভ করুন"
          />
        ) : (
          <article
            key={a.id}
            className={cn(
              "bg-background grid gap-2 rounded-xl border p-4",
              a.isDefault && "border-brand",
            )}
          >
            <div className="flex items-start gap-3">
              <MapPin className="text-brand mt-0.5 size-5 shrink-0" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {a.name} · {a.phone}
                  {a.isDefault ? (
                    <span className="bg-brand-soft text-brand ml-2 rounded-full px-2 py-0.5 text-xs">
                      ডিফল্ট
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground mt-1">
                  {a.address}, {a.area}, {a.districtBn}
                  {a.dhakaArea ? ` (${DHAKA_AREA_LABEL[a.dhakaArea]})` : ""}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pl-8">
              <button
                type="button"
                onClick={() => setEditing(a.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm"
              >
                <Pencil className="size-3.5" /> বদলান
              </button>
              {!a.isDefault ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => setDefaultAddress(a.id))}
                  className="h-9 rounded-lg border px-3 text-sm disabled:opacity-50"
                >
                  ডিফল্ট করুন
                </button>
              ) : null}
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (window.confirm("এই ঠিকানাটি মুছবেন?")) run(() => deleteAddress(a.id));
                }}
                className="text-destructive inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm disabled:opacity-50"
              >
                <Trash2 className="size-3.5" /> মুছুন
              </button>
            </div>
          </article>
        ),
      )}

      {editing === "new" ? (
        <AddressForm
          initial={{ ...defaults }}
          onDone={() => setEditing(null)}
          onCancel={addresses.length ? () => setEditing(null) : undefined}
          submitLabel="ঠিকানা সেভ করুন"
        />
      ) : addresses.length < max ? (
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="text-brand inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-dashed font-medium"
        >
          <Plus className="size-4" /> নতুন ঠিকানা যোগ করুন
        </button>
      ) : (
        <p className="text-muted-foreground text-sm">
          সর্বোচ্চ {max}টি ঠিকানা রাখা যায় — নতুন যোগ করতে পুরনো একটা মুছুন।
        </p>
      )}
    </div>
  );
}

function AddressForm({
  initial,
  onDone,
  onCancel,
  submitLabel,
}: {
  initial: Partial<SavedAddress> & { name: string; phone: string };
  onDone: () => void;
  onCancel?: () => void;
  submitLabel: string;
}) {
  const [district, setDistrict] = useState(initial.district ?? "");
  const [dhakaArea, setDhakaArea] = useState<"city" | "outskirts" | "">(initial.dhakaArea ?? "");
  const [isDefault, setIsDefault] = useState(initial.isDefault ?? false);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  const err = (k: string) =>
    errors[k]?.[0] ? <p className="text-destructive text-sm">{errors[k]![0]}</p> : null;
  const cls = (k: string) => (errors[k]?.length ? "border-destructive" : "");

  return (
    <form
      noValidate
      className="bg-background grid gap-4 rounded-xl border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const input = {
          name: String(fd.get("name") ?? ""),
          phone: String(fd.get("phone") ?? ""),
          district,
          dhakaArea: district === "Dhaka" ? dhakaArea || undefined : undefined,
          area: String(fd.get("area") ?? ""),
          address: String(fd.get("address") ?? ""),
          isDefault,
        };
        start(async () => {
          const r = await saveAddress(initial.id ?? null, input);
          if (r.ok) {
            toast.success(r.message);
            setErrors({});
            onDone();
          } else {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="ab-name">নাম</Label>
          <Input
            id="ab-name"
            name="name"
            defaultValue={initial.name}
            autoComplete="name"
            className={cn("h-11", cls("name"))}
          />
          {err("name")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="ab-phone">মোবাইল</Label>
          <Input
            id="ab-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            defaultValue={initial.phone}
            autoComplete="tel"
            className={cn("h-11", cls("phone"))}
          />
          {err("phone")}
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ab-district">জেলা</Label>
        <select
          id="ab-district"
          name="district"
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            setDhakaArea("");
          }}
          className={cn(
            "border-input h-11 rounded-lg border bg-transparent px-3 text-base md:text-sm",
            cls("district"),
          )}
        >
          <option value="">জেলা বাছাই করুন</option>
          {GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.districts.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.nameBn}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {err("district")}
      </div>
      {district === "Dhaka" ? (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">ঢাকার কোন দিকে?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["city", "outskirts"] as const).map((v) => (
              <label
                key={v}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm",
                  dhakaArea === v && "border-brand bg-brand/5",
                )}
              >
                <input
                  type="radio"
                  name="dhakaArea"
                  value={v}
                  checked={dhakaArea === v}
                  onChange={() => setDhakaArea(v)}
                  className="accent-brand"
                />
                {DHAKA_AREA_LABEL[v]}
              </label>
            ))}
          </div>
          {err("dhakaArea")}
        </fieldset>
      ) : null}
      <div className="grid gap-2">
        <Label htmlFor="ab-area">থানা / উপজেলা / এলাকা</Label>
        <Input
          id="ab-area"
          name="area"
          defaultValue={initial.area}
          placeholder="যেমন: মিরপুর ১০, সদর"
          className={cn("h-11", cls("area"))}
        />
        {err("area")}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ab-address">পূর্ণ ঠিকানা</Label>
        <Textarea
          id="ab-address"
          name="address"
          rows={2}
          defaultValue={initial.address}
          autoComplete="street-address"
          placeholder="বাসা/হোল্ডিং, রোড, গ্রাম/মহল্লা"
          className={cls("address")}
        />
        {err("address")}
      </div>
      {!initial.isDefault ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isDefault}
            onChange={(e) => setIsDefault(e.target.checked)}
            className="accent-brand size-4"
          />
          এটাকে ডিফল্ট ঠিকানা করুন (চেকআউটে আগে থেকে বসে থাকবে)
        </label>
      ) : null}
      <div className="flex justify-end gap-2">
        {onCancel || initial.id ? (
          <button type="button" onClick={onCancel ?? onDone} className="h-11 px-3 text-sm">
            বাদ দিন
          </button>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="bg-brand text-brand-ink h-11 rounded-xl px-5 font-medium disabled:opacity-60"
        >
          {pending ? "সেভ হচ্ছে..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
