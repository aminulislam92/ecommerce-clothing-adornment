"use client";

import { imgAt } from "@/lib/image-src";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Banknote, CreditCard, Lock } from "lucide-react";
import { checkoutCoupons, placeOrder, previewCoupon, saveCheckoutDraft } from "@/actions/checkout";
import { DISTRICTS, DIVISIONS, zoneFor } from "@/data/bd-districts";
import { checkoutSchema, normalizePhone } from "@/validations/checkout";
import {
  autoOfferFor,
  computeTotals,
  deliveryChargeFor,
  ZONE_LABEL,
  type AutoOffers,
  type DeliveryRates,
} from "@/lib/pricing";
import { OfferNudges } from "@/components/shop/offer-nudges";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { SavedAddress } from "@/lib/addresses";
import { trackServerEvent } from "@/actions/marketing-events";
import { newEventId, track } from "@/lib/track-client";

type Line = {
  id: string;
  variantId: string;
  title: string;
  variantInfo: string | null;
  price: number;
  quantity: number;
  image: string | null;
};
type Errors = Record<string, string[] | undefined>;

// বিভাগ অনুযায়ী গ্রুপ করা জেলা — নেটিভ <select>, মোবাইলে সবচেয়ে সহজ
const GROUPS = Object.entries(DIVISIONS).map(([key, bn]) => ({
  label: `${bn} বিভাগ`,
  districts: DISTRICTS.filter((d) => d.division === key),
}));

function FieldError({ id, errors }: { id: string; errors?: string[] }) {
  return errors?.length ? (
    <p id={id} className="text-destructive text-sm">
      {errors[0]}
    </p>
  ) : null;
}

