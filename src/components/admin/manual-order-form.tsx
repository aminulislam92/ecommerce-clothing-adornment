"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Minus, Plus, Search, Trash2, UserCheck, UserPlus, UserX } from "lucide-react";
import { updateOrder } from "@/actions/admin/order-edit";
import {
  createManualOrder,
  lookupCustomer,
  searchOrderProducts,
  type CustomerLookup,
  type PickableVariant,
} from "@/actions/admin/manual-order";
import { DISTRICTS, DIVISIONS, zoneFor } from "@/data/bd-districts";
import { deliveryChargeFor, ZONE_LABEL, type DeliveryRates } from "@/lib/pricing";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MANUAL_SOURCES } from "@/validations/manual-order";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SOURCE_LABEL: Record<(typeof MANUAL_SOURCES)[number], string> = {
  FACEBOOK: "ফেসবুক",
  MESSENGER: "মেসেঞ্জার",
  WHATSAPP: "WhatsApp",
  PHONE: "ফোন",
  INSTAGRAM: "ইনস্টাগ্রাম",
  TIKTOK: "টিকটক",
  OTHER: "অন্যান্য",
};

const GROUPS = Object.entries(DIVISIONS).map(([key, bn]) => ({
  label: `${bn} বিভাগ`,
  districts: DISTRICTS.filter((d) => d.division === key),
}));

export type Line = PickableVariant & { quantity: number; unitPrice: number };
type Errors = Record<string, string[] | undefined>;