export function CheckoutForm({
  lines,
  rates,
  defaults,
  onlinePayment,
  addresses = [],
  loggedIn = false,
  offers = null,
}: {
  lines: Line[];
  rates: DeliveryRates;
  offers?: AutoOffers | null;
  defaults: { name: string; phone: string };
  onlinePayment: boolean;
  addresses?: SavedAddress[];
  loggedIn?: boolean;
}) {
  // সেভ করা ঠিকানা — ডিফল্টটা আগে থেকে বাছাই করা; "" = নতুন ঠিকানা
  const [addrId, setAddrId] = useState(addresses[0]?.id ?? "");
  const picked = addresses.find((a) => a.id === addrId) ?? null;
  const [saveAddr, setSaveAddr] = useState(true);
  const [payment, setPayment] = useState<"COD" | "SSLCOMMERZ">("COD");
  const [district, setDistrict] = useState(addresses[0]?.district ?? "");
  const [dhakaArea, setDhakaArea] = useState<"city" | "outskirts" | "">(
    addresses[0]?.dhakaArea ?? "",
  );

  // চেকআউট খুললে একবার InitiateCheckout
  useEffect(() => {
    const eventId = newEventId();
    track("InitiateCheckout", {
      eventId,
      value: lines.reduce((s, l) => s + l.price * l.quantity, 0),
      items: lines.map((l) => ({
        id: l.variantId,
        name: l.title,
        price: l.price,
        quantity: l.quantity,
      })),
    });
    void trackServerEvent({ name: "InitiateCheckout", eventId, url: location.href }).catch(
      () => {},
    );
    // শুধু প্রথমবার — কার্ট বদলালে আবার নয়
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pickAddress(id: string) {
    const a = addresses.find((x) => x.id === id);
    setAddrId(id);
    setDistrict(a?.district ?? "");
    setDhakaArea(a?.dhakaArea ?? "");
    setErrors({});
  }
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{
    code: string;
    discount: number;
    freeDelivery: boolean;
  } | null>(null);
  const [available, setAvailable] = useState<Awaited<ReturnType<typeof checkoutCoupons>>>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [pending, startTransition] = useTransition();
  const [checkingCoupon, startCoupon] = useTransition();
  const lastDraft = useRef("");

  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const zone = district ? zoneFor(district, dhakaArea || undefined) : null;
  const needsDhakaArea = district === "Dhaka" && !dhakaArea;
  const delivery = zone && !needsDhakaArea ? deliveryChargeFor(zone, rates) : null;
  // কোড ছাড়া অফার আর কুপনের মধ্যে বড় ছাড়টা; ফ্রি ডেলিভারি আলাদা (সার্ভারেও একই নিয়ম)
  const auto = autoOfferFor(subtotal, offers);
  const couponDiscount = coupon?.discount ?? 0;
  const useAuto = auto.discount > 0 && auto.discount >= couponDiscount;
  const freeDelivery = auto.freeDelivery || !!coupon?.freeDelivery;
  const totals = computeTotals(
    subtotal,
    freeDelivery ? 0 : (delivery ?? 0),
    Math.max(couponDiscount, auto.discount),
  );
  const phoneNow = () =>
    (document.getElementById("phone") as HTMLInputElement | null)?.value ?? undefined;

  // "আপনার জন্য কুপন" — খোলার সময় একবার, নম্বর দিলে আবার (একজন কতবার/প্রথম অর্ডার)
  const loadCoupons = () => {
    checkoutCoupons(phoneNow())
      .then(setAvailable)
      .catch(() => {});
  };
  useEffect(loadCoupons, []); // eslint-disable-line react-hooks/exhaustive-deps

  function applyCoupon(codeArg?: string) {
    const code = codeArg ?? couponInput;
    if (codeArg) setCouponInput(codeArg);
    startCoupon(async () => {
      const res = await previewCoupon(code, phoneNow());
      if (res.ok) {
        setCoupon({ code: res.code, discount: res.discount, freeDelivery: res.freeDelivery });
        setErrors((e) => ({ ...e, couponCode: undefined }));
        toast.success(
          res.beaten
            ? "কোড ছাড়া অফারে এর চেয়ে বেশি ছাড় পাচ্ছেন — সেটাই থাকছে"
            : res.discount
              ? `কুপন প্রয়োগ হয়েছে — ${formatBDT(res.discount)} ছাড়`
              : "কুপন প্রয়োগ হয়েছে — ফ্রি ডেলিভারি",
        );
      } else {
        setCoupon(null);
        setErrors((e) => ({ ...e, couponCode: [res.error] }));
      }
    });
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const input = {
      name: String(fd.get("name") ?? ""),
      phone: String(fd.get("phone") ?? ""),
      district,
      dhakaArea: district === "Dhaka" ? dhakaArea || undefined : undefined,
      area: String(fd.get("area") ?? ""),
      address: String(fd.get("address") ?? ""),
      note: String(fd.get("note") ?? ""),
      couponCode: coupon?.code ?? "",
      paymentMethod: onlinePayment ? payment : ("COD" as const),
      saveAddress: loggedIn && !picked && saveAddr,
    };
    const check = checkoutSchema.safeParse(input);
    if (!check.success) {
      const fe: Errors = {};
      for (const i of check.error.issues) (fe[String(i.path[0])] ??= []).push(i.message);
      setErrors(fe);
      setFormError("লাল চিহ্নিত ঘরগুলো ঠিক করুন");
      document
        .querySelector<HTMLElement>(`[name="${String(check.error.issues[0].path[0])}"]`)
        ?.focus();
      return;
    }
    setErrors({});
    setFormError("");
    startTransition(async () => {
      const res = await placeOrder(input);
      // সফল হলে সার্ভার নিজেই সাকসেস পেজে নিয়ে যায়
      if (res && !res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        toast.error(res.error);
      }
    });
  }

  const inputCls = (name: string) => (errors[name]?.length ? "border-destructive" : "");
  const described = (name: string) => (errors[name]?.length ? `${name}-error` : undefined);

  return (
    <form
      onSubmit={onSubmit}
      onChange={(e) => {
        // ঠিক করার সাথে সাথে ওই ঘরের লাল দাগ চলে যায়
        const name = (e.target as unknown as { name?: string }).name;
        if (name && errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
      }}
      onBlur={(e) => {
        // সঠিক ফোন নম্বর থাকলে খসড়া রাখা — অর্ডার শেষ না হলে দোকান ফোন করে সাহায্য করতে পারে
        const fd = new FormData(e.currentTarget);
        const draft = {
          phone: String(fd.get("phone") ?? ""),
          name: String(fd.get("name") ?? ""),
          district,
          area: String(fd.get("area") ?? ""),
          address: String(fd.get("address") ?? ""),
        };
        const key = JSON.stringify(draft);
        if (
          key === lastDraft.current ||
          !/^(\+?88)?01[3-9]\d{8}$/.test(normalizePhone(draft.phone))
        )
          return;
        lastDraft.current = key;
        void saveCheckoutDraft(draft).catch(() => {});
      }}
      noValidate
      className="grid gap-6 md:grid-cols-[1fr_20rem] md:items-start"
    >
      <div className="grid gap-5">
        <section className="bg-background grid gap-4 rounded-2xl border p-4">
          <h2 className="font-display text-lg font-bold">ডেলিভারির ঠিকানা</h2>
          {addresses.length ? (
            <fieldset className="grid gap-2">
              <legend className="sr-only">সেভ করা ঠিকানা</legend>
              {[...addresses, null].map((a) => (
                <label
                  key={a?.id ?? "new"}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm",
                    addrId === (a?.id ?? "") && "border-brand bg-brand/5",
                  )}
                >
                  <input
                    type="radio"
                    name="savedAddress"
                    checked={addrId === (a?.id ?? "")}
                    onChange={() => pickAddress(a?.id ?? "")}
                    className="accent-brand mt-0.5"
                  />
                  {a ? (
                    <span className="min-w-0">
                      <span className="font-medium">
                        {a.name} · {a.phone}
                      </span>
                      <span className="text-muted-foreground block truncate">
                        {a.address}, {a.area}, {a.districtBn}
                      </span>
                    </span>
                  ) : (
                    <span className="font-medium">নতুন ঠিকানায় পাঠান</span>
                  )}
                </label>
              ))}
            </fieldset>
          ) : null}
          {/* ঠিকানা বদলালে ঘরগুলো নতুন করে ভরে (key) */}
          <div
            key={addrId || "new"}
            className={cn("grid gap-4", picked && !Object.values(errors).some(Boolean) && "hidden")}
          >
            <div className="grid gap-2">
              <Label htmlFor="name">আপনার নাম</Label>
              <Input
                id="name"
                name="name"
                autoComplete="name"
                defaultValue={picked?.name ?? defaults.name}
                className={cn("h-11", inputCls("name"))}
                aria-invalid={!!errors.name}
                aria-describedby={described("name")}
              />
              <FieldError id="name-error" errors={errors.name} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="phone">মোবাইল নম্বর</Label>
              <Input
                id="phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="01XXXXXXXXX"
                defaultValue={picked?.phone ?? defaults.phone}
                className={cn("h-11", inputCls("phone"))}
                aria-invalid={!!errors.phone}
                aria-describedby={described("phone") ?? "phone-hint"}
                onBlur={loadCoupons}
              />
              <p id="phone-hint" className="text-muted-foreground text-xs">
                এই নম্বরে ফোন করে অর্ডার কনফার্ম করা হবে। অর্ডার শেষ করতে সমস্যা হলে সাহায্যের জন্যও ফোন
                করা হতে পারে।
              </p>
              <FieldError id="phone-error" errors={errors.phone} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="district">জেলা</Label>
              <select
                id="district"
                name="district"
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  setDhakaArea("");
                }}
                aria-invalid={!!errors.district}
                aria-describedby={described("district")}
                className={cn(
                  "border-input h-11 rounded-lg border bg-transparent px-3 text-base md:text-sm",
                  inputCls("district"),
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
              <FieldError id="district-error" errors={errors.district} />
            </div>

            {district === "Dhaka" ? (
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">ঢাকার কোন দিকে?</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ["city", "ঢাকা সিটির ভেতরে", rates.deliveryInsideDhaka],
                      [
                        "outskirts",
                        "আশেপাশে (সাভার, কেরানীগঞ্জ, আশুলিয়া...)",
                        rates.deliverySubDhaka,
                      ],
                    ] as const
                  ).map(([value, label, fee]) => (
                    <label
                      key={value}
                      className={cn(
                        "flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm",
                        dhakaArea === value && "border-brand bg-brand/5",
                      )}
                    >
                      <input
                        type="radio"
                        name="dhakaArea"
                        value={value}
                        checked={dhakaArea === value}
                        onChange={() => setDhakaArea(value)}
                        className="accent-brand mt-0.5"
                      />
                      <span>
                        {label}
                        <span className="text-muted-foreground block text-xs">
                          ডেলিভারি {formatBDT(fee)}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                <FieldError id="dhakaArea-error" errors={errors.dhakaArea} />
              </fieldset>
            ) : null}

            <div className="grid gap-2">
              <Label htmlFor="area">থানা / উপজেলা / এলাকা</Label>
              <Input
                id="area"
                name="area"
                placeholder="যেমন: মিরপুর ১০, সদর"
                defaultValue={picked?.area}
                className={cn("h-11", inputCls("area"))}
                aria-invalid={!!errors.area}
                aria-describedby={described("area")}
              />
              <FieldError id="area-error" errors={errors.area} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="address">পূর্ণ ঠিকানা</Label>
              <Textarea
                id="address"
                name="address"
                rows={2}
                autoComplete="street-address"
                placeholder="বাসা/হোল্ডিং, রোড, গ্রাম/মহল্লা"
                defaultValue={picked?.address}
                className={inputCls("address")}
                aria-invalid={!!errors.address}
                aria-describedby={described("address")}
              />
              <FieldError id="address-error" errors={errors.address} />
            </div>
            {loggedIn && !picked ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={saveAddr}
                  onChange={(e) => setSaveAddr(e.target.checked)}
                  className="accent-brand size-4"
                />
                পরের বারের জন্য এই ঠিকানা সেভ করুন
              </label>
            ) : null}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="note">বিশেষ নির্দেশনা (ঐচ্ছিক)</Label>
            <Textarea id="note" name="note" rows={2} placeholder="যেমন: বিকেলে ফোন দেবেন" />
          </div>
        </section>

        <section className="bg-background grid gap-3 rounded-2xl border p-4">
          <h2 className="font-display text-lg font-bold">পেমেন্ট</h2>
          <PayOption
            checked={payment === "COD" || !onlinePayment}
            onSelect={() => setPayment("COD")}
            value="COD"
            icon={<Banknote className="text-brand size-5" />}
            title="ক্যাশ অন ডেলিভারি"
            hint="পণ্য হাতে পেয়ে টাকা দিন"
          />
          {onlinePayment ? (
            <PayOption
              checked={payment === "SSLCOMMERZ"}
              onSelect={() => setPayment("SSLCOMMERZ")}
              value="SSLCOMMERZ"
              icon={<CreditCard className="text-brand size-5" />}
              title="অনলাইনে পেমেন্ট"
              hint="বিকাশ, নগদ, রকেট, কার্ড বা ইন্টারনেট ব্যাংকিং — SSLCommerz-এর নিরাপদ পেজে"
            />
          ) : null}
          {onlinePayment && payment === "SSLCOMMERZ" ? (
            <p className="text-muted-foreground flex items-start gap-2 text-xs">
              <Lock className="mt-0.5 size-3.5 shrink-0" /> নিচের বোতাম চাপলে পেমেন্ট পেজে যাবেন।
              টাকা পরিশোধ হলেই অর্ডার কনফার্ম হবে।
            </p>
          ) : null}
        </section>
      </div>

      <aside className="bg-background grid gap-3 rounded-2xl border p-4 md:sticky md:top-24">
        <h2 className="font-display text-lg font-bold">অর্ডারের সারাংশ</h2>
        <ul className="grid gap-3">
          {lines.map((l) => (
            <li key={l.id} className="flex gap-3 text-sm">
              <span className="bg-shelf relative size-12 shrink-0 overflow-hidden rounded-lg">
                {l.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imgAt(l.image, 240)} alt="" className="size-full object-cover" />
                ) : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1">{l.title}</span>
                <span className="text-muted-foreground text-xs">
                  {l.variantInfo ? `${l.variantInfo} · ` : ""}
                  {l.quantity} × {formatBDT(l.price)}
                </span>
              </span>
              <span className="font-medium">{formatBDT(l.price * l.quantity)}</span>
            </li>
          ))}
        </ul>

        <div className="grid gap-1.5 border-t pt-3">
          <div className="flex gap-2">
            <Input
              aria-label="কুপন কোড"
              placeholder="কুপন কোড"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyCoupon();
                }
              }}
              className="h-10 uppercase"
              aria-invalid={!!errors.couponCode}
              aria-describedby={described("couponCode")}
            />
            <button
              type="button"
              onClick={() => applyCoupon()}
              disabled={checkingCoupon || !couponInput}
              className="h-10 shrink-0 rounded-lg border px-3 text-sm font-medium disabled:opacity-50"
            >
              {checkingCoupon ? "..." : "প্রয়োগ"}
            </button>
          </div>
          <FieldError id="couponCode-error" errors={errors.couponCode} />
          {available.length ? (
            <div className="mt-1 grid gap-1.5" role="group" aria-label="আপনার জন্য কুপন">
              <p className="text-sm font-medium">আপনার জন্য কুপন</p>
              <ul className="grid gap-1.5">
                {available.map((c) => (
                  <li
                    key={c.code}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-sm",
                      !c.ok && "opacity-70",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="font-mono font-semibold">{c.code}</span>{" "}
                      <span className="text-muted-foreground">— {c.summary}</span>
                      {c.reason ? (
                        <span className="text-muted-foreground block text-xs">{c.reason}</span>
                      ) : c.note ? (
                        <span className="text-muted-foreground block text-xs">{c.note}</span>
                      ) : null}
                    </span>
                    {c.ok ? (
                      coupon?.code === c.code ? (
                        <span className="shrink-0 text-xs font-medium text-emerald-700">
                          লাগানো
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`${c.code} লাগান`}
                          onClick={() => applyCoupon(c.code)}
                          disabled={checkingCoupon}
                          className="text-brand shrink-0 text-sm font-semibold"
                        >
                          লাগান
                        </button>
                      )
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <OfferNudges nudges={auto.nudges} />

        <dl className="grid gap-1.5 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <dt>সাবটোটাল</dt>
            <dd>{formatBDT(totals.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>
              ডেলিভারি
              {zone && !needsDhakaArea ? (
                <span className="text-muted-foreground text-xs"> ({ZONE_LABEL[zone]})</span>
              ) : null}
            </dt>
            <dd>
              {delivery === null ? (
                <span className="text-muted-foreground text-xs">জেলা বাছাই করুন</span>
              ) : freeDelivery ? (
                <span className="font-medium text-emerald-700">
                  <s className="text-muted-foreground mr-1 font-normal">{formatBDT(delivery)}</s>
                  ফ্রি
                </span>
              ) : (
                formatBDT(delivery)
              )}
            </dd>
          </div>
          {useAuto ? (
            <div className="flex justify-between text-emerald-700">
              <dt>অফার ছাড় ({auto.label})</dt>
              <dd>−{formatBDT(totals.discount)}</dd>
            </div>
          ) : null}
          {coupon ? (
            <div className="flex justify-between text-emerald-700">
              <dt>
                ছাড় ({coupon.code}){" "}
                <button
                  type="button"
                  className="text-muted-foreground text-xs underline"
                  onClick={() => setCoupon(null)}
                >
                  বাদ দিন
                </button>
                {useAuto && coupon.discount > 0 ? (
                  <span className="text-muted-foreground block text-xs">
                    অফারের ছাড় বেশি, তাই কুপনের ছাড় লাগেনি
                  </span>
                ) : null}
              </dt>
              <dd>
                {useAuto
                  ? coupon.freeDelivery
                    ? "ফ্রি ডেলিভারি"
                    : "—"
                  : coupon.discount
                    ? `−${formatBDT(totals.discount)}`
                    : "ফ্রি ডেলিভারি"}
              </dd>
            </div>
          ) : null}
          <div className="flex justify-between border-t pt-2 text-base font-bold">
            <dt>মোট</dt>
            <dd>{formatBDT(totals.total)}</dd>
          </div>
        </dl>

        {formError ? (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
            {formError}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="bg-brand text-brand-ink h-12 rounded-full font-semibold disabled:opacity-60"
        >
          {pending
            ? onlinePayment && payment === "SSLCOMMERZ"
              ? "পেমেন্ট পেজে যাচ্ছে..."
              : "অর্ডার হচ্ছে..."
            : onlinePayment && payment === "SSLCOMMERZ"
              ? `পেমেন্ট করুন · ${formatBDT(totals.total)}`
              : `অর্ডার কনফার্ম করুন · ${formatBDT(totals.total)}`}
        </button>
        <p className="text-muted-foreground text-center text-xs">
          অর্ডারের পর আমরা ফোন করে কনফার্ম করব
        </p>
      </aside>
    </form>
  );
}

function PayOption({
  checked,
  onSelect,
  value,
  icon,
  title,
  hint,
}: {
  checked: boolean;
  onSelect: () => void;
  value: string;
  icon: React.ReactNode;
  title: string;
  hint: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-xl border p-3",
        checked && "border-brand bg-brand/5",
      )}
    >
      <input
        type="radio"
        name="paymentMethod"
        value={value}
        checked={checked}
        onChange={onSelect}
        className="accent-brand"
      />
      {icon}
      <span className="text-sm">
        <span className="font-medium">{title}</span>
        <span className="text-muted-foreground block text-xs">{hint}</span>
      </span>
    </label>
  );
}