function Err({ errors }: { errors?: string[] }) {
  return errors?.length ? <p className="text-destructive text-sm">{errors[0]}</p> : null;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-background grid gap-4 rounded-xl border p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const num = (v: string) => (v.trim() === "" ? 0 : Math.max(0, Number(v) || 0));

export type OrderFormInitial = {
  orderId: string;
  source: (typeof MANUAL_SOURCES)[number] | "WEBSITE";
  phone: string;
  name: string;
  district: string;
  dhakaArea: "city" | "outskirts" | "";
  area: string;
  address: string;
  note: string;
  lines: Line[];
  delivery: number;
  discount: number;
  advance: number;
};

/** নতুন অর্ডার তোলা, অথবা edit দিলে আগের অর্ডার বদলানো — একই ফর্ম */
export function ManualOrderForm({
  rates,
  edit,
  prefill,
  exchangeFor,
}: {
  rates: DeliveryRates;
  edit?: OrderFormInitial;
  // কাস্টমারের বদলের নতুন অর্ডার — সেভ হলে ফেরতের সাথে জোড়া লাগে
  exchangeFor?: string;
  // অসম্পূর্ণ চেকআউট থেকে নতুন অর্ডার — আগে থেকে পূরণ, কিন্তু নতুন অর্ডার হিসেবেই সেভ
  prefill?: Partial<OrderFormInitial>;
}) {
  const init: Partial<OrderFormInitial> | undefined = edit ?? prefill;
  const [source, setSource] = useState<OrderFormInitial["source"]>(init?.source ?? "FACEBOOK");
  const [phone, setPhone] = useState(init?.phone ?? "");
  const [name, setName] = useState(init?.name ?? "");
  const [district, setDistrict] = useState(init?.district ?? "");
  const [dhakaArea, setDhakaArea] = useState<"city" | "outskirts" | "">(init?.dhakaArea ?? "");
  const [area, setArea] = useState(init?.area ?? "");
  const [address, setAddress] = useState(init?.address ?? "");
  const [customer, setCustomer] = useState<CustomerLookup | null | "new">(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PickableVariant[]>([]);
  const [searching, startSearch] = useTransition();
  const [lines, setLines] = useState<Line[]>(init?.lines ?? []);

  const [delivery, setDelivery] = useState(edit ? String(edit.delivery) : "");
  // এডিটে আগের চার্জ রাখা হয় — জেলা বদলালেও নিজে থেকে বদলায় না
  const deliveryTouched = useRef(!!edit);
  const [discount, setDiscount] = useState(edit?.discount ? String(edit.discount) : "");
  const [advance, setAdvance] = useState(edit?.advance ? String(edit.advance) : "");
  const [confirm, setConfirm] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [pending, startTransition] = useTransition();

  const zone =
    district && !(district === "Dhaka" && !dhakaArea)
      ? zoneFor(district, dhakaArea || undefined)
      : null;

  // জোন বদলালে ডেলিভারি চার্জ নিজে বসে — হাতে বদলে থাকলে আর ছোঁয় না (ফ্রি ডেলিভারি অফার ইত্যাদি)
  useEffect(() => {
    if (zone && !deliveryTouched.current) setDelivery(String(deliveryChargeFor(zone, rates)));
  }, [zone, rates]);

  // খোঁজ — টাইপ থামার ৩০০ms পরে (২ অক্ষরের কম হলে তালিকা দেখানোই হয় না)
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const t = setTimeout(
      () => startSearch(async () => setResults(await searchOrderProducts(q))),
      300,
    );
    return () => clearTimeout(t);
  }, [query]);

  async function findCustomer() {
    const res = await lookupCustomer(phone);
    if (!res) {
      setCustomer(
        /^0?1[3-9]\d{8}$/.test(phone.replace(/\D/g, "").replace(/^88/, "")) ? "new" : null,
      );
      return;
    }
    setCustomer(res);
    // খালি ঘরগুলো আগের অর্ডার থেকে পূরণ — যা লেখা আছে তা মুছে না
    if (!name) setName(res.name);
    if (!district && res.district) setDistrict(res.district);
    if (!area) setArea(res.area);
    if (!address) setAddress(res.address);
  }

  function addLine(v: PickableVariant) {
    setLines((ls) =>
      ls.some((l) => l.variantId === v.variantId)
        ? ls.map((l) => (l.variantId === v.variantId ? { ...l, quantity: l.quantity + 1 } : l))
        : [...ls, { ...v, quantity: 1, unitPrice: v.price }],
    );
    setQuery("");
    setResults([]);
    setErrors((e) => ({ ...e, items: undefined }));
  }

  const update = (id: string, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.variantId === id ? { ...l, ...patch } : l)));

  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const total = Math.max(0, subtotal - num(discount)) + num(delivery);
  const due = Math.max(0, total - num(advance));

  function submit() {
    setFormError("");
    startTransition(async () => {
      const input = {
        source: source === "WEBSITE" ? ("OTHER" as const) : source,
        name,
        phone,
        district,
        dhakaArea: district === "Dhaka" ? dhakaArea || undefined : undefined,
        area,
        address,
        note: (document.getElementById("note") as HTMLTextAreaElement | null)?.value ?? "",
        internalNote:
          (document.getElementById("internalNote") as HTMLTextAreaElement | null)?.value ?? "",
        items: lines.map((l) => ({
          variantId: l.variantId,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
        deliveryCharge: num(delivery),
        discount: num(discount),
        advancePaid: num(advance),
        confirm,
      };
      const res = edit
        ? await updateOrder(edit.orderId, { ...input, source })
        : await createManualOrder({ ...input, exchangeFor });
      // সফল হলে সার্ভার নিজেই অর্ডারের পেজে নিয়ে যায়
      if (res && !res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        toast.error(res.error);
      }
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onChange={(e) => {
        // ঠিক করার সাথে সাথে ওই ঘরের লাল লেখা চলে যায়
        const id = (e.target as unknown as { id?: string }).id;
        const key = id === "advance" ? "advancePaid" : id;
        if (key && errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
      }}
      className="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start"
    >
      <div className="grid gap-4">
        <Section title="অর্ডার কোথা থেকে এলো">
          {source === "WEBSITE" ? (
            <p className="text-muted-foreground text-sm">ওয়েবসাইট থেকে আসা অর্ডার</p>
          ) : null}
          <div
            className={cn("flex flex-wrap gap-2", source === "WEBSITE" && "hidden")}
            role="radiogroup"
            aria-label="অর্ডারের উৎস"
          >
            {MANUAL_SOURCES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={source === s}
                onClick={() => setSource(s)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm",
                  source === s
                    ? "bg-primary text-primary-foreground border-transparent"
                    : "bg-background",
                )}
              >
                {SOURCE_LABEL[s]}
              </button>
            ))}
          </div>
        </Section>

        <Section title="কাস্টমার">
          <div className="grid gap-2">
            <Label htmlFor="phone">মোবাইল নম্বর</Label>
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              placeholder="01XXXXXXXXX"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setCustomer(null);
              }}
              onBlur={findCustomer}
              className="h-11"
              aria-invalid={!!errors.phone}
            />
            <Err errors={errors.phone} />
            {customer === "new" ? (
              <p className="flex items-center gap-2 rounded-lg bg-sky-50 p-2 text-sm text-sky-900">
                <UserPlus className="size-4" /> নতুন কাস্টমার
              </p>
            ) : customer && customer.blocked ? (
              <p className="flex items-center gap-2 rounded-lg bg-rose-100 p-2 text-sm font-medium text-rose-900">
                <UserX className="size-4" /> এই নম্বরটি ব্লক করা আছে
                {customer.orders > 0
                  ? ` · ${customer.orders}টি অর্ডার, ${customer.cancelled}টি বাতিল/ফেরত`
                  : ""}
              </p>
            ) : customer ? (
              <p
                className={cn(
                  "flex flex-wrap items-center gap-x-2 rounded-lg p-2 text-sm",
                  customer.cancelled > 0 && customer.cancelled >= customer.delivered
                    ? "bg-rose-50 text-rose-900"
                    : "bg-emerald-50 text-emerald-900",
                )}
              >
                <UserCheck className="size-4" />
                পুরনো কাস্টমার: {customer.orders}টি অর্ডার · {customer.delivered}টি ডেলিভারড
                {customer.cancelled > 0 ? ` · ${customer.cancelled}টি বাতিল/ফেরত` : ""}
              </p>
            ) : null}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="name">নাম</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11"
              aria-invalid={!!errors.name}
            />
            <Err errors={errors.name} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="district">জেলা</Label>
            <select
              id="district"
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setDhakaArea("");
              }}
              className="border-input h-11 rounded-lg border bg-transparent px-3 text-base md:text-sm"
              aria-invalid={!!errors.district}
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
            <Err errors={errors.district} />
          </div>
          {district === "Dhaka" ? (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="ঢাকার কোন দিকে">
              {(
                [
                  ["city", "ঢাকা সিটি"],
                  ["outskirts", "আশেপাশে"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={dhakaArea === v}
                  onClick={() => {
                    setDhakaArea(v);
                    setErrors((prev) => ({ ...prev, dhakaArea: undefined }));
                  }}
                  className={cn(
                    "h-10 rounded-lg border text-sm",
                    dhakaArea === v && "border-primary bg-primary/5 font-medium",
                  )}
                >
                  {label}
                </button>
              ))}
              <div className="col-span-2">
                <Err errors={errors.dhakaArea} />
              </div>
            </div>
          ) : null}
          <div className="grid gap-2">
            <Label htmlFor="area">থানা / এলাকা</Label>
            <Input
              id="area"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="address">ঠিকানা</Label>
            <Textarea
              id="address"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              aria-invalid={!!errors.address}
            />
            <Err errors={errors.address} />
          </div>
        </Section>

        <Section title="পণ্য">
          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-3 left-3 size-4" />
            <Input
              aria-label="পণ্য খুঁজুন"
              placeholder="পণ্যের নাম বা SKU লিখুন"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 pl-9"
            />
            {query.trim().length >= 2 ? (
              <ul className="bg-background absolute inset-x-0 top-12 z-20 max-h-80 overflow-y-auto rounded-lg border shadow-lg">
                {results.length === 0 ? (
                  <li className="text-muted-foreground p-3 text-sm">
                    {searching ? "খোঁজা হচ্ছে..." : "কিছু পাওয়া যায়নি"}
                  </li>
                ) : (
                  results.map((v) => (
                    <li key={v.variantId}>
                      <button
                        type="button"
                        disabled={v.stock < 1}
                        onClick={() => addLine(v)}
                        className="hover:bg-muted flex w-full items-center gap-3 p-2 text-left text-sm disabled:opacity-50"
                      >
                        <span className="bg-muted size-10 shrink-0 overflow-hidden rounded">
                          {v.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={v.image} alt="" className="size-full object-cover" />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 font-medium">{v.title}</span>
                          <span className="text-muted-foreground text-xs">
                            {[v.variantInfo, v.sku].filter(Boolean).join(" · ")} · স্টক {v.stock}
                          </span>
                        </span>
                        <span className="font-medium">{formatBDT(v.price)}</span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : null}
          </div>
          <Err errors={errors.items} />
          {lines.length === 0 ? (
            <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-center text-sm">
              উপরে খুঁজে পণ্য যোগ করুন
            </p>
          ) : (
            <ul className="divide-y">
              {lines.map((l) => (
                <li key={l.variantId} className="grid gap-2 py-3">
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium">{l.title}</span>
                      <span className="text-muted-foreground block text-xs">
                        {[l.variantInfo, l.sku].filter(Boolean).join(" · ")}
                        {l.quantity > l.stock ? (
                          <span className="text-destructive"> · স্টকে আছে মাত্র {l.stock}টি</span>
                        ) : null}
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-label={`${l.title} সরান`}
                      onClick={() =>
                        setLines((ls) => ls.filter((x) => x.variantId !== l.variantId))
                      }
                      className="text-muted-foreground hover:text-destructive grid size-8 place-items-center"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center rounded-lg border">
                      <button
                        type="button"
                        aria-label="কমান"
                        disabled={l.quantity <= 1}
                        onClick={() => update(l.variantId, { quantity: l.quantity - 1 })}
                        className="grid size-9 place-items-center disabled:opacity-40"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-medium">{l.quantity}</span>
                      <button
                        type="button"
                        aria-label="বাড়ান"
                        onClick={() => update(l.variantId, { quantity: l.quantity + 1 })}
                        className="grid size-9 place-items-center"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <span className="text-muted-foreground text-sm">×</span>
                    <Input
                      aria-label={`${l.title} এর দাম`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={l.unitPrice}
                      onChange={(e) => update(l.variantId, { unitPrice: num(e.target.value) })}
                      className="h-9 w-24"
                    />
                    <span className="ml-auto text-sm font-semibold">
                      {formatBDT(l.unitPrice * l.quantity)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="নোট">
          <div className="grid gap-2">
            <Label htmlFor="note">কাস্টমারের নির্দেশনা (কুরিয়ারেও যাবে)</Label>
            <Textarea
              id="note"
              rows={2}
              placeholder="যেমন: বিকেলে ফোন দেবেন"
              defaultValue={init?.note}
            />
          </div>
          <div className={cn("grid gap-2", edit && "hidden")}>
            <Label htmlFor="internalNote">নিজের নোট (কাস্টমার দেখবেন না)</Label>
            <Textarea
              id="internalNote"
              rows={2}
              placeholder="যেমন: বিকাশে ১৩০ টাকা অগ্রিম, TrxID ..."
            />
          </div>
        </Section>
      </div>

      <aside className="bg-background grid gap-3 rounded-xl border p-4 lg:sticky lg:top-20">
        <h2 className="font-semibold">হিসাব</h2>
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between">
            <dt>পণ্যের দাম</dt>
            <dd>{formatBDT(subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt>
              <label htmlFor="delivery">ডেলিভারি</label>
              {zone ? (
                <span className="text-muted-foreground block text-xs">{ZONE_LABEL[zone]}</span>
              ) : null}
            </dt>
            <dd>
              <Input
                id="delivery"
                type="number"
                inputMode="decimal"
                min={0}
                value={delivery}
                onChange={(e) => {
                  deliveryTouched.current = true;
                  setDelivery(e.target.value);
                }}
                className="h-9 w-24 text-right"
              />
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt>
              <label htmlFor="discount">ছাড়</label>
            </dt>
            <dd>
              <Input
                id="discount"
                type="number"
                inputMode="decimal"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                placeholder="0"
                className="h-9 w-24 text-right"
              />
            </dd>
          </div>
          <Err errors={errors.discount} />
          <div className="flex justify-between border-t pt-2 text-base font-bold">
            <dt>মোট</dt>
            <dd>{formatBDT(total)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt>
              <label htmlFor="advance">অগ্রিম পেয়েছি</label>
              <span className="text-muted-foreground block text-xs">বিকাশ/নগদ</span>
            </dt>
            <dd>
              <Input
                id="advance"
                type="number"
                inputMode="decimal"
                min={0}
                value={advance}
                onChange={(e) => setAdvance(e.target.value)}
                placeholder="0"
                className="h-9 w-24 text-right"
              />
            </dd>
          </div>
          <Err errors={errors.advancePaid} />
          <div className="bg-shelf flex justify-between rounded-lg p-2 font-semibold">
            <dt>কুরিয়ারে তুলবে (বাকি)</dt>
            <dd>{formatBDT(due)}</dd>
          </div>
        </dl>
        <label className={cn("flex items-start gap-2 text-sm", edit && "hidden")}>
          <input
            type="checkbox"
            checked={confirm}
            onChange={(e) => setConfirm(e.target.checked)}
            className="accent-primary mt-0.5 size-4"
          />
          <span>
            কাস্টমারের সাথে কথা হয়েছে — সরাসরি <b>কনফার্ম</b> হিসেবে রাখুন
          </span>
        </label>
        {formError ? (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
            {formError}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="bg-primary text-primary-foreground h-12 rounded-lg font-semibold disabled:opacity-60"
        >
          {pending ? "সেভ হচ্ছে..." : edit ? "পরিবর্তন সেভ করুন" : "অর্ডার সেভ করুন"}
        </button>
      </aside>
    </form>
  );
}
